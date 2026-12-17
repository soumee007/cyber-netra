from app.config import Settings


def test_postgres_urls_use_installed_psycopg_driver():
    assert Settings(database_url="postgres://user:pass@db.example/app").sqlalchemy_database_url == (
        "postgresql+psycopg://user:pass@db.example/app"
    )
    assert Settings(database_url="postgresql://user:pass@db.example/app").sqlalchemy_database_url == (
        "postgresql+psycopg://user:pass@db.example/app"
    )


def test_sqlite_url_is_unchanged():
    url = "sqlite:///./vajra_drishti.db"

    assert Settings(database_url=url).sqlalchemy_database_url == url
