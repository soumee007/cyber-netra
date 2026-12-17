import os
import tempfile
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

TEST_DB_FILE = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
TEST_DB_FILE.close()
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_FILE.name}"
os.environ["EVIDENCE_STORAGE_DIR"] = tempfile.mkdtemp(prefix="vajra_test_vault_")
os.environ["APP_ENV"] = "test"
os.environ["OPENAI_API_KEY"] = ""
os.environ["NVD_API_KEY"] = ""

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()
    if Path(TEST_DB_FILE.name).exists():
        Path(TEST_DB_FILE.name).unlink()


@pytest.fixture()
def client():
    from app.security import rate_limiter
    rate_limiter._buckets.clear()
    with TestClient(app) as test_client:
        yield test_client
