import hashlib
import io
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.core.config import get_settings
from app.core.exceptions import ValidationAppError

ALLOWED_MIME_BY_EXT = {
    "pdf": {"application/pdf"},
    "jpg": {"image/jpeg", "image/jpg"},
    "jpeg": {"image/jpeg", "image/jpg"},
    "png": {"image/png"},
}


@dataclass
class ValidatedUpload:
    original_filename: str
    extension: str
    mime_type: str
    file_size: int
    checksum: str
    content: bytes


def _detect_signature(content: bytes) -> str | None:
    if content.startswith(b"%PDF-"):
        return "pdf"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if content.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    return None


def validate_uploaded_file(
    *,
    filename: str | None,
    content_type: str | None,
    content: bytes,
) -> ValidatedUpload:
    settings = get_settings()
    if not filename:
        raise ValidationAppError("Uploaded file must include a valid filename.")

    safe_name = Path(filename).name
    ext = Path(safe_name).suffix.lower().lstrip(".")
    if ext not in settings.allowed_extensions_set:
        raise ValidationAppError(
            f"Unsupported file format '.{ext}'. Allowed formats: PDF, JPG, JPEG, PNG."
        )

    size = len(content)
    if size == 0:
        raise ValidationAppError("Uploaded file is empty.")
    if size > settings.max_upload_bytes:
        raise ValidationAppError(
            f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB."
        )

    detected_sig = _detect_signature(content)
    if ext == "pdf" and detected_sig != "pdf":
        raise ValidationAppError("File signature does not match a valid PDF document.")
    if ext == "png" and detected_sig != "png":
        raise ValidationAppError("File signature does not match a valid PNG image.")
    if ext in {"jpg", "jpeg"} and detected_sig != "jpeg":
        raise ValidationAppError("File signature does not match a valid JPEG image.")

    normalized_mime = (content_type or "").lower().split(";")[0].strip()
    if normalized_mime and normalized_mime not in ALLOWED_MIME_BY_EXT.get(ext, set()):
        # Allow generic octet-stream only if magic bytes passed, otherwise reject mismatched MIME
        if normalized_mime != "application/octet-stream":
            raise ValidationAppError(
                f"MIME type '{normalized_mime}' does not match '.{ext}' extension."
            )

    if ext in {"jpg", "jpeg", "png"}:
        try:
            with Image.open(io.BytesIO(content)) as img:
                img.verify()
        except (UnidentifiedImageError, OSError) as exc:
            raise ValidationAppError("Uploaded image file is corrupted or unreadable.") from exc

    checksum = hashlib.sha256(content).hexdigest()
    canonical_mime = (
        "application/pdf"
        if ext == "pdf"
        else "image/png"
        if ext == "png"
        else "image/jpeg"
    )

    return ValidatedUpload(
        original_filename=safe_name[:255],
        extension=ext,
        mime_type=canonical_mime,
        file_size=size,
        checksum=checksum,
        content=content,
    )
