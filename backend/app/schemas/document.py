from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid

from pydantic import BaseModel


class ExtractedFields(BaseModel):
    petitioner_name: Optional[str] = None
    subject: Optional[str] = None
    address: Optional[str] = None
    contact_number: Optional[str] = None
    description: Optional[str] = None
    district: Optional[str] = None
    taluk: Optional[str] = None
    village: Optional[str] = None
    keywords: List[str] = []


class DocumentResponse(BaseModel):
    id: uuid.UUID
    petition_id: Optional[uuid.UUID] = None
    original_filename: str
    file_type: str
    mime_type: str
    file_size: int
    checksum: str
    ocr_status: str
    ocr_raw_text: Optional[str] = None
    ocr_extracted_fields: Optional[Dict[str, Any]] = None
    ocr_confidence: Optional[float] = None
    ocr_engine: Optional[str] = None
    ocr_error: Optional[str] = None
    uploaded_by: uuid.UUID
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class DocumentExtractionResponse(BaseModel):
    document_id: uuid.UUID
    ocr_status: str
    ocr_engine: str
    raw_text: str
    confidence: Optional[float] = None
    extracted_fields: ExtractedFields
    warning: Optional[str] = None
