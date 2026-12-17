import logging
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from app.ai.base import BasePetitionClassifier, CategoryScoreItem, ClassificationResult
from app.ai.normalizer import normalize_petition_text
from app.core.config import get_settings

logger = logging.getLogger(__name__)

DEFAULT_CATEGORIES: List[str] = [
    "Land Records",
    "Revenue Administration",
    "Public Services",
    "Welfare Schemes",
    "Certificates",
    "Property and Ownership",
    "General Grievance",
    "Other",
]

RULE_KEYWORDS: Dict[str, List[str]] = {
    "Land Records": [
        "patta",
        "survey",
        "fmb",
        "chitta",
        "adangal",
        "subdivision",
        "demarcation",
        "land record",
        "boundary",
    ],
    "Revenue Administration": [
        "revenue",
        "kist",
        "drought",
        "crop loss",
        "poramboke",
        "encroachment",
        "sand mining",
        "solvency",
        "land tax",
    ],
    "Public Services": [
        "water",
        "pipeline",
        "streetlight",
        "street light",
        "drainage",
        "sewage",
        "road",
        "pothole",
        "garbage",
        "electricity",
        "sanitation",
    ],
    "Welfare Schemes": [
        "pension",
        "ration card",
        "scholarship",
        "subsidy",
        "housing scheme",
        "allowance",
        "welfare",
        "beneficiary",
    ],
    "Certificates": [
        "certificate",
        "community",
        "income",
        "legal heir",
        "birth",
        "death",
        "nativity",
        "domicile",
        "first graduate",
    ],
    "Property and Ownership": [
        "property tax",
        "building plan",
        "house site",
        "ownership",
        "encumbrance",
        "layout",
        "mutation",
        "noc",
        "title",
    ],
    "General Grievance": [
        "delay",
        "unattended",
        "follow up",
        "public hearing",
        "bus shelter",
        "school",
        "grievance",
    ],
}


class TfidfPetitionClassifier(BasePetitionClassifier):
    """TF-IDF + LogisticRegression classifier with explicit fallback and uncertainty states."""

    def __init__(self, dataset_path: Optional[Path] = None) -> None:
        self._dataset_path = dataset_path or (
            Path(__file__).resolve().parent / "data" / "training_petitions.csv"
        )
        self._pipeline: Optional[Pipeline] = None
        self._categories: List[str] = list(DEFAULT_CATEGORIES)
        self._load_and_train()

    @property
    def classifier_type(self) -> str:
        return "tfidf_logistic_regression"

    @property
    def supported_categories(self) -> List[str]:
        return list(self._categories)

    def _load_and_train(self) -> None:
        if not self._dataset_path.is_file():
            logger.warning("Training dataset not found at %s; using rule-based fallback.", self._dataset_path)
            return

        try:
            df = pd.read_csv(self._dataset_path)
            df = df.dropna(subset=["text", "category"])
            texts = [normalize_petition_text("", str(t)) for t in df["text"].tolist()]
            labels = [str(c).strip() for c in df["category"].tolist()]

            if len(texts) < 10 or len(set(labels)) < 2:
                logger.warning("Insufficient labeled training records; fallback mode enabled.")
                return

            pipeline = Pipeline(
                [
                    (
                        "tfidf",
                        TfidfVectorizer(
                            ngram_range=(1, 2),
                            min_df=1,
                            max_features=4000,
                            sublinear_tf=True,
                            stop_words="english",
                        ),
                    ),
                    (
                        "clf",
                        LogisticRegression(
                            max_iter=1000,
                            alpha=0.4,
                            random_state=42,
                        ),
                    ),
                ]
            )
            pipeline.fit(texts, labels)
            self._pipeline = pipeline
            self._categories = sorted(list(set(labels) | set(DEFAULT_CATEGORIES)))
        except Exception as exc:
            logger.exception("Failed to train TF-IDF classifier: %s", exc)
            self._pipeline = None

    def _rule_based_suggest(self, normalized_text: str) -> Optional[tuple[str, float, List[CategoryScoreItem]]]:
        scores: Dict[str, int] = {}
        for category, keywords in RULE_KEYWORDS.items():
            hits = sum(1 for kw in keywords if kw in normalized_text)
            if hits > 0:
                scores[category] = hits

        if not scores:
            return None

        total_hits = sum(scores.values())
        ranked = sorted(scores.items(), key=lambda x: (-x[1], x[0]))
        top_cat, top_hits = ranked[0]
        # Honest heuristic confidence capped at 0.72 so it's never overstated as ML probability
        confidence = round(min(0.72, 0.35 + 0.12 * top_hits), 4)
        candidates = [
            CategoryScoreItem(category=cat, confidence=round(cnt / total_hits, 4))
            for cat, cnt in ranked[:3]
        ]
        return top_cat, confidence, candidates

    def classify(self, subject: str, description: str) -> ClassificationResult:
        settings = get_settings()
        normalized = normalize_petition_text(subject, description)
        preview = normalized[:160]

        if len(normalized) < 4:
            return ClassificationResult(
                suggested_category="Other",
                confidence=0.0,
                prediction_source="unclassified",
                top_candidates=[],
                normalized_text_preview=preview,
            )

        if self._pipeline is not None:
            probs = self._pipeline.predict_proba([normalized])[0]
            classes = list(self._pipeline.classes_)
            paired = sorted(
                zip(classes, [float(p) for p in probs]),
                key=lambda item: item[1],
                reverse=True,
            )
            top_category, top_prob = paired[0]
            top_prob_rounded = round(float(np.clip(top_prob, 0.0, 1.0)), 4)
            top_candidates = [
                CategoryScoreItem(category=cat, confidence=round(prob, 4))
                for cat, prob in paired[:3]
            ]

            if top_prob_rounded >= settings.ai_confidence_threshold:
                return ClassificationResult(
                    suggested_category=top_category,
                    confidence=top_prob_rounded,
                    prediction_source="trained_model",
                    top_candidates=top_candidates,
                    normalized_text_preview=preview,
                )

            rule_match = self._rule_based_suggest(normalized)
            if rule_match is not None:
                r_cat, r_conf, r_cands = rule_match
                return ClassificationResult(
                    suggested_category=r_cat,
                    confidence=r_conf,
                    prediction_source="rule_based_fallback",
                    top_candidates=r_cands,
                    normalized_text_preview=preview,
                )

            return ClassificationResult(
                suggested_category=top_category,
                confidence=top_prob_rounded,
                prediction_source="uncertain",
                top_candidates=top_candidates,
                normalized_text_preview=preview,
            )

        rule_match = self._rule_based_suggest(normalized)
        if rule_match is not None:
            r_cat, r_conf, r_cands = rule_match
            return ClassificationResult(
                suggested_category=r_cat,
                confidence=r_conf,
                prediction_source="rule_based_fallback",
                top_candidates=r_cands,
                normalized_text_preview=preview,
            )

        return ClassificationResult(
            suggested_category="Other",
            confidence=0.0,
            prediction_source="unclassified",
            top_candidates=[],
            normalized_text_preview=preview,
        )


_classifier_instance: Optional[BasePetitionClassifier] = None


def get_petition_classifier() -> BasePetitionClassifier:
    global _classifier_instance
    if _classifier_instance is None:
        _classifier_instance = TfidfPetitionClassifier()
    return _classifier_instance
