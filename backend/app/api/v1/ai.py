from fastapi import APIRouter, Depends

from app.ai.tfidf_classifier import get_petition_classifier
from app.core.config import get_settings
from app.core.deps import get_current_user
from app.models.user import User
from app.ocr.service import get_ocr_engine
from app.schemas.ai import AIHealthResponse, CategoryScore, ClassifyRequest, ClassifyResponse

router = APIRouter(prefix="/ai", tags=["AI Assistance"])


@router.post("/classify", response_model=ClassifyResponse)
def classify_petition(
    payload: ClassifyRequest,
    current_user: User = Depends(get_current_user),
):
    classifier = get_petition_classifier()
    result = classifier.classify(payload.subject, payload.description)
    return ClassifyResponse(
        suggested_category=result.suggested_category,
        confidence=result.confidence,
        prediction_source=result.prediction_source,
        top_candidates=[
            CategoryScore(category=item.category, confidence=item.confidence)
            for item in result.top_candidates
        ],
        normalized_text_preview=result.normalized_text_preview,
    )


@router.get("/health", response_model=AIHealthResponse)
def ai_health(current_user: User = Depends(get_current_user)):
    settings = get_settings()
    classifier = get_petition_classifier()
    ocr_engine = get_ocr_engine()
    ocr_available, ocr_details = ocr_engine.is_available()
    return AIHealthResponse(
        classifier_status="ready",
        classifier_type=classifier.classifier_type,
        ocr_engine=ocr_engine.engine_name,
        ocr_available=ocr_available,
        ocr_details=ocr_details,
        supported_categories=classifier.supported_categories,
        confidence_threshold=settings.ai_confidence_threshold,
    )
