from datetime import datetime
from typing import Any, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class EvaluationRequest(BaseModel):
    job_id: UUID
    target_column: Optional[str] = None
    run_ml_utility: bool = True
    test_size: float = Field(0.25, ge=0.1, le=0.4)


class EvaluationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_id: UUID
    statistical_score: float
    ml_utility_score: Optional[float] = None
    overall_quality_score: float
    statistical_details: dict[str, Any]
    ml_utility_details: Optional[dict[str, Any]] = None
    target_column: Optional[str] = None
    task_type: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class PrivacyRequest(BaseModel):
    job_id: UUID
    quasi_identifiers: Optional[list[str]] = None
    sensitive_column: Optional[str] = None


class PrivacyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    job_id: UUID
    overall_risk_level: str
    risk_score: float
    exact_duplicate_count: int
    exact_duplicate_rate: float
    metrics: dict[str, Any]
    warnings: list[str]
    limitations: list[str]
    created_at: datetime
    updated_at: datetime


class BenchmarkRequest(BaseModel):
    dataset_id: UUID
    name: str = Field(..., min_length=2, max_length=200)
    algorithms: list[str] = Field(default_factory=lambda: ["gaussian_copula", "ctgan", "tvae"])
    num_rows: int = Field(500, ge=50, le=50000)
    target_column: Optional[str] = None
    epochs: int = Field(40, ge=5, le=300)
    random_seed: int = Field(42, ge=0, le=2_147_483_647)


class BenchmarkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    dataset_id: UUID
    dataset_name: Optional[str] = None
    name: str
    status: str
    algorithms: list[str]
    num_rows: int
    target_column: Optional[str] = None
    results: list[dict[str, Any]]
    error_message: Optional[str] = None
    execution_time_sec: Optional[float] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None


class DashboardSummaryOut(BaseModel):
    total_datasets: int
    total_synthetic_records: int
    total_generation_jobs: int
    completed_jobs: int
    failed_jobs: int
    active_jobs: int
    average_quality_score: Optional[float] = None
    uploads_over_time: list[dict[str, Any]]
    synthetic_records_over_time: list[dict[str, Any]]
    algorithm_usage: list[dict[str, Any]]
    quality_trend: list[dict[str, Any]]
    dataset_distribution: list[dict[str, Any]]
    recent_activities: list[dict[str, Any]]
    recent_reports: list[dict[str, Any]]
