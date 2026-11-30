import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.config import Settings
from backend.app.main import create_app, validate_production_security


def test_validate_production_security_rejects_wildcards_and_localhost():
    bad_cors = Settings(
        ENV="production",
        CORS_ORIGINS=["*"],
        ALLOWED_HOSTS=["jester.ge"],
        SUPABASE_URL="https://example.supabase.co",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        validate_production_security(bad_cors)

    bad_hosts = Settings(
        ENV="production",
        CORS_ORIGINS=["https://jester.ge"],
        ALLOWED_HOSTS=["*"],
        SUPABASE_URL="https://example.supabase.co",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    with pytest.raises(RuntimeError, match="ALLOWED_HOSTS"):
        validate_production_security(bad_hosts)

    bad_url = Settings(
        ENV="production",
        CORS_ORIGINS=["https://jester.ge"],
        ALLOWED_HOSTS=["jester.ge"],
        SUPABASE_URL="http://127.0.0.1:54321",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    with pytest.raises(RuntimeError, match="SUPABASE_URL"):
        validate_production_security(bad_url)

    valid_prod = Settings(
        ENV="production",
        CORS_ORIGINS=["https://jester.ge"],
        ALLOWED_HOSTS=["jester.ge"],
        SUPABASE_URL="https://example.supabase.co",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    validate_production_security(valid_prod)


@pytest.mark.asyncio
async def test_production_app_disables_openapi_and_swagger_docs():
    prod_settings = Settings(
        ENV="production",
        CORS_ORIGINS=["https://jester.ge"],
        ALLOWED_HOSTS=["jester.ge"],
        SUPABASE_URL="https://example.supabase.co",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    prod_app = create_app(override_settings=prod_settings)
    async with AsyncClient(transport=ASGITransport(app=prod_app), base_url="http://test") as ac:
        for path in ("/openapi.json", "/docs", "/redoc"):
            res = await ac.get(path)
            assert res.status_code == 404, f"Expected 404 for {path} in production, got {res.status_code}"


@pytest.mark.asyncio
async def test_production_app_blocks_inspector_data_endpoint(monkeypatch):
    from backend.app.interpretation import router as interp_router

    prod_settings = Settings(
        ENV="production",
        CORS_ORIGINS=["https://jester.ge"],
        ALLOWED_HOSTS=["jester.ge"],
        SUPABASE_URL="https://example.supabase.co",
        DATABASE_URL="postgresql://user:pass@db.example.com:5432/postgres",
    )
    monkeypatch.setattr(interp_router, "get_settings", lambda: prod_settings)
    prod_app = create_app(override_settings=prod_settings)
    async with AsyncClient(transport=ASGITransport(app=prod_app), base_url="http://test") as ac:
        res = await ac.get("/v1/interpretations/inspector-data")
        assert res.status_code == 403
