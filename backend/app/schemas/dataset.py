from datetime import datetime
from typing import Any, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict


class DatasetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    name: str
    description: Optional[str] = None
    original_filename: str
    file_size_bytes: int
    row_count: int
    column_count: int
    missing_values_count: int
    duplicate_rows_count: int
    numerical_columns: list[str]
    categorical_columns: list[str]
    column_dtypes: dict[str, str]
    has_profile: bool = False
    is_sample: bool
    created_at: datetime
    updated_at: datetime


class DatasetDetailOut(DatasetOut):
    profile_data: Optional[dict[str, Any]] = None


class DatasetPreviewOut(BaseModel):
    dataset_id: UUID
    columns: list[str]
    dtypes: dict[str, str]
    rows: list[dict[str, Any]]
    total_rows: int
    preview_rows: int
    offset: int


class SampleDatasetInfo(BaseModel):
    key: str
    name: str
    description: str
    task_hint: str
    target_column: str
    rows: int
    columns: int
