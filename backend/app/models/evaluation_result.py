from datetime import datetime, timezone
from typing import Optional
from uuid import uuid4
from sqlalchemy import DateTime, Float, ForeignKey, JSON, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database.base import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class EvaluationResult(Base):
    __tablename__ = "evaluation_results"

    id: Mapped[object] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    user_id: Mapped[object] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    job_id: Mapped[object] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("generation_jobs.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    statistical_score: Mapped[float] = mapped_column(Float, nullable=False)
    ml_utility_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    overall_quality_score: Mapped[float] = mapped_column(Float, nullable=False)
    statistical_details: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    ml_utility_details: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    target_column: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    task_type: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    job = relationship("GenerationJob", back_populates="evaluation_result")
