"""Accounts: password hashing and sign-in tokens, standard library only.

Passwords are never stored: only a salted PBKDF2-SHA256 hash
("pbkdf2_sha256$<iterations>$<salt>$<hash>"). A sign-in token is
"<payload>.<signature>": the payload holds the user id and expiry, the
signature is an HMAC-SHA256 with the server secret, so it can't be forged
or edited.

Secret: AUTH_SECRET env var (set it on Render). Without it the secret is
derived from DATABASE_URL, which is also private and stable, so tokens
survive restarts; a fixed development value is used only when neither is set.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time

ITERATIONS = 200_000
TOKEN_DAYS = 60
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")
MIN_PASSWORD = 8


def _secret() -> bytes:
    s = os.getenv("AUTH_SECRET")
    if s:
        return s.encode()
    db = os.getenv("DATABASE_URL")
    if db:
        return hashlib.sha256(b"hth-auth:" + db.encode()).digest()
    return b"hth-development-only-secret"


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


# ─── Passwords ────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${_b64(salt)}${_b64(h)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iters, salt, h = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        test = hashlib.pbkdf2_hmac("sha256", password.encode(), _unb64(salt), int(iters))
        return hmac.compare_digest(test, _unb64(h))
    except (ValueError, TypeError):
        return False


# ─── Tokens ───────────────────────────────────────────────────────────
def make_token(user_id: int, days: int = TOKEN_DAYS) -> str:
    payload = _b64(json.dumps({"uid": user_id, "exp": int(time.time()) + days * 86400}).encode())
    sig = _b64(hmac.new(_secret(), payload.encode(), hashlib.sha256).digest())
    return f"{payload}.{sig}"


def read_token(token: str) -> int | None:
    """The user id in a valid, unexpired token; None otherwise."""
    try:
        payload, sig = token.split(".")
        good = _b64(hmac.new(_secret(), payload.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(_unb64(payload))
        if int(data["exp"]) < time.time():
            return None
        return int(data["uid"])
    except (ValueError, KeyError, TypeError):
        return None


# ─── Input checks (plain-language messages shown in the app) ──────────
def clean_email(email: str) -> str:
    return (email or "").strip().lower()


def problem_with_signup(name: str, email: str, password: str) -> str | None:
    if not (name or "").strip():
        return "Please enter your name"
    if len(name.strip()) > 60:
        return "Please use a shorter name"
    if not EMAIL_RE.match(clean_email(email)):
        return "Please enter a valid email address"
    if len(password or "") < MIN_PASSWORD:
        return f"Password needs at least {MIN_PASSWORD} characters"
    if len(password) > 200:
        return "Password is too long"
    return None
