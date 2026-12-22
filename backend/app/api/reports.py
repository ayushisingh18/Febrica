import json
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.models.user import User
from app.services.pdf_report import build_pdf_report

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


def _assemble_report(db: Session, job_id: UUID, user_id: UUID) -> dict:
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == job_id, GenerationJob.user_id == user_id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    ds = db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
    ev = db.query(EvaluationResult).filter(EvaluationResult.job_id == job.id).first()
    pr = db.query(PrivacyReport).filter(PrivacyReport.job_id == job.id).first()

    return {
        "job": {
            "id": str(job.id),
            "job_name": job.job_name,
            "algorithm": job.algorithm,
            "status": job.status,
            "requested_rows": job.requested_rows,
            "generated_rows": job.generated_rows,
            "random_seed": job.random_seed,
            "missing_value_strategy": job.missing_value_strategy,
            "selected_columns": job.selected_columns,
            "parameters": job.parameters,
            "target_column": job.target_column,
            "training_time_sec": job.training_time_sec,
            "generation_time_sec": job.generation_time_sec,
            "execution_time_sec": job.execution_time_sec,
            "overall_quality_score": job.overall_quality_score,
            "created_at": job.created_at.isoformat(),
            "completed_at": job.completed_at.isoformat() if job.completed_at else None,
        },
        "dataset": {
            "id": str(ds.id) if ds else None,
            "name": ds.name if ds else "Deleted",
            "original_filename": ds.original_filename if ds else None,
            "row_count": ds.row_count if ds else 0,
            "column_count": ds.column_count if ds else 0,
            "numerical_columns": ds.numerical_columns if ds else [],
            "categorical_columns": ds.categorical_columns if ds else [],
        },
        "evaluation": (
            {
                "statistical_score": ev.statistical_score,
                "ml_utility_score": ev.ml_utility_score,
                "overall_quality_score": ev.overall_quality_score,
                "target_column": ev.target_column,
                "task_type": ev.task_type,
                "statistical_details": ev.statistical_details,
                "ml_utility_details": ev.ml_utility_details,
                "created_at": ev.created_at.isoformat(),
            }
            if ev
            else None
        ),
        "privacy": (
            {
                "overall_risk_level": pr.overall_risk_level,
                "risk_score": pr.risk_score,
                "exact_duplicate_count": pr.exact_duplicate_count,
                "exact_duplicate_rate": pr.exact_duplicate_rate,
                "metrics": pr.metrics,
                "warnings": pr.warnings,
                "limitations": pr.limitations,
                "created_at": pr.created_at.isoformat(),
            }
            if pr
            else None
        ),
    }


@router.get("/{job_id}")
def get_report(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _assemble_report(db, job_id, current_user.id)


@router.get("/{job_id}/json")
def export_report_json(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = _assemble_report(db, job_id, current_user.id)
    safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in data["job"]["job_name"])[:50]
    return Response(
        content=json.dumps(data, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="synthforge_report_{safe_name}.json"'},
    )


@router.get("/{job_id}/pdf")
def export_report_pdf(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = _assemble_report(db, job_id, current_user.id)
    pdf_bytes = build_pdf_report(data)
    safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in data["job"]["job_name"])[:50]
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="synthforge_report_{safe_name}.pdf"'},
    )
