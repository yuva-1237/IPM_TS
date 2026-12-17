import logging
import os
import tempfile
from pathlib import Path
from typing import List, Optional

import pymupdf
import numpy as np
from PIL import Image

from app.core.config import get_settings
from app.ocr.base import BaseOCREngine, OCRResult

logger = logging.getLogger(__name__)


class PaddleOCREngine(BaseOCREngine):
    """Modular PaddleOCR implementation supporting PDF rasterization and image OCR."""

    def __init__(self) -> None:
        self._ocr_instance = None
        self._init_error: Optional[str] = None

    @property
    def engine_name(self) -> str:
        return "paddleocr"

    def _get_ocr(self):
        if self._ocr_instance is not None:
            return self._ocr_instance
        if self._init_error is not None:
            return None

        settings = get_settings()
        try:
            # Suppress verbose PaddlePaddle/PaddleOCR startup logs
            os.environ.setdefault("FLAGS_allocator_strategy", "auto_growth")
            from paddleocr import PaddleOCR

            self._ocr_instance = PaddleOCR(
                use_angle_cls=True,
                lang=settings.ocr_lang,
                use_gpu=settings.ocr_enable_gpu,
                show_log=False,
            )
            return self._ocr_instance
        except Exception as exc:
            self._init_error = f"PaddleOCR initialization unavailable: {exc}"
            logger.warning(self._init_error)
            return None

    def is_available(self) -> tuple[bool, Optional[str]]:
        try:
            import paddleocr  # noqa: F401
            return True, None
        except Exception as exc:
            return False, str(exc)

    def _extract_images_from_file(self, file_path: Path, file_type: str) -> List[np.ndarray]:
        images: List[np.ndarray] = []
        if file_type == "pdf":
            with pymupdf.open(str(file_path)) as doc:
                max_pages = min(len(doc), 10)
                for page_idx in range(max_pages):
                    page = doc.load_page(page_idx)
                    pix = page.get_pixmap(dpi=200)
                    mode = "RGBA" if pix.alpha else "RGB"
                    pil_img = Image.frombytes(mode, [pix.width, pix.height], pix.samples).convert("RGB")
                    images.append(np.array(pil_img))
        else:
            with Image.open(file_path) as pil_img:
                rgb_img = pil_img.convert("RGB")
                images.append(np.array(rgb_img))
        return images

    def _extract_pdf_text_layer(self, file_path: Path) -> str:
        """Read embedded digital text layer from PDFs when present."""
        texts: List[str] = []
        with pymupdf.open(str(file_path)) as doc:
            for page_idx in range(min(len(doc), 10)):
                page_text = doc.load_page(page_idx).get_text("text")
                if page_text and page_text.strip():
                    texts.append(page_text.strip())
        return "\n".join(texts).strip()

    def extract_text(self, file_path: Path, file_type: str) -> OCRResult:
        if not file_path.is_file():
            return OCRResult(
                raw_text="",
                confidence=None,
                engine_name=self.engine_name,
                success=False,
                error_message="Document file could not be found in private storage.",
            )

        ocr = self._get_ocr()
        if ocr is None:
            # Honest fallback for digital PDFs with embedded text layer only
            if file_type == "pdf":
                embedded_text = self._extract_pdf_text_layer(file_path)
                if embedded_text:
                    return OCRResult(
                        raw_text=embedded_text,
                        confidence=None,
                        engine_name="pymupdf_text_layer",
                        success=True,
                        error_message=(
                            "PaddleOCR models unavailable offline; extracted embedded PDF text layer."
                        ),
                    )
            return OCRResult(
                raw_text="",
                confidence=None,
                engine_name=self.engine_name,
                success=False,
                error_message=self._init_error
                or "PaddleOCR engine is unavailable. Please enter petition details manually.",
            )

        try:
            pages = self._extract_images_from_file(file_path, file_type)
        except Exception as exc:
            return OCRResult(
                raw_text="",
                confidence=None,
                engine_name=self.engine_name,
                success=False,
                error_message=f"Could not decode document pages for OCR: {exc}",
            )

        all_lines: List[str] = []
        confidences: List[float] = []

        for page_arr in pages:
            try:
                with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                    tmp_path = Path(tmp.name)
                try:
                    Image.fromarray(page_arr).save(tmp_path, format="PNG")
                    result = ocr.ocr(str(tmp_path), cls=True)
                finally:
                    tmp_path.unlink(missing_ok=True)

                if not result:
                    continue
                for block in result:
                    if not block:
                        continue
                    for line_info in block:
                        if (
                            isinstance(line_info, (list, tuple))
                            and len(line_info) >= 2
                            and isinstance(line_info[1], (list, tuple))
                            and len(line_info[1]) >= 2
                        ):
                            text = str(line_info[1][0]).strip()
                            score = float(line_info[1][1])
                            if text:
                                all_lines.append(text)
                                confidences.append(score)
            except Exception as exc:
                logger.warning("PaddleOCR page extraction error: %s", exc)

        raw_text = "\n".join(all_lines).strip()
        if not raw_text and file_type == "pdf":
            embedded_text = self._extract_pdf_text_layer(file_path)
            if embedded_text:
                return OCRResult(
                    raw_text=embedded_text,
                    confidence=None,
                    engine_name="pymupdf_text_layer",
                    success=True,
                    page_count=len(pages),
                    lines=embedded_text.splitlines(),
                )

        if not raw_text:
            return OCRResult(
                raw_text="",
                confidence=0.0 if confidences else None,
                engine_name=self.engine_name,
                success=False,
                page_count=len(pages),
                error_message="No readable text could be detected in the document. Please enter fields manually.",
            )

        avg_conf = round(sum(confidences) / len(confidences), 4) if confidences else None
        return OCRResult(
            raw_text=raw_text,
            confidence=avg_conf,
            engine_name=self.engine_name,
            success=True,
            page_count=len(pages),
            lines=all_lines,
        )
