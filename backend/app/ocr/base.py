from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


@dataclass
class OCRResult:
    raw_text: str
    confidence: Optional[float]
    engine_name: str
    success: bool
    error_message: Optional[str] = None
    page_count: int = 1
    lines: list[str] = field(default_factory=list)


class BaseOCREngine(ABC):
    """Pluggable OCR engine interface so PaddleOCR or future engines can be swapped cleanly."""

    @property
    @abstractmethod
    def engine_name(self) -> str:
        """Identifier of the OCR backend."""

    @abstractmethod
    def is_available(self) -> tuple[bool, Optional[str]]:
        """Check whether the OCR engine runtime is ready."""

    @abstractmethod
    def extract_text(self, file_path: Path, file_type: str) -> OCRResult:
        """Extract readable text and confidence from a validated image or PDF file."""
