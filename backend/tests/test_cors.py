"""CORS: an explicit list of browser origins instead of "*"."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from app.cors import ALLOWED_HEADERS, ALLOWED_METHODS, LOCAL_ORIGINS, allowed_origins


def test_local_development_always_allowed():
    origins = allowed_origins("")
    for o in ("http://localhost:4200", "http://127.0.0.1:4200", "http://localhost:5173"):
        assert o in origins


def test_hosted_origins_from_the_environment_are_cleaned():
    origins = allowed_origins(" https://hth-insights.web.app/ ,https://HTH-Insights.firebaseapp.com,,")
    assert origins[-2:] == ["https://hth-insights.web.app", "https://hth-insights.firebaseapp.com"]


def test_wildcards_paths_and_junk_are_ignored():
    origins = allowed_origins("*,https://*.web.app,https://x.web.app/admin,ftp://x.com,not a url,https://")
    assert origins == LOCAL_ORIGINS


def test_reads_cors_origins_env(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", "https://hth-insights.web.app")
    assert "https://hth-insights.web.app" in allowed_origins()


def _client(origins):
    app = FastAPI()
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=ALLOWED_METHODS,
                       allow_headers=ALLOWED_HEADERS)

    @app.get("/ping")
    def ping():
        return {"ok": True}

    return TestClient(app)


def test_listed_origin_gets_cors_headers_and_others_do_not():
    c = _client(allowed_origins("https://hth-insights.web.app"))
    ok = c.get("/ping", headers={"Origin": "https://hth-insights.web.app"})
    assert ok.headers.get("access-control-allow-origin") == "https://hth-insights.web.app"
    other = c.get("/ping", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in other.headers


def test_preflight_allows_the_headers_clients_send():
    c = _client(allowed_origins(""))
    r = c.options("/ping", headers={"Origin": "http://localhost:4200", "Access-Control-Request-Method": "PUT",
                                    "Access-Control-Request-Headers": "authorization,content-type,x-hth-guest"})
    assert r.status_code == 200


def test_requests_without_an_origin_are_unaffected():
    # The Android app and server-to-server calls send no Origin header.
    assert _client(allowed_origins("")).get("/ping").status_code == 200
