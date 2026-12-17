import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.enums import PetitionPriority, PetitionStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PetitionSequence(Base):
    __tablename__ = "petition_sequences"

    year: Mapped[int] = mapped_column(Integer, primary_key=True)
    last_number: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class Petition(Base):
    __tablename__ = "petitions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reference_number: Mapped[str] = mapped_column(String(32), nullable=False, unique=True, index=True)

    petitioner_name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    contact_information: Mapped[str] = mapped_column(String(120), nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    district: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    taluk: Mapped[str] = mapped_column(String(100), nullable=False)
    village: Mapped[str] = mapped_column(String(120), nullable=False)

    subject: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default=PetitionStatus.REGISTERED.value, index=True
    )
    priority: Mapped[str] = mapped_column(
        String(20), nullable=False, default=PetitionPriority.NORMAL.value, index=True
    )
    registration_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

    ai_suggested_category: Mapped[str | None] = mapped_column(String(100), nullable=True)
    ai_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_prediction_source: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ocr_reviewed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    registered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow, index=True
    )

    category = relationship("Category", back_populates="petitions")
    creator = relationship("User", back_populates="created_petitions", foreign_keys=[created_by])
    documents = relationship("Document", back_populates="petition", cascade="all, delete-orphan")
    assignments = relationship(
        "Assignment",
        back_populates="petition",
        cascade="all, delete-orphan",
        order_by="Assignment.assigned_at.desc()",
    )
    status_history = relationship(
        "StatusHistory",
        back_populates="petition",
        cascade="all, delete-orphan",
        order_by="StatusHistory.changed_at.asc()",
    )

    __table_args__ = (
        Index("ix_petitions_status_registered", "status", "registered_at"),
        Index("ix_petitions_category_status", "category_id", "status"),
    )
