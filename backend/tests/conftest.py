import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Configure isolated test environment BEFORE importing app modules
_TEMP_DIR = tempfile.mkdtemp(prefix="janaseva_test_")
_TEST_DB_PATH = Path(_TEMP_DIR) / "test_janaseva.db"
_TEST_STORAGE_PATH = Path(_TEMP_DIR) / "storage"
_TEST_STORAGE_PATH.mkdir(parents=True, exist_ok=True)

os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ["LOCAL_STORAGE_PATH"] = str(_TEST_STORAGE_PATH)
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-pytest-suite-only-2026"
os.environ["APP_ENV"] = "development"

from app.core.config import get_settings  # noqa: E402

get_settings.cache_clear()

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Category, User, UserRole  # noqa: E402
from app.services.workflow_service import ensure_default_transitions  # noqa: E402


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_default_transitions(db)
        pw = hash_password("TestPass@123")
        db.add_all(
            [
                User(
                    name="Admin Tester",
                    email="admin@janaseva.demo",
                    password_hash=pw,
                    role=UserRole.ADMINISTRATOR.value,
                    department="Admin",
                    designation="Administrator",
                    active=True,
                ),
                User(
                    name="Staff Tester",
                    email="staff@janaseva.demo",
                    password_hash=pw,
                    role=UserRole.OFFICE_STAFF.value,
                    department="Intake",
                    designation="Clerk",
                    active=True,
                ),
                User(
                    name="Official A",
                    email="official.a@janaseva.demo",
                    password_hash=pw,
                    role=UserRole.CONCERNED_OFFICIAL.value,
                    department="Revenue",
                    designation="Tahsildar",
                    active=True,
                ),
                User(
                    name="Official B",
                    email="official.b@janaseva.demo",
                    password_hash=pw,
                    role=UserRole.CONCERNED_OFFICIAL.value,
                    department="Revenue",
                    designation="Inspector",
                    active=True,
                ),
                Category(
                    name="Land Records",
                    description="Land records & patta",
                    pending_threshold_days=10,
                    active=True,
                ),
                Category(
                    name="Public Services",
                    description="Civic water and roads",
                    pending_threshold_days=7,
                    active=True,
                ),
                Category(
                    name="Other",
                    description="General",
                    pending_threshold_days=20,
                    active=True,
                ),
            ]
        )
        db.commit()
    yield


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def login_as(client: TestClient, email: str, password: str = "TestPass@123") -> dict:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
