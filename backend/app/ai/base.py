from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List


@dataclass
class CategoryScoreItem:
    category: str
    confidence: float


@dataclass
class ClassificationResult:
    suggested_category: str
    confidence: float
    prediction_source: str  # trained_model | uncertain | rule_based_fallback | unclassified
    top_candidates: List[CategoryScoreItem]
    normalized_text_preview: str


class BasePetitionClassifier(ABC):
    """Modular text classification interface allowing future multilingual transformer swap-in."""

    @property
    @abstractmethod
    def classifier_type(self) -> str:
        """Identifier of the active classification implementation."""

    @property
    @abstractmethod
    def supported_categories(self) -> List[str]:
        """List of supported petition category names."""

    @abstractmethod
    def classify(self, subject: str, description: str) -> ClassificationResult:
        """Predict an administrative petition category with transparent confidence metadata."""
