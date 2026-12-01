"""Accounts and saved checks, on a throwaway in-memory database (never Neon)."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, get_db
from app.routes.auth import router
from app.services import auth_service as auth


@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    def db():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_db] = db
    return TestClient(app)


def _signup(c, email="asha@example.com", password="goodpass1", name="Asha"):
    return c.post("/auth/signup", json={"name": name, "email": email, "password": password})


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


RESULT = {
    "product": {"title": "Roadster T-shirt", "platform": "myntra", "url": "https://www.myntra.com/1753418"},
    "verdict": {"label": "Good buy", "color": "green"},
    "reviews_analysed": 141,
}


# ─── passwords and tokens ─────────────────────────────────────────────
def test_password_is_hashed_and_verified():
    h = auth.hash_password("secret123")
    assert "secret123" not in h and h.startswith("pbkdf2_sha256$")
    assert auth.verify_password("secret123", h)
    assert not auth.verify_password("secret124", h)
    assert auth.hash_password("secret123") != h  # new salt each time


def test_token_round_trip_and_tampering():
    t = auth.make_token(42)
    assert auth.read_token(t) == 42
    payload, sig = t.split(".")
    assert auth.read_token(payload + "." + sig[:-2] + "xx") is None
    assert auth.read_token(auth.make_token(42, days=-1)) is None  # expired
    assert auth.read_token("rubbish") is None


# ─── sign up / log in ─────────────────────────────────────────────────
def test_signup_then_login_and_me(client):
    r = _signup(client, email="  Asha@Example.com ")
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == "asha@example.com" and body["user"]["name"] == "Asha"
    r = client.post("/auth/login", json={"email": "ASHA@example.com", "password": "goodpass1"})
    assert r.status_code == 200
    me = client.get("/auth/me", headers=_auth(r.json()["token"]))
    assert me.json()["email"] == "asha@example.com"


def test_signup_rejects_bad_input_and_duplicates(client):
    assert _signup(client, email="not-an-email").json()["detail"] == "Please enter a valid email address"
    assert "at least 8" in _signup(client, password="short").json()["detail"]
    assert _signup(client, name=" ").json()["detail"] == "Please enter your name"
    assert _signup(client).status_code == 200
    dup = _signup(client, email="ASHA@example.com")
    assert dup.status_code == 409


def test_login_wrong_password_and_unknown_email_look_the_same(client):
    _signup(client)
    a = client.post("/auth/login", json={"email": "asha@example.com", "password": "wrongpass"})
    b = client.post("/auth/login", json={"email": "nobody@example.com", "password": "wrongpass"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_account_routes_need_a_valid_token(client):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/me/checks", headers=_auth("bad.token")).status_code == 401


# ─── saved checks ─────────────────────────────────────────────────────
def test_save_list_update_delete_checks(client):
    token = _signup(client).json()["token"]
    h = _auth(token)
    r = client.put("/me/checks", headers=h, json={"key": "myntra_1753418", "result": RESULT})
    assert r.status_code == 200 and r.json()["verdict_label"] == "Good buy"
    # Same product again updates the row instead of adding a second one.
    changed = {**RESULT, "verdict": {"label": "Think twice", "color": "amber"}}
    client.put("/me/checks", headers=h, json={"key": "myntra_1753418", "result": changed})
    rows = client.get("/me/checks", headers=h).json()
    assert len(rows) == 1 and rows[0]["verdict_label"] == "Think twice"
    assert rows[0]["result"]["reviews_analysed"] == 141
    assert client.delete("/me/checks/myntra_1753418", headers=h).status_code == 200
    assert client.get("/me/checks", headers=h).json() == []


def test_users_only_see_their_own_checks(client):
    a = _auth(_signup(client, email="a@example.com").json()["token"])
    b = _auth(_signup(client, email="b@example.com").json()["token"])
    client.put("/me/checks", headers=a, json={"key": "k1", "result": RESULT})
    assert client.get("/me/checks", headers=b).json() == []
    client.delete("/me/checks/k1", headers=b)  # b can't delete a's check
    assert len(client.get("/me/checks", headers=a).json()) == 1


def test_delete_account_removes_everything(client):
    h = _auth(_signup(client).json()["token"])
    client.put("/me/checks", headers=h, json={"key": "k1", "result": RESULT})
    assert client.delete("/auth/me", headers=h).json() == {"deleted": True}
    assert client.get("/auth/me", headers=h).status_code == 401
    assert client.post("/auth/login", json={"email": "asha@example.com", "password": "goodpass1"}).status_code == 401
