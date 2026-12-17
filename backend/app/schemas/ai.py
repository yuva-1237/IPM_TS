from typing import List, Optional

from pydantic import BaseModel, Field


class ClassifyRequest(BaseModel):
    subject: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=10000)


class CategoryScore(BaseModel):
    category: str
    confidence: float


class ClassifyResponse(BaseModel):
    suggested_category: str
    confidence: float
    prediction_source: str  # "trained_model" | "uncertain" | "rule_based_fallback" | "unclassified"
    top_candidates: List[CategoryScore]
    normalized_text_preview: str
    disclaimer: str = (
        "AI suggestion for administrative assistance only. Authorised staff must review and confirm."
    )


class AIHealthResponse(BaseModel):
    classifier_status: str
    classifier_type: str
    ocr_engine: str
    ocr_available: bool
    ocr_details: Optional[str] = None
    supported_categories: List[str]
    confidence_threshold: float
