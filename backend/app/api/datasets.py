from pathlib import Path
from typing import Optional
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.storage import dataset_file_path, remove_file_safely
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.user import User
from app.profiling.profiler import profile_dataframe
from app.schemas.dataset import (
    DatasetDetailOut,
    DatasetOut,
    DatasetPreviewOut,
    SampleDatasetInfo,
)
from app.services.activity import log_activity
from app.services.samples import SAMPLE_CATALOG, ensure_sample_datasets, get_sample_path
from app.utils.csv_utils import (
    CSVValidationError,
    classify_columns,
    dataframe_preview_rows,
    load_csv,
    sanitize_filename,
    validate_and_parse_csv,
)

router = APIRouter(prefix="/datasets", tags=["Datasets"])


def _to_dataset_out(d: Dataset) -> DatasetOut:
    return DatasetOut(
        id=d.id,
        user_id=d.user_id,
        name=d.name,
        description=d.description,
        original_filename=d.original_filename,
        file_size_bytes=d.file_size_bytes,
        row_count=d.row_count,
        column_count=d.column_count,
        missing_values_count=d.missing_values_count,
        duplicate_rows_count=d.duplicate_rows_count,
        numerical_columns=d.numerical_columns or [],
        categorical_columns=d.categorical_columns or [],
        column_dtypes=d.column_dtypes or {},
        has_profile=d.profile_data is not None,
        is_sample=d.is_sample,
        created_at=d.created_at,
        updated_at=d.updated_at,
    )


def _persist_dataset(
    db: Session,
    user: User,
    df,
    raw_bytes: bytes,
    filename: str,
    name: str,
    description: Optional[str],
    is_sample: bool = False,
) -> Dataset:
    ds_id = uuid4()
    dest = dataset_file_path(user.id, ds_id)
    dest.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(dest, index=False)

    num_cols, cat_cols, dtypes_map = classify_columns(df)
    profile = profile_dataframe(df)

    ds = Dataset(
        id=ds_id,
        user_id=user.id,
        name=name.strip() or Path(filename).stem,
        description=description.strip() if description else None,
        original_filename=sanitize_filename(filename),
        storage_path=str(dest),
        file_size_bytes=len(raw_bytes),
        row_count=int(len(df)),
        column_count=int(len(df.columns)),
        missing_values_count=int(df.isna().sum().sum()),
        duplicate_rows_count=int(df.duplicated().sum()),
        numerical_columns=num_cols,
        categorical_columns=cat_cols,
        column_dtypes=dtypes_map,
        profile_data=profile,
        is_sample=is_sample,
    )
    db.add(ds)
    db.commit()
    db.refresh(ds)
    return ds


@router.get("/samples", response_model=list[SampleDatasetInfo])
def list_sample_datasets():
    ensure_sample_datasets()
    return [
        SampleDatasetInfo(
            key=m["key"],
            name=m["name"],
            description=m["description"],
            task_hint=m["task_hint"],
            target_column=m["target_column"],
            rows=m["rows"],
            columns=m["columns"],
        )
        for m in SAMPLE_CATALOG.values()
    ]


@router.post("/samples/{sample_key}", response_model=DatasetOut, status_code=status.HTTP_201_CREATED)
def import_sample_dataset(
    sample_key: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if sample_key not in SAMPLE_CATALOG:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample dataset not found.")
    meta = SAMPLE_CATALOG[sample_key]
    sample_path = get_sample_path(sample_key)
    raw = sample_path.read_bytes()
    df = validate_and_parse_csv(raw, meta["filename"])
    ds = _persist_dataset(
        db=db,
        user=current_user,
        df=df,
        raw_bytes=raw,
        filename=meta["filename"],
        name=meta["name"],
        description=meta["description"],
        is_sample=True,
    )
    log_activity(
        db,
        user_id=current_user.id,
        action="dataset_sample_loaded",
        entity_type="dataset",
        entity_id=str(ds.id),
        description=f"Loaded sample dataset '{ds.name}' ({ds.row_count:,} rows, {ds.column_count} cols)",
    )
    return _to_dataset_out(ds)


@router.post("/upload", response_model=DatasetOut, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    file: UploadFile = File(...),
    name: Optional[str] = Form(None),
    description: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    raw_bytes = await file.read()
    filename = sanitize_filename(file.filename or "upload.csv")
    try:
        df = validate_and_parse_csv(raw_bytes, filename)
    except CSVValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    display_name = name.strip() if (name and name.strip()) else Path(filename).stem.replace("_", " ").title()
    ds = _persist_dataset(
        db=db,
        user=current_user,
        df=df,
        raw_bytes=raw_bytes,
        filename=filename,
        name=display_name,
        description=description,
        is_sample=False,
    )
    log_activity(
        db,
        user_id=current_user.id,
        action="dataset_uploaded",
        entity_type="dataset",
        entity_id=str(ds.id),
        description=f"Uploaded dataset '{ds.name}' ({ds.row_count:,} rows, {ds.column_count} cols)",
    )
    return _to_dataset_out(ds)


@router.get("", response_model=list[DatasetOut])
def list_datasets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Dataset)
        .filter(Dataset.user_id == current_user.id)
        .order_by(Dataset.created_at.desc())
        .all()
    )
    return [_to_dataset_out(d) for d in rows]


@router.get("/{dataset_id}", response_model=DatasetDetailOut)
def get_dataset(
    dataset_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    d = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    base = _to_dataset_out(d).model_dump()
    base["profile_data"] = d.profile_data
    return DatasetDetailOut(**base)


@router.get("/{dataset_id}/preview", response_model=DatasetPreviewOut)
def preview_dataset(
    dataset_id: UUID,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    d = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    if not Path(d.storage_path).is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset file is missing on disk.")
    df = load_csv(d.storage_path)
    rows = dataframe_preview_rows(df, offset=offset, limit=limit)
    return DatasetPreviewOut(
        dataset_id=d.id,
        columns=list(df.columns),
        dtypes=d.column_dtypes or {},
        rows=rows,
        total_rows=int(len(df)),
        preview_rows=len(rows),
        offset=offset,
    )


@router.get("/{dataset_id}/download")
def download_dataset(
    dataset_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    d = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    path = Path(d.storage_path)
    if not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset file not found.")
    return FileResponse(
        path=str(path),
        media_type="text/csv",
        filename=d.original_filename,
    )


@router.delete("/{dataset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_dataset(
    dataset_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    d = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not d:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    # Clean up generated files belonging to this dataset's jobs
    for job in d.generation_jobs:
        remove_file_safely(job.output_path)
        remove_file_safely(job.model_path)
    remove_file_safely(d.storage_path)
    name = d.name
    db.delete(d)
    db.commit()
    log_activity(
        db,
        user_id=current_user.id,
        action="dataset_deleted",
        entity_type="dataset",
        entity_id=str(dataset_id),
        description=f"Deleted dataset '{name}' and associated generation artifacts",
    )
