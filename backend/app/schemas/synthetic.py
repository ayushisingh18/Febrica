from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


AlgorithmType = Literal["gaussian_copula", "ctgan", "tvae", "smote"]
MissingStrategy = Literal["impute", "drop", "keep"]


class GenerationRequest(BaseModel):
    dataset_id: UUID
    job_name: str = Field(..., min_length=2, max_length=200)
    algorithm: AlgorithmType
    num_rows: int = Field(..., ge=10, le=100000)
    random_seed: int = Field(42, ge=0, le=2_147_483_647)
    selected_columns: Optional[list[str]] = None
    missing_value_strategy: MissingStrategy = "impute"
    target_column: Optional[str] = None
    auto_evaluate: bool = True
    parameters: dict[str, Any] = Field(default_factory=dict)


class GenerationJobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    dataset_id: UUID
    dataset_name: Optional[str] = None
    job_name: str
    algorithm: str
    status: str
    progress: int
    status_message: str
    requested_rows: int
    generated_rows: int
    random_seed: int
    selected_columns: list[str]
    parameters: dict[str, Any]
    missing_value_strategy: str
    target_column: Optional[str] = None
    training_time_sec: Optional[float] = None
    generation_time_sec: Optional[float] = None
    execution_time_sec: Optional[float] = None
    overall_quality_score: Optional[float] = None
    error_message: Optional[str] = None
    has_evaluation: bool = False
    has_privacy_report: bool = False
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None


class JobPreviewOut(BaseModel):
    job_id: UUID
    columns: list[str]
    rows: list[dict[str, Any]]
    total_rows: int
    preview_rows: int
