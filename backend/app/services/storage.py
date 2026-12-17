from abc import ABC, abstractmethod
from pathlib import Path
import uuid

from app.core.config import get_settings
from app.core.exceptions import AppError, NotFoundError


class StorageBackend(ABC):
    """Abstract storage interface enabling local or private object storage (e.g., S3)."""

    @abstractmethod
    def save_bytes(self, content: bytes, extension: str) -> str:
        """Persist bytes privately and return an opaque storage_key."""

    @abstractmethod
    def read_bytes(self, storage_key: str) -> bytes:
        """Retrieve file bytes for an authorized backend request."""

    @abstractmethod
    def resolve_local_path(self, storage_key: str) -> Path:
        """Return a safe local path for processing when backed by local filesystem."""

    @abstractmethod
    def delete(self, storage_key: str) -> None:
        """Delete stored object by key."""


class LocalControlledStorage(StorageBackend):
    """Private local filesystem storage that isolates keys from public web roots."""

    def __init__(self, base_dir: str) -> None:
        self.base_path = Path(base_dir).resolve()
        self.base_path.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, storage_key: str) -> Path:
        # Prevent path traversal by normalizing and checking containment
        candidate = (self.base_path / storage_key).resolve()
        if self.base_path not in candidate.parents and candidate != self.base_path:
            raise AppError("Invalid storage key path.", status_code=400, code="INVALID_STORAGE_KEY")
        return candidate

    def save_bytes(self, content: bytes, extension: str) -> str:
        clean_ext = extension.lower().lstrip(".")
        shard = uuid.uuid4().hex[:2]
        storage_key = f"petitions/{shard}/{uuid.uuid4().hex}.{clean_ext}"
        target = self._safe_path(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        return storage_key

    def read_bytes(self, storage_key: str) -> bytes:
        target = self._safe_path(storage_key)
        if not target.is_file():
            raise NotFoundError("Stored document content could not be located.")
        return target.read_bytes()

    def resolve_local_path(self, storage_key: str) -> Path:
        target = self._safe_path(storage_key)
        if not target.is_file():
            raise NotFoundError("Stored document content could not be located.")
        return target

    def delete(self, storage_key: str) -> None:
        target = self._safe_path(storage_key)
        if target.is_file():
            target.unlink()


def get_storage_backend() -> StorageBackend:
    settings = get_settings()
    if settings.storage_backend == "local":
        return LocalControlledStorage(settings.local_storage_path)
    raise AppError(
        f"Storage backend '{settings.storage_backend}' is not configured.",
        status_code=500,
        code="STORAGE_CONFIG_ERROR",
    )
