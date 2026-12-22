from pathlib import Path
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.evaluation.statistical import evaluate_statistical_similarity
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.user import User
from app.schemas.evaluation import EvaluationOut, EvaluationRequest
from app.services.activity import log_activity
from app.services.jobs import compute_overall_quality
from app.utils.csv_utils import load_csv

router = APIRouter(prefix="/evaluation", tags=["Quality Evaluation"])


@router.post("/run", response_model=EvaluationOut)
def run_evaluation(
    payload: EvaluationRequest,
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
            detail="Job must be completed before running evaluation.",
        )
    dataset = db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
    if not dataset or not Path(dataset.storage_path).is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original dataset file not found.")

    real_df = load_csv(dataset.storage_path)
    synth_df = load_csv(job.output_path)
    common_cols = [c for c in real_df.columns if c in synth_df.columns]
    real_sub = real_df[common_cols]

    stat_details = evaluate_statistical_similarity(real_sub, synth_df)
    ml_details = None
    ml_score = None
    target = payload.target_column or job.target_column
    if payload.run_ml_utility:
        try:
            from app.evaluation.ml_utility import detect_target_column, evaluate_ml_utility_tstr

            target = target or detect_target_column(real_sub)
            ml_details = evaluate_ml_utility_tstr(
                real_sub,
                synth_df,
                target_column=target,
                test_size=payload.test_size,
                random_seed=job.random_seed,
            )
            if ml_details.get("available"):
                ml_score = ml_details.get("overall_utility_score")
        except ImportError as exc:
            ml_details = {
                "available": False,
                "reason": (
                    f"ML utility evaluation unavailable in this Python environment ({exc}). "
                    "Run SynthForge via Docker (docker compose up --build) for full scikit-learn support."
                ),
            }

    overall = compute_overall_quality(stat_details["overall_score"], ml_score)

    ev = db.query(EvaluationResult).filter(EvaluationResult.job_id == job.id).first()
    if not ev:
        ev = EvaluationResult(user_id=current_user.id, job_id=job.id)
        db.add(ev)

    ev.statistical_score = stat_details["overall_score"]
    ev.ml_utility_score = ml_score
    ev.overall_quality_score = overall
    ev.statistical_details = stat_details
    ev.ml_utility_details = ml_details
    ev.target_column = (ml_details or {}).get("target_column") or target
    ev.task_type = (ml_details or {}).get("task_type")
    job.overall_quality_score = overall
    db.commit()
    db.refresh(ev)

    log_activity(
        db,
        user_id=current_user.id,
        action="evaluation_completed",
        entity_type="evaluation",
        entity_id=str(job.id),
        description=f"Evaluated '{job.job_name}' (Quality: {overall:.1f}%, Stat: {ev.statistical_score:.1f}%)",
    )
    return EvaluationOut.model_validate(ev)


@router.get("/{job_id}", response_model=EvaluationOut)
def get_evaluation(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = (
        db.query(EvaluationResult)
        .filter(EvaluationResult.job_id == job_id, EvaluationResult.user_id == current_user.id)
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evaluation result not found.")
    return EvaluationOut.model_validate(ev)
