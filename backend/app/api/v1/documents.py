from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.document import Document
from app.models.enums import UserRole
from app.models.user import User
from app.ocr.service import (
    extract_document_ocr,
    get_authorized_document,
    upload_petition_document,
)
from app.schemas.document import DocumentExtractionResponse, DocumentResponse
from app.services.storage import get_storage_backend

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.get("", response_model=List[DocumentResponse])
def list_documents(
    ocr_status: Optional[str] = Query(default=None),
    unattached_only: bool = Query(default=False),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    stmt = select(Document).order_by(Document.uploaded_at.desc()).limit(100)
    if ocr_status:
        stmt = stmt.where(Document.ocr_status == ocr_status)
    if unattached_only:
        stmt = stmt.where(Document.petition_id.is_(None))
    return db.execute(stmt).scalars().all()


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    petition_id: Optional[uuid.UUID] = Form(default=None),
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return await upload_petition_document(
        db,
        file=file,
        petition_id=petition_id,
        current_user=current_user,
        ip_address=ip,
    )


@router.post("/{document_id}/extract", response_model=DocumentExtractionResponse)
def extract_document(
    request: Request,
    document_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMINISTRATOR, UserRole.OFFICE_STAFF)),
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return extract_document_ocr(
        db,
        document_id=document_id,
        current_user=current_user,
        ip_address=ip,
    )


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document(
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_authorized_document(db, document_id=document_id, current_user=current_user)


@router.get("/{document_id}/download")
def download_document(
    document_id: uuid.UUID,
    inline: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = get_authorized_document(db, document_id=document_id, current_user=current_user)
    storage = get_storage_backend()
    content = storage.read_bytes(doc.storage_key)

    disposition = "inline" if inline else "attachment"
    safe_filename = doc.original_filename.replace('"', "")
    return Response(
        content=content,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
