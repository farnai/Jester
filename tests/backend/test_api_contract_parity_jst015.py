import re
from pathlib import Path

from backend.app.main import create_app
from backend.app.config import Settings


def _normalize_route_pattern(path: str) -> str:
    # Strip query strings and conditional template query suffixes (e.g. ${params}, ${refresh ? ...})
    path = path.split("?")[0]
    path = re.sub(r"\$\{params\}|\$\{refresh.*", "", path)
    path = re.sub(r"\$\{[^}]+\}", "{param}", path)
    path = re.sub(r"\{[^}]+\}", "{param}", path)
    return path.rstrip("/") or "/"


def test_frontend_api_endpoints_match_backend_routes():
    endpoints_ts = Path("frontend/src/core/api/endpoints.ts").read_text(encoding="utf-8")
    frontend_calls = re.findall(r"apiRequest<[^>]*>\(\s*[`\"'](/v1/[^`\"']+)[`\"']", endpoints_ts)

    assert len(frontend_calls) >= 25, f"Expected >= 25 frontend endpoints, found {len(frontend_calls)}"

    dev_app = create_app(override_settings=Settings(ENV="development"))
    openapi_paths = dev_app.openapi()["paths"].keys()
    backend_paths = {
        _normalize_route_pattern(p)
        for p in openapi_paths
        if p.startswith("/v1/")
    }

    missing = []
    for raw_call in frontend_calls:
        normalized = _normalize_route_pattern(raw_call)
        if normalized not in backend_paths:
            missing.append((raw_call, normalized))

    assert not missing, f"Frontend endpoints missing in FastAPI OpenAPI paths: {missing}"


def test_frontend_client_consumes_backend_error_envelope():
    client_ts = Path("frontend/src/core/api/client.ts").read_text(encoding="utf-8")
    assert "errorData?.error?.code" in client_ts
    assert "errorData?.error?.message" in client_ts
