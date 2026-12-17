"""Which websites may call the API from a browser (CORS).

Only browsers enforce CORS, so this affects the website and the dashboard:
  * Android app: native HTTP client, CORS never applies.
  * Chrome extension: the backend is in its host_permissions, so its
    fetches are exempt.
  * UptimeRobot, /docs: not cross-origin.

Local development origins are always allowed. Hosted ones (the Firebase
dashboard, a hosted website) come from the CORS_ORIGINS environment variable,
comma-separated, e.g. "https://hth-insights.web.app,https://hth-insights.firebaseapp.com".
"""
from __future__ import annotations

import os
from urllib.parse import urlparse

LOCAL_ORIGINS = [
    f"http://{host}:{port}" for port in (4200, 4201, 5173) for host in ("localhost", "127.0.0.1")
]
# Only what the clients actually send.
ALLOWED_METHODS = ["GET", "POST", "PUT", "DELETE"]
ALLOWED_HEADERS = ["Authorization", "Content-Type", "X-HTH-Guest"]


def _origin(value: str) -> str | None:
    """"https://example.web.app/" -> "https://example.web.app"; anything that
    isn't a plain http(s) origin (a path, a wildcard, a typo) is dropped."""
    u = urlparse(value.strip())
    if u.scheme not in ("http", "https") or not u.hostname or "*" in value:
        return None
    if u.path not in ("", "/") or u.query or u.fragment or u.username:
        return None
    return f"{u.scheme}://{u.netloc.lower()}"


def allowed_origins(env: str | None = None) -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "") if env is None else env
    extra = [o for o in (_origin(v) for v in raw.split(",") if v.strip()) if o]
    return list(dict.fromkeys([*LOCAL_ORIGINS, *extra]))
