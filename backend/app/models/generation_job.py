from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4
from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class GenerationJob(Base):
    __tablename__ = "generation_jobs"
    __table_args__ = (
        Index("ix_generation_jobs_user_created", "user_id", "created_at"),
        Index("ix_generation_jobs_dataset_status", "dataset_id", "status"),
    )

    id: Mapped[object] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[object] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    dataset_id: Mapped[object] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    job_name: Mapped[str] = mapped_column(String(200), nullable=False)
    algorithm: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False, index=True)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status_message: Mapped[str] = mapped_column(String(255), default="Queued for processing", nullable=False)

    requested_rows: Mapped[int] = mapped_column(Integer, nullable=False)
    generated_rows: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    random_seed: Mapped[int] = mapped_column(Integer, default=42, nullable=False)
    selected_columns: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    parameters: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    missing_value_strategy: Mapped[str] = mapped_column(String(32), default="impute", nullable=False)
    target_column: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)

    output_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    model_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    training_time_sec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    generation_time_sec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    execution_time_sec: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    overall_quality_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    owner = relationship("User", back_populates="generation_jobs")
    dataset = relationship("Dataset", back_populates="generation_jobs")
    evaluation_result = relationship(
        "EvaluationResult", back_populates="job", uselist=False, cascade="all, delete-orphan"
    )
    privacy_report = relationship(
        "PrivacyReport", back_populates="job", uselist=False, cascade="all, delete-orphan"
    )
