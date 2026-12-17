import re


def normalize_petition_text(subject: str, description: str) -> str:
    """Normalize petition text for feature extraction while preserving administrative terms."""
    combined = f"{subject or ''} {description or ''}".strip().lower()
    if not combined:
        return ""

    # Remove control characters and punctuation noise while keeping alphanumeric and spaces
    cleaned = re.sub(r"[^a-z0-9\s]", " ", combined)
    cleaned = re.sub(r"\b\d{10,}\b", " ", cleaned)  # Strip long phone/reference digit strings
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned
