from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "JANASEVA AI"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    database_url: str = Field(
        default="postgresql+psycopg://janaseva_user:janaseva_dev_password@localhost:5432/janaseva_db"
    )

    jwt_secret_key: str = Field(
        default="dev-only-insecure-secret-key-change-before-production-deployment-2026"
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    storage_backend: str = "local"
    local_storage_path: str = str(ROOT_DIR / "storage")
    max_upload_size_mb: int = 10
    allowed_upload_extensions: str = "pdf,jpg,jpeg,png"

    ocr_engine: str = "paddleocr"
    ocr_lang: str = "en"
    ocr_enable_gpu: bool = False
    ocr_timeout_seconds: int = 30

    ai_confidence_threshold: float = 0.45
    demo_reference_date: Optional[str] = None

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_extensions_set(self) -> set[str]:
        return {
            ext.strip().lower().lstrip(".")
            for ext in self.allowed_upload_extensions.split(",")
            if ext.strip()
        }

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
