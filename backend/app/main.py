from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import Settings, get_settings
from backend.app.core.errors import JesterAPIException, jester_exception_handler
from backend.app.api.router import api_router
from backend.app.core.database import verify_database_identity


def validate_production_security(settings: Settings) -> None:
    """Fail closed if ENV=production is misconfigured with wildcards or local endpoints."""
    if not settings.is_production:
        return
    if "*" in settings.CORS_ORIGINS:
        raise RuntimeError("Production security violation: wildcard '*' is forbidden in CORS_ORIGINS.")
    if "*" in settings.ALLOWED_HOSTS:
        raise RuntimeError("Production security violation: wildcard '*' is forbidden in ALLOWED_HOSTS.")
    for label, url in (
        ("SUPABASE_URL", settings.SUPABASE_URL),
        ("DATABASE_URL", settings.DATABASE_URL),
    ):
        lowered = (url or "").lower()
        if "127.0.0.1" in lowered or "localhost" in lowered:
            raise RuntimeError(f"Production security violation: {label} cannot target localhost/127.0.0.1.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_production_security(get_settings())
    # Startup validation: fail-fast if wrong or unmigrated database
    verify_database_identity()
    yield
    # Shutdown logic


def create_app(override_settings: Settings | None = None) -> FastAPI:
    settings = override_settings or get_settings()

    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description="Jester API — Social Astrology Engine backend foundation",
        openapi_url=None if settings.is_production else "/openapi.json",
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        lifespan=lifespan,
    )

    # CORS configuration
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Exception Handlers
    app.add_exception_handler(JesterAPIException, jester_exception_handler)

    # Mount API Routers
    app.include_router(api_router)

    return app


app = create_app()
