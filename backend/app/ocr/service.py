import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AuthorizationError, ConflictError, NotFoundError
from app.models.assignment import Assignment
from app.models.document import Document
from app.models.enums import OCRStatus, UserRole
from app.models.user import User
from app.ocr.base import BaseOCREngine
from app.ocr.field_extractor import extract_structured_fields
from app.ocr.paddle_engine import PaddleOCREngine
from app.ocr.validator import validate_uploaded_file
from app.services.audit_service import record_audit_event
from app.services.storage import get_storage_backend

_ocr_engine: Optional[BaseOCREngine] = None


def get_ocr_engine() -> BaseOCREngine:
    global _ocr_engine
    if _ocr_engine is None:
        _ocr_engine = PaddleOCREngine()
    return _ocr_engine


async def upload_petition_document(
    db: Session,
    *,
    file: UploadFile,
    petition_id: Optional[uuid.UUID],
    current_user: User,
    ip_address: Optional[str] = None,
) -> Document:
    content = await file.read()
    validated = validate_uploaded_file(
        filename=file.filename,
        content_type=file.content_type,
        content=content,
    )

    if petition_id is not None:
        duplicate = db.execute(
            select(Document).where(
                Document.petition_id == petition_id,
                Document.checksum == validated.checksum,
            )
        ).scalar_one_or_none()
        if duplicate is not None:
            raise ConflictError(
                f"This exact file ('{duplicate.original_filename}') is already attached to the petition."
            )

    storage = get_storage_backend()
    storage_key = storage.save_bytes(validated.content, validated.extension)

    doc = Document(
        petition_id=petition_id,
        original_filename=validated.original_filename,
        storage_key=storage_key,
        file_type=validated.extension,
        mime_type=validated.mime_type,
        file_size=validated.file_size,
        checksum=validated.checksum,
        ocr_status=OCRStatus.PENDING.value,
        uploaded_by=current_user.id,
        uploaded_at=datetime.now(timezone.utc),
    )
    db.add(doc)
    db.flush()

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="DOCUMENT_UPLOADED",
        entity_type="document",
        entity_id=str(doc.id),
        metadata={
            "filename": doc.original_filename,
            "file_type": doc.file_type,
            "file_size": doc.file_size,
            "petition_id": str(petition_id) if petition_id else None,
        },
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(doc)
    return doc


def assert_document_access(db: Session, doc: Document, current_user: User) -> None:
    if current_user.role in {UserRole.ADMINISTRATOR.value, UserRole.OFFICE_STAFF.value}:
        return
    if doc.petition_id is None:
        if doc.uploaded_by != current_user.id:
            raise AuthorizationError("You do not have permission to access this document.")
        return

    assigned = db.execute(
        select(Assignment).where(
            Assignment.petition_id == doc.petition_id,
            Assignment.official_id == current_user.id,
            Assignment.ended_at.is_(None),
        )
    ).scalar_one_or_none()
    if assigned is None:
        raise AuthorizationError("You do not have permission to access this petition's documents.")


def get_authorized_document(
    db: Session, *, document_id: uuid.UUID, current_user: User
) -> Document:
    doc = db.get(Document, document_id)
    if doc is None:
        raise NotFoundError("Document not found.")
    assert_document_access(db, doc, current_user)
    return doc


def extract_document_ocr(
    db: Session,
    *,
    document_id: uuid.UUID,
    current_user: User,
    engine: Optional[BaseOCREngine] = None,
    ip_address: Optional[str] = None,
) -> dict:
    doc = get_authorized_document(db, document_id=document_id, current_user=current_user)
    storage = get_storage_backend()
    local_path = storage.resolve_local_path(doc.storage_key)

    ocr_engine = engine or get_ocr_engine()
    result = ocr_engine.extract_text(local_path, doc.file_type)
    extracted = extract_structured_fields(result.raw_text) if result.raw_text else extract_structured_fields("")

    doc.ocr_status = OCRStatus.COMPLETED.value if result.success else OCRStatus.FAILED.value
    doc.ocr_raw_text = result.raw_text or None
    doc.ocr_extracted_fields = extracted
    doc.ocr_confidence = result.confidence
    doc.ocr_engine = result.engine_name
    doc.ocr_error = result.error_message

    record_audit_event(
        db,
        actor_id=current_user.id,
        action="DOCUMENT_OCR_PROCESSED",
        entity_type="document",
        entity_id=str(doc.id),
        metadata={
            "ocr_status": doc.ocr_status,
            "ocr_engine": doc.ocr_engine,
            "confidence": doc.ocr_confidence,
        },
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(doc)

    return {
        "document_id": doc.id,
        "ocr_status": doc.ocr_status,
        "ocr_engine": doc.ocr_engine or ocr_engine.engine_name,
        "raw_text": result.raw_text,
        "confidence": result.confidence,
        "extracted_fields": extracted,
        "warning": result.error_message,
    }
