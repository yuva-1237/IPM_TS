import re
from typing import Any, Dict, List, Optional

STOPWORDS = {
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "from",
    "have",
    "been",
    "your",
    "kindly",
    "please",
    "sir",
    "madam",
    "petition",
    "application",
    "request",
    "hereby",
    "submit",
    "date",
    "name",
    "address",
    "subject",
}


def _match_labeled_value(text: str, labels: List[str]) -> Optional[str]:
    for label in labels:
        pattern = rf"(?im)^\s*{label}\s*[:\-]\s*(.+)$"
        match = re.search(pattern, text)
        if match:
            val = match.group(1).strip()
            if val:
                return val[:250]
    return None


def extract_structured_fields(raw_text: str) -> Dict[str, Any]:
    """Extract structured petition fields from OCR text without fabricating missing values."""
    cleaned = raw_text.strip()
    if not cleaned:
        return {
            "petitioner_name": None,
            "subject": None,
            "address": None,
            "contact_number": None,
            "description": None,
            "district": None,
            "taluk": None,
            "village": None,
            "keywords": [],
        }

    petitioner_name = _match_labeled_value(
        cleaned, ["petitioner name", "applicant name", "name of petitioner", "from", "name"]
    )
    subject = _match_labeled_value(cleaned, ["subject", "sub", "regarding", "re"])
    address = _match_labeled_value(cleaned, ["address", "residential address", "residence"])
    district = _match_labeled_value(cleaned, ["district", "dist"])
    taluk = _match_labeled_value(cleaned, ["taluk", "taluka", "block"])
    village = _match_labeled_value(cleaned, ["village", "locality", "ward", "town"])

    contact_number = _match_labeled_value(
        cleaned, ["contact", "contact number", "phone", "mobile", "mobile no"]
    )
    if not contact_number:
        phone_match = re.search(r"(?:\+?91[\s\-]?)?[6-9]\d{9}\b", cleaned)
        if phone_match:
            contact_number = phone_match.group(0).strip()

    # Extract description body after Subject or Description label if present
    description: Optional[str] = None
    desc_match = re.search(
        r"(?is)(?:description|details|grievance|matter)\s*[:\-]\s*(.+)", cleaned
    )
    if desc_match:
        description = desc_match.group(1).strip()[:4000]
    else:
        lines = [line.strip() for line in cleaned.splitlines() if line.strip()]
        body_lines = [
            line
            for line in lines
            if not re.match(
                r"(?i)^(petitioner name|applicant name|name|subject|sub|address|district|taluk|village|contact|phone|mobile|date)\s*[:\-]",
                line,
            )
        ]
        if body_lines:
            description = "\n".join(body_lines)[:4000]

    words = re.findall(r"[A-Za-z]{4,}", cleaned.lower())
    freq: Dict[str, int] = {}
    for w in words:
        if w not in STOPWORDS:
            freq[w] = freq.get(w, 0) + 1
    keywords = [word for word, _count in sorted(freq.items(), key=lambda x: (-x[1], x[0]))[:8]]

    return {
        "petitioner_name": petitioner_name,
        "subject": subject,
        "address": address,
        "contact_number": contact_number,
        "description": description,
        "district": district,
        "taluk": taluk,
        "village": village,
        "keywords": keywords,
    }
