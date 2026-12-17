import io
import uuid

from PIL import Image
from sqlalchemy import select

from app.ai.tfidf_classifier import TfidfPetitionClassifier
from app.core.database import SessionLocal
from app.models import User
from app.ocr.base import BaseOCREngine, OCRResult
from app.ocr.field_extractor import extract_structured_fields
from app.ocr.service import extract_document_ocr
from tests.conftest import auth_headers, login_as


def test_field_extractor_and_classifier_modes(client):
    raw = (
        "Petitioner Name: Sundararajan Pillai\n"
        "Contact Number: +91 94431 55210\n"
        "Address: 18 West Street, Lalgudi\n"
        "District: Tiruchirappalli\n"
        "Taluk: Lalgudi\n"
        "Village: Poovalur\n"
        "Subject: Land Record Correction\n"
        "Details: Requesting patta correction for survey number 142/3A."
    )
    fields = extract_structured_fields(raw)
    assert fields["petitioner_name"] == "Sundararajan Pillai"
    assert fields["contact_number"] == "+91 94431 55210"
    assert fields["district"] == "Tiruchirappalli"
    assert fields["subject"] == "Land Record Correction"

    classifier = TfidfPetitionClassifier()
    land_pred = classifier.classify(
        "Land Record Correction",
        "Requesting patta transfer and FMB sketch survey measurement for survey 142/3A",
    )
    assert land_pred.suggested_category == "Land Records"
    assert land_pred.prediction_source in {"trained_model", "rule_based_fallback"}

    empty_pred = classifier.classify("", "")
    assert empty_pred.prediction_source == "unclassified"

    # API endpoint check
    staff_tok = login_as(client, "staff@janaseva.demo")["access_token"]
    ai_resp = client.post(
        "/api/v1/ai/classify",
        headers=auth_headers(staff_tok),
        json={
            "subject": "Drinking water pipeline leak",
            "description": "Main water supply pipe damaged in ward 5 road",
        },
    )
    assert ai_resp.status_code == 200
    assert ai_resp.json()["suggested_category"] == "Public Services"


class _StubFailingOCR(BaseOCREngine):
    @property
    def engine_name(self) -> str:
        return "paddleocr"

    def is_available(self):
        return True, None

    def extract_text(self, file_path, file_type) -> OCRResult:
        return OCRResult(
            raw_text="",
            confidence=None,
            engine_name="paddleocr",
            success=False,
            error_message="Blurred unreadable scan; manual entry required.",
        )


def test_ocr_failure_preserves_document_and_does_not_fabricate_text(client):
    staff_tok = login_as(client, "staff@janaseva.demo")["access_token"]
    img = Image.new("RGB", (120, 60), color=(240, 240, 240))
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    up = client.post(
        "/api/v1/documents/upload",
        headers=auth_headers(staff_tok),
        files={"file": ("blur.png", buf.getvalue(), "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["id"]

    with SessionLocal() as db:
        staff = db.execute(select(User).where(User.email == "staff@janaseva.demo")).scalar_one()
        result = extract_document_ocr(
            db, document_id=uuid.UUID(doc_id), current_user=staff, engine=_StubFailingOCR()
        )
        assert result["ocr_status"] == "failed"
        assert result["raw_text"] == ""
        assert "manual" in result["warning"].lower()
