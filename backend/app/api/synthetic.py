from pathlib import Path
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.storage import remove_file_safely
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.models.user import User
from app.schemas.synthetic import GenerationJobOut, GenerationRequest, JobPreviewOut
from app.services.activity import log_activity
from app.services.jobs import submit_generation_job
from app.utils.csv_utils import dataframe_preview_rows, load_csv

router = APIRouter(prefix="/synthetic", tags=["Synthetic Generation"])


def _to_job_out(db: Session, job: GenerationJob) -> GenerationJobOut:
    ds = db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
    has_eval = db.query(EvaluationResult.id).filter(EvaluationResult.job_id == job.id).first() is not None
    has_priv = db.query(PrivacyReport.id).filter(PrivacyReport.job_id == job.id).first() is not None
    return GenerationJobOut(
        id=job.id,
        user_id=job.user_id,
        dataset_id=job.dataset_id,
        dataset_name=ds.name if ds else None,
        job_name=job.job_name,
        algorithm=job.algorithm,
        status=job.status,
        progress=job.progress,
        status_message=job.status_message,
        requested_rows=job.requested_rows,
        generated_rows=job.generated_rows,
        random_seed=job.random_seed,
        selected_columns=job.selected_columns or [],
        parameters=job.parameters or {},
        missing_value_strategy=job.missing_value_strategy,
        target_column=job.target_column,
        training_time_sec=job.training_time_sec,
        generation_time_sec=job.generation_time_sec,
        execution_time_sec=job.execution_time_sec,
        overall_quality_score=job.overall_quality_score,
        error_message=job.error_message,
        has_evaluation=has_eval,
        has_privacy_report=has_priv,
        created_at=job.created_at,
        updated_at=job.updated_at,
        completed_at=job.completed_at,
    )


@router.post("/generate", response_model=GenerationJobOut, status_code=status.HTTP_202_ACCEPTED)
def start_generation(
    payload: GenerationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dataset = (
        db.query(Dataset)
        .filter(Dataset.id == payload.dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not dataset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")

    if payload.algorithm == "smote" and not payload.target_column:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="SMOTE requires a classification target column.",
        )

    job = GenerationJob(
        user_id=current_user.id,
        dataset_id=dataset.id,
        job_name=payload.job_name.strip(),
        algorithm=payload.algorithm,
        status="queued",
        progress=2,
        status_message="Queued for background generation",
        requested_rows=payload.num_rows,
        generated_rows=0,
        random_seed=payload.random_seed,
        selected_columns=payload.selected_columns or [],
        parameters=payload.parameters or {},
        missing_value_strategy=payload.missing_value_strategy,
        target_column=payload.target_column,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    log_activity(
        db,
        user_id=current_user.id,
        action="generation_started",
        entity_type="generation_job",
        entity_id=str(job.id),
        description=f"Queued '{job.job_name}' using {job.algorithm.replace('_', ' ').upper()} on '{dataset.name}'",
    )

    submit_generation_job(job.id, auto_evaluate=payload.auto_evaluate)
    return _to_job_out(db, job)


@router.get("/jobs", response_model=list[GenerationJobOut])
def list_jobs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    jobs = (
        db.query(GenerationJob)
        .filter(GenerationJob.user_id == current_user.id)
        .order_by(GenerationJob.created_at.desc())
        .all()
    )
    return [_to_job_out(db, j) for j in jobs]


@router.get("/jobs/{job_id}", response_model=GenerationJobOut)
def get_job(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == job_id, GenerationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    return _to_job_out(db, job)


@router.get("/jobs/{job_id}/preview", response_model=JobPreviewOut)
def preview_generated_data(
    job_id: UUID,
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == job_id, GenerationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    if job.status != "completed" or not job.output_path or not Path(job.output_path).is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Synthetic output is not ready yet.",
        )
    df = load_csv(job.output_path)
    rows = dataframe_preview_rows(df, offset=0, limit=limit)
    return JobPreviewOut(
        job_id=job.id,
        columns=list(df.columns),
        rows=rows,
        total_rows=int(len(df)),
        preview_rows=len(rows),
    )


@router.get("/jobs/{job_id}/download")
def download_generated_data(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == job_id, GenerationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    if job.status != "completed" or not job.output_path or not Path(job.output_path).is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Synthetic output file is not available.",
        )
    safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in job.job_name)[:60]
    return FileResponse(
        path=job.output_path,
        media_type="text/csv",
        filename=f"{safe_name}_{job.algorithm}.csv",
    )


@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == job_id, GenerationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    remove_file_safely(job.output_path)
    remove_file_safely(job.model_path)
    db.delete(job)
    db.commit()
