from pathlib import Path
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.user import User
from app.profiling.profiler import profile_dataframe
from app.services.activity import log_activity
from app.utils.csv_utils import load_csv

router = APIRouter(prefix="/profiling", tags=["Data Profiling"])


@router.post("/{dataset_id}")
def run_profiling(
    dataset_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ds = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    if not Path(ds.storage_path).is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset file not found.")

    df = load_csv(ds.storage_path)
    profile = profile_dataframe(df)
    ds.profile_data = profile
    db.commit()

    log_activity(
        db,
        user_id=current_user.id,
        action="dataset_profiled",
        entity_type="dataset",
        entity_id=str(ds.id),
        description=f"Generated exploratory data profile for '{ds.name}'",
    )
    return {"dataset_id": str(ds.id), "dataset_name": ds.name, "profile": profile}


@router.get("/{dataset_id}")
def get_profiling(
    dataset_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ds = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    if not ds.profile_data:
        df = load_csv(ds.storage_path)
        ds.profile_data = profile_dataframe(df)
        db.commit()
    return {"dataset_id": str(ds.id), "dataset_name": ds.name, "profile": ds.profile_data}
