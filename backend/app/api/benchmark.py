from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.benchmark_result import BenchmarkResult
from app.models.dataset import Dataset
from app.models.user import User
from app.schemas.evaluation import BenchmarkOut, BenchmarkRequest
from app.services.activity import log_activity
from app.services.jobs import submit_benchmark_job

router = APIRouter(prefix="/benchmark", tags=["Model Benchmarking"])

ALLOWED_BENCH_ALGOS = {"gaussian_copula", "ctgan", "tvae"}


def _to_bench_out(db: Session, b: BenchmarkResult) -> BenchmarkOut:
    ds = db.query(Dataset).filter(Dataset.id == b.dataset_id).first()
    return BenchmarkOut(
        id=b.id,
        dataset_id=b.dataset_id,
        dataset_name=ds.name if ds else None,
        name=b.name,
        status=b.status,
        algorithms=b.algorithms or [],
        num_rows=b.num_rows,
        target_column=b.target_column,
        results=b.results or [],
        error_message=b.error_message,
        execution_time_sec=b.execution_time_sec,
        created_at=b.created_at,
        updated_at=b.updated_at,
        completed_at=b.completed_at,
    )


@router.post("/run", response_model=BenchmarkOut, status_code=status.HTTP_202_ACCEPTED)
def start_benchmark(
    payload: BenchmarkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ds = (
        db.query(Dataset)
        .filter(Dataset.id == payload.dataset_id, Dataset.user_id == current_user.id)
        .first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")

    algos = [a for a in payload.algorithms if a in ALLOWED_BENCH_ALGOS]
    if len(algos) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least 2 algorithms among Gaussian Copula, CTGAN, and TVAE.",
        )

    bench = BenchmarkResult(
        user_id=current_user.id,
        dataset_id=ds.id,
        name=payload.name.strip(),
        status="queued",
        algorithms=algos,
        num_rows=payload.num_rows,
        target_column=payload.target_column,
        results=[],
    )
    db.add(bench)
    db.commit()
    db.refresh(bench)

    log_activity(
        db,
        user_id=current_user.id,
        action="benchmark_started",
        entity_type="benchmark",
        entity_id=str(bench.id),
        description=f"Started benchmark '{bench.name}' ({', '.join(algos)}) on '{ds.name}'",
    )

    submit_benchmark_job(bench.id, epochs=payload.epochs, random_seed=payload.random_seed)
    return _to_bench_out(db, bench)


@router.get("", response_model=list[BenchmarkOut])
def list_benchmarks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(BenchmarkResult)
        .filter(BenchmarkResult.user_id == current_user.id)
        .order_by(BenchmarkResult.created_at.desc())
        .all()
    )
    return [_to_bench_out(db, b) for b in rows]


@router.get("/{benchmark_id}", response_model=BenchmarkOut)
def get_benchmark(
    benchmark_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    b = (
        db.query(BenchmarkResult)
        .filter(BenchmarkResult.id == benchmark_id, BenchmarkResult.user_id == current_user.id)
        .first()
    )
    if not b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Benchmark not found.")
    return _to_bench_out(db, b)
