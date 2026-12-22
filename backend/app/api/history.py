from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.models.user import User

router = APIRouter(prefix="/history", tags=["Generation History"])


@router.get("")
def get_history(
    algorithm: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(GenerationJob).filter(GenerationJob.user_id == current_user.id)
    if algorithm:
        query = query.filter(GenerationJob.algorithm == algorithm)
    if status_filter:
        query = query.filter(GenerationJob.status == status_filter)
    jobs = query.order_by(GenerationJob.created_at.desc()).all()

    datasets = {
        str(d.id): d
        for d in db.query(Dataset).filter(Dataset.user_id == current_user.id).all()
    }
    evals = {
        str(e.job_id): e
        for e in db.query(EvaluationResult).filter(EvaluationResult.user_id == current_user.id).all()
    }
    privs = {
        str(p.job_id): p
        for p in db.query(PrivacyReport).filter(PrivacyReport.user_id == current_user.id).all()
    }

    items = []
    for j in jobs:
        ds = datasets.get(str(j.dataset_id))
        ev = evals.get(str(j.id))
        pr = privs.get(str(j.id))
        items.append(
            {
                "id": str(j.id),
                "job_name": j.job_name,
                "dataset_id": str(j.dataset_id),
                "dataset_name": ds.name if ds else "Deleted Dataset",
                "algorithm": j.algorithm,
                "status": j.status,
                "progress": j.progress,
                "requested_rows": j.requested_rows,
                "generated_rows": j.generated_rows,
                "random_seed": j.random_seed,
                "training_time_sec": j.training_time_sec,
                "generation_time_sec": j.generation_time_sec,
                "execution_time_sec": j.execution_time_sec,
                "overall_quality_score": ev.overall_quality_score if ev else j.overall_quality_score,
                "statistical_score": ev.statistical_score if ev else None,
                "ml_utility_score": ev.ml_utility_score if ev else None,
                "privacy_risk_level": pr.overall_risk_level if pr else None,
                "privacy_risk_score": pr.risk_score if pr else None,
                "error_message": j.error_message,
                "created_at": j.created_at.isoformat(),
                "completed_at": j.completed_at.isoformat() if j.completed_at else None,
            }
        )
    return items
