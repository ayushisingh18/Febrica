from pathlib import Path
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.dataset import Dataset
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.models.user import User
from app.schemas.evaluation import PrivacyOut, PrivacyRequest
from app.services.activity import log_activity
from app.utils.csv_utils import load_csv

router = APIRouter(prefix="/privacy", tags=["Privacy Analysis"])


@router.post("/analyze", response_model=PrivacyOut)
def run_privacy_analysis(
    payload: PrivacyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = (
        db.query(GenerationJob)
        .filter(GenerationJob.id == payload.job_id, GenerationJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Generation job not found.")
    if job.status != "completed" or not job.output_path or not Path(job.output_path).is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Job must be completed before running privacy analysis.",
        )
    dataset = db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
    if not dataset or not Path(dataset.storage_path).is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original dataset file not found.")

    real_df = load_csv(dataset.storage_path)
    synth_df = load_csv(job.output_path)

    try:
        from app.privacy.analyzer import analyze_privacy_risk
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                f"Privacy analyzer could not load scikit-learn in this environment ({exc}). "
                "Run SynthForge via Docker (docker compose up --build) for full ML support."
            ),
        )

    result = analyze_privacy_risk(
        real_df,
        synth_df,
        quasi_identifiers=payload.quasi_identifiers,
        sensitive_column=payload.sensitive_column,
    )

    pr = db.query(PrivacyReport).filter(PrivacyReport.job_id == job.id).first()
    if not pr:
        pr = PrivacyReport(user_id=current_user.id, job_id=job.id)
        db.add(pr)
    pr.overall_risk_level = result["overall_risk_level"]
    pr.risk_score = result["risk_score"]
    pr.exact_duplicate_count = result["exact_duplicate_count"]
    pr.exact_duplicate_rate = result["exact_duplicate_rate"]
    pr.metrics = result["metrics"]
    pr.warnings = result["warnings"]
    pr.limitations = result["limitations"]
    db.commit()
    db.refresh(pr)

    log_activity(
        db,
        user_id=current_user.id,
        action="privacy_analyzed",
        entity_type="privacy_report",
        entity_id=str(job.id),
        description=f"Privacy assessment for '{job.job_name}': {pr.overall_risk_level.upper()} risk ({pr.risk_score:.1f}/100)",
    )
    return PrivacyOut.model_validate(pr)


@router.get("/{job_id}", response_model=PrivacyOut)
def get_privacy_report(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pr = (
        db.query(PrivacyReport)
        .filter(PrivacyReport.job_id == job_id, PrivacyReport.user_id == current_user.id)
        .first()
    )
    if not pr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Privacy report not found.")
    return PrivacyOut.model_validate(pr)
