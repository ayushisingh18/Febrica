from __future__ import annotations

import logging
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

import numpy as np
from app.core.config import settings
from app.core.storage import model_file_path, synthetic_file_path
from app.database.session import SessionLocal
from app.evaluation.statistical import evaluate_statistical_similarity
from app.models.benchmark_result import BenchmarkResult
from app.models.dataset import Dataset
from app.models.evaluation_result import EvaluationResult
from app.models.generation_job import GenerationJob
from app.models.privacy_report import PrivacyReport
from app.services.activity import log_activity
from app.synthetic.model_store import save_model_artifact
from app.utils.csv_utils import load_csv

logger = logging.getLogger("synthforge.jobs")

_executor: Optional[ThreadPoolExecutor] = None


def get_executor() -> ThreadPoolExecutor:
    global _executor
    if _executor is None:
        _executor = ThreadPoolExecutor(max_workers=max(1, settings.MAX_WORKERS), thread_name_prefix="synthforge")
    return _executor


def recover_stale_jobs() -> None:
    """Mark jobs left in non-terminal state after a server restart as failed."""
    db = SessionLocal()
    try:
        active_statuses = ("queued", "preparing", "training", "sampling", "evaluating")
        stale_jobs = db.query(GenerationJob).filter(GenerationJob.status.in_(active_statuses)).all()
        for job in stale_jobs:
            job.status = "failed"
            job.status_message = "Interrupted by server restart"
            job.error_message = "Background worker stopped before this job completed. Please re-run the job."
        stale_benches = (
            db.query(BenchmarkResult).filter(BenchmarkResult.status.in_(("queued", "running"))).all()
        )
        for bench in stale_benches:
            bench.status = "failed"
            bench.error_message = "Interrupted by server restart. Please re-run the benchmark."
        if stale_jobs or stale_benches:
            db.commit()
    except Exception as exc:
        logger.warning("Could not recover stale jobs: %s", exc)
        db.rollback()
    finally:
        db.close()


def _update_job(db, job: GenerationJob, status: str, progress: int, message: str) -> None:
    job.status = status
    job.progress = progress
    job.status_message = message
    db.commit()


def compute_overall_quality(stat_score: float, ml_score: Optional[float]) -> float:
    if ml_score is None:
        return round(float(stat_score), 2)
    return round(float(0.6 * stat_score + 0.4 * ml_score), 2)


def run_generation_pipeline(job_id: UUID, auto_evaluate: bool = True) -> None:
    db = SessionLocal()
    t_total = time.perf_counter()
    try:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if not job:
            return
        dataset = db.query(Dataset).filter(Dataset.id == job.dataset_id).first()
        if not dataset:
            job.status = "failed"
            job.status_message = "Source dataset not found"
            job.error_message = "The source dataset was deleted before generation started."
            db.commit()
            return

        _update_job(db, job, "preparing", 10, "Loading source dataset")
        real_df = load_csv(dataset.storage_path)

        def on_progress(pct: int, msg: str) -> None:
            stage = "sampling" if pct >= 70 else ("training" if pct >= 30 else "preparing")
            _update_job(db, job, stage, pct, msg)

        from app.synthetic.engine import generate_synthetic_data

        output = generate_synthetic_data(
            df=real_df,
            algorithm=job.algorithm,
            num_rows=job.requested_rows,
            random_seed=job.random_seed,
            selected_columns=job.selected_columns or None,
            missing_value_strategy=job.missing_value_strategy,
            target_column=job.target_column,
            parameters=job.parameters or {},
            on_progress=on_progress,
        )

        # Persist synthetic CSV securely
        out_path = synthetic_file_path(job.user_id, job.id)
        output.synthetic_df.to_csv(out_path, index=False)
        job.output_path = str(out_path)
        job.generated_rows = int(len(output.synthetic_df))
        job.training_time_sec = output.training_time_sec
        job.generation_time_sec = output.generation_time_sec

        # Save fitted model artifact via joblib (best-effort)
        try:
            m_path = model_file_path(job.user_id, job.id)
            save_model_artifact(output.model_artifact, m_path)
            job.model_path = str(m_path)
        except Exception as m_exc:
            logger.warning("Model persistence skipped for job %s: %s", job.id, m_exc)

        params = dict(job.parameters or {})
        params["engine_notes"] = output.notes
        job.parameters = params
        db.commit()

        # Automatic post-generation evaluation & privacy assessment
        if auto_evaluate:
            _update_job(db, job, "evaluating", 92, "Computing statistical similarity, TSTR utility & privacy checks")
            common_cols = [c for c in real_df.columns if c in output.synthetic_df.columns]
            real_sub = real_df[common_cols]

            stat_details = evaluate_statistical_similarity(real_sub, output.synthetic_df)
            from app.evaluation.ml_utility import detect_target_column, evaluate_ml_utility_tstr
            from app.privacy.analyzer import analyze_privacy_risk

            target = job.target_column or detect_target_column(real_sub)
            ml_details = evaluate_ml_utility_tstr(
                real_sub,
                output.synthetic_df,
                target_column=target,
                random_seed=job.random_seed,
            )
            ml_score = ml_details.get("overall_utility_score") if ml_details.get("available") else None
            overall = compute_overall_quality(stat_details["overall_score"], ml_score)

            ev = db.query(EvaluationResult).filter(EvaluationResult.job_id == job.id).first()
            if not ev:
                ev = EvaluationResult(user_id=job.user_id, job_id=job.id)
                db.add(ev)
            ev.statistical_score = stat_details["overall_score"]
            ev.ml_utility_score = ml_score
            ev.overall_quality_score = overall
            ev.statistical_details = stat_details
            ev.ml_utility_details = ml_details
            ev.target_column = ml_details.get("target_column") or target
            ev.task_type = ml_details.get("task_type")
            job.overall_quality_score = overall

            priv = analyze_privacy_risk(real_sub, output.synthetic_df)
            pr = db.query(PrivacyReport).filter(PrivacyReport.job_id == job.id).first()
            if not pr:
                pr = PrivacyReport(user_id=job.user_id, job_id=job.id)
                db.add(pr)
            pr.overall_risk_level = priv["overall_risk_level"]
            pr.risk_score = priv["risk_score"]
            pr.exact_duplicate_count = priv["exact_duplicate_count"]
            pr.exact_duplicate_rate = priv["exact_duplicate_rate"]
            pr.metrics = priv["metrics"]
            pr.warnings = priv["warnings"]
            pr.limitations = priv["limitations"]
            db.commit()

        job.execution_time_sec = round(time.perf_counter() - t_total, 3)
        job.status = "completed"
        job.progress = 100
        job.status_message = f"Completed — {job.generated_rows:,} synthetic records generated"
        job.completed_at = datetime.now(timezone.utc)
        db.commit()

        log_activity(
            db,
            user_id=job.user_id,
            action="generation_completed",
            entity_type="generation_job",
            entity_id=str(job.id),
            description=(
                f"Generated {job.generated_rows:,} rows for '{dataset.name}' using "
                f"{job.algorithm.replace('_', ' ').upper()}"
                + (f" (Quality: {job.overall_quality_score:.1f}%)" if job.overall_quality_score is not None else "")
            ),
            metadata={"algorithm": job.algorithm, "rows": job.generated_rows, "quality": job.overall_quality_score},
        )
    except Exception as exc:
        logger.error("Generation job %s failed: %s\n%s", job_id, exc, traceback.format_exc())
        db.rollback()
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if job:
            job.status = "failed"
            job.status_message = "Generation failed"
            job.error_message = str(exc)[:1000]
            job.execution_time_sec = round(time.perf_counter() - t_total, 3)
            db.commit()
            log_activity(
                db,
                user_id=job.user_id,
                action="generation_failed",
                entity_type="generation_job",
                entity_id=str(job.id),
                description=f"Generation job '{job.job_name}' failed: {str(exc)[:180]}",
            )
    finally:
        db.close()


def run_benchmark_pipeline(benchmark_id: UUID, epochs: int = 40, random_seed: int = 42) -> None:
    db = SessionLocal()
    t_all = time.perf_counter()
    try:
        bench = db.query(BenchmarkResult).filter(BenchmarkResult.id == benchmark_id).first()
        if not bench:
            return
        dataset = db.query(Dataset).filter(Dataset.id == bench.dataset_id).first()
        if not dataset:
            bench.status = "failed"
            bench.error_message = "Source dataset no longer exists."
            db.commit()
            return

        bench.status = "running"
        db.commit()

        real_df = load_csv(dataset.storage_path)
        from app.evaluation.ml_utility import detect_target_column, evaluate_ml_utility_tstr
        from app.privacy.analyzer import analyze_privacy_risk
        from app.synthetic.engine import generate_synthetic_data

        target = bench.target_column or detect_target_column(real_df)
        results_list: list[dict] = []

        for algo in bench.algorithms:
            if algo not in ("gaussian_copula", "ctgan", "tvae"):
                continue
            try:
                out = generate_synthetic_data(
                    df=real_df,
                    algorithm=algo,
                    num_rows=bench.num_rows,
                    random_seed=random_seed,
                    missing_value_strategy="impute",
                    parameters={"epochs": epochs} if algo in ("ctgan", "tvae") else {},
                )
                stat = evaluate_statistical_similarity(real_df, out.synthetic_df)
                ml = evaluate_ml_utility_tstr(
                    real_df, out.synthetic_df, target_column=target, random_seed=random_seed
                )
                priv = analyze_privacy_risk(real_df, out.synthetic_df)
                ml_score = ml.get("overall_utility_score") if ml.get("available") else None
                overall = compute_overall_quality(stat["overall_score"], ml_score)

                results_list.append(
                    {
                        "algorithm": algo,
                        "status": "completed",
                        "dataset_rows": int(len(out.synthetic_df)),
                        "training_time_sec": out.training_time_sec,
                        "generation_time_sec": out.generation_time_sec,
                        "total_time_sec": round(out.training_time_sec + out.generation_time_sec, 3),
                        "statistical_score": stat["overall_score"],
                        "correlation_score": stat.get("correlation_similarity_score"),
                        "mean_ks_statistic": stat.get("mean_ks_statistic"),
                        "mean_js_divergence": stat.get("mean_js_divergence"),
                        "ml_utility_score": ml_score,
                        "overall_quality_score": overall,
                        "privacy_risk_score": priv["risk_score"],
                        "privacy_risk_level": priv["overall_risk_level"],
                        "exact_duplicate_rate": priv["exact_duplicate_rate"],
                        "near_copy_rate": priv["metrics"]["memorization_nndr"]["near_copy_rate_pct"],
                    }
                )
            except Exception as algo_exc:
                logger.warning("Benchmark %s algorithm %s failed: %s", benchmark_id, algo, algo_exc)
                results_list.append(
                    {
                        "algorithm": algo,
                        "status": "failed",
                        "error": str(algo_exc)[:400],
                    }
                )
            bench.results = list(results_list)
            db.commit()

        bench.results = results_list
        bench.execution_time_sec = round(time.perf_counter() - t_all, 3)
        bench.status = "completed" if any(r.get("status") == "completed" for r in results_list) else "failed"
        bench.completed_at = datetime.now(timezone.utc)
        db.commit()

        log_activity(
            db,
            user_id=bench.user_id,
            action="benchmark_completed",
            entity_type="benchmark",
            entity_id=str(bench.id),
            description=f"Completed benchmark '{bench.name}' across {len(results_list)} algorithms on '{dataset.name}'",
        )
    except Exception as exc:
        logger.error("Benchmark %s failed: %s", benchmark_id, exc)
        db.rollback()
        bench = db.query(BenchmarkResult).filter(BenchmarkResult.id == benchmark_id).first()
        if bench:
            bench.status = "failed"
            bench.error_message = str(exc)[:1000]
            bench.execution_time_sec = round(time.perf_counter() - t_all, 3)
            db.commit()
    finally:
        db.close()


def submit_generation_job(job_id: UUID, auto_evaluate: bool = True) -> None:
    get_executor().submit(run_generation_pipeline, job_id, auto_evaluate)


def submit_benchmark_job(benchmark_id: UUID, epochs: int = 40, random_seed: int = 42) -> None:
    get_executor().submit(run_benchmark_pipeline, benchmark_id, epochs, random_seed)
