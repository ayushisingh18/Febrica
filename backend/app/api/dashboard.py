from collections import defaultdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.activity_log import ActivityLog
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.models.user import User
from app.schemas.evaluation import DashboardSummaryOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    datasets = (
        db.query(Dataset)
        .filter(Dataset.user_id == current_user.id)
        .order_by(Dataset.created_at.asc())
        .all()
    )
    jobs = (
        db.query(GenerationJob)
        .filter(GenerationJob.user_id == current_user.id)
        .order_by(GenerationJob.created_at.asc())
        .all()
    )
    activities = (
        db.query(ActivityLog)
        .filter(ActivityLog.user_id == current_user.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )
    evals = (
        db.query(EvaluationResult)
        .filter(EvaluationResult.user_id == current_user.id)
        .order_by(EvaluationResult.created_at.desc())
        .limit(8)
        .all()
    )

    dataset_map = {str(d.id): d for d in datasets}
    job_map = {str(j.id): j for j in jobs}
    privacy_map = {
        str(p.job_id): p
        for p in db.query(PrivacyReport).filter(PrivacyReport.user_id == current_user.id).all()
    }

    total_synth_records = sum(j.generated_rows for j in jobs if j.status == "completed")
    completed_jobs = sum(1 for j in jobs if j.status == "completed")
    failed_jobs = sum(1 for j in jobs if j.status == "failed")
    active_jobs = sum(
        1 for j in jobs if j.status in ("queued", "preparing", "training", "sampling", "evaluating")
    )
    quality_scores = [j.overall_quality_score for j in jobs if j.overall_quality_score is not None]
    avg_quality = round(sum(quality_scores) / len(quality_scores), 2) if quality_scores else None

    # Uploads over time (grouped by date)
    uploads_by_day: dict[str, int] = defaultdict(int)
    for d in datasets:
        day = d.created_at.strftime("%Y-%m-%d")
        uploads_by_day[day] += 1
    uploads_over_time = [{"date": k, "uploads": v} for k, v in sorted(uploads_by_day.items())]

    # Synthetic records over time
    synth_by_day: dict[str, int] = defaultdict(int)
    for j in jobs:
        if j.status == "completed":
            day = j.created_at.strftime("%Y-%m-%d")
            synth_by_day[day] += j.generated_rows
    synth_over_time = [{"date": k, "records": v} for k, v in sorted(synth_by_day.items())]

    # Algorithm usage
    algo_counts: dict[str, int] = defaultdict(int)
    for j in jobs:
        algo_counts[j.algorithm] += 1
    algo_labels = {
        "gaussian_copula": "Gaussian Copula",
        "ctgan": "CTGAN",
        "tvae": "TVAE",
        "smote": "SMOTE",
    }
    algorithm_usage = [
        {"algorithm": algo_labels.get(k, k), "key": k, "count": v}
        for k, v in sorted(algo_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    # Quality score trend
    quality_trend = [
        {
            "job_name": j.job_name[:22],
            "date": j.created_at.strftime("%b %d"),
            "algorithm": algo_labels.get(j.algorithm, j.algorithm),
            "quality_score": round(j.overall_quality_score, 2),
        }
        for j in jobs
        if j.overall_quality_score is not None
    ][-15:]

    # Dataset distribution overview
    dataset_distribution = [
        {
            "name": d.name[:24],
            "rows": d.row_count,
            "columns": d.column_count,
            "numerical": len(d.numerical_columns or []),
            "categorical": len(d.categorical_columns or []),
        }
        for d in datasets[-10:]
    ]

    recent_activities = [
        {
            "id": str(a.id),
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "description": a.description,
            "created_at": a.created_at.isoformat(),
        }
        for a in activities
    ]

    recent_reports = []
    for ev in evals:
        j = job_map.get(str(ev.job_id))
        if not j:
            continue
        ds = dataset_map.get(str(j.dataset_id))
        pr = privacy_map.get(str(ev.job_id))
        recent_reports.append(
            {
                "job_id": str(j.id),
                "job_name": j.job_name,
                "dataset_name": ds.name if ds else "Unknown",
                "algorithm": j.algorithm,
                "overall_quality_score": ev.overall_quality_score,
                "statistical_score": ev.statistical_score,
                "ml_utility_score": ev.ml_utility_score,
                "privacy_risk_level": pr.overall_risk_level if pr else None,
                "created_at": ev.created_at.isoformat(),
            }
        )

    return DashboardSummaryOut(
        total_datasets=len(datasets),
        total_synthetic_records=total_synth_records,
        total_generation_jobs=len(jobs),
        completed_jobs=completed_jobs,
        failed_jobs=failed_jobs,
        active_jobs=active_jobs,
        average_quality_score=avg_quality,
        uploads_over_time=uploads_over_time,
        synthetic_records_over_time=synth_over_time,
        algorithm_usage=algorithm_usage,
        quality_trend=quality_trend,
        dataset_distribution=dataset_distribution,
        recent_activities=recent_activities,
        recent_reports=recent_reports,
    )
