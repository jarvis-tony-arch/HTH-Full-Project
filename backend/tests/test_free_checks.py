"""Three free checks before sign-in, on a throwaway in-memory database (never Neon)."""
import copy
import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base, get_db
from app.routes.reviews import router
from app.services import free_checks
from app.services.auth_service import make_token

DATA = Path(__file__).parent / "data"
BASE = json.loads((DATA / "flipkart_MOBH4ZG3Z5NCBW2H.json").read_text(encoding="utf-8"))
GUEST = {"X-HTH-Guest": "a1b2c3d4e5f6a7b8c9d0e1f2"}


def product(n: int) -> dict:
    """The same real reviews under a different product link each time."""
    p = copy.deepcopy(BASE)
    p["product"]["url"] = f"https://www.amazon.in/dp/B0TESTPRD{n}"
    return p


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    yield s
    s.close()


@pytest.fixture()
def client(db):
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_db] = lambda: db
    return TestClient(app)


def test_three_different_products_are_free_then_sign_in_is_asked(client, db):
    left = [client.post("/analyze-reviews", json=product(n), headers=GUEST).json()["free_checks_left"] for n in (1, 2, 3)]
    assert left == [2, 1, 0]
    r = client.post("/analyze-reviews", json=product(4), headers=GUEST)
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "signin_required"
    assert db.query(models.GuestCheckDB).count() == 3


def test_checking_the_same_product_again_is_still_free(client):
    for n in (1, 2, 3):
        client.post("/analyze-reviews", json=product(n), headers=GUEST)
    again = client.post("/analyze-reviews", json=product(2), headers=GUEST)
    assert again.status_code == 200 and again.json()["free_checks_left"] == 0


def test_repeat_checks_of_one_product_use_one_free_check(client):
    for _ in range(3):
        r = client.post("/analyze-reviews", json=product(1), headers=GUEST)
    assert r.json()["free_checks_left"] == 2


def test_not_enough_reviews_does_not_use_a_free_check(client):
    p = product(1)
    for s in p["sources"]:
        s["reviews"] = s["reviews"][:2]
        s.setdefault("meta", {})["rating_count"] = 0
    p["product"]["rating_count"] = 0
    r = client.post("/analyze-reviews", json=p, headers=GUEST).json()
    assert r["verdict"]["label"] == "Not enough reviews"
    assert r["free_checks_left"] == free_checks.FREE_CHECKS


def test_signed_in_users_are_never_limited(client):
    auth = {**GUEST, "Authorization": f"Bearer {make_token(7)}"}
    for n in range(1, 6):
        r = client.post("/analyze-reviews", json=product(n), headers=auth)
        assert r.status_code == 200 and r.json()["free_checks_left"] is None


def test_a_bad_token_counts_as_not_signed_in(client):
    bad = {**GUEST, "Authorization": "Bearer not-a-token"}
    assert client.post("/analyze-reviews", json=product(1), headers=bad).json()["free_checks_left"] == 2


def test_guests_are_counted_separately(client):
    for n in (1, 2, 3):
        client.post("/analyze-reviews", json=product(n), headers=GUEST)
    other = {"X-HTH-Guest": "zzzzzzzzzzzzzzzzzzzzzzzz"}
    assert client.post("/analyze-reviews", json=product(4), headers=other).status_code == 200


def test_older_clients_without_an_install_id_still_work(client):
    r = client.post("/analyze-reviews", json=product(1))
    assert r.status_code == 200 and r.json()["free_checks_left"] is None


@pytest.mark.parametrize("raw", ["", "short", "has spaces in it 1234567", "x" * 65, "<script>alert(1)</script>"])
def test_odd_install_ids_are_ignored(raw):
    assert free_checks.guest_id(raw) is None


def test_product_key_falls_back_to_the_title():
    assert free_checks.check_key({"product": {"url": "https://example.com/x", "title": "  Some   Shoe "}}) == "title:some shoe"
    assert free_checks.check_key(product(1)) == "amazon:B0TESTPRD1"


def test_a_sleeping_database_never_blocks_a_check():
    class Broken:
        def query(self, *a, **k):
            raise RuntimeError("Neon is asleep")

        def rollback(self):
            pass

    assert free_checks.allowed(Broken(), "a1b2c3d4e5f6a7b8c9d0e1f2", "amazon:X") is True
    assert free_checks.record(Broken(), "a1b2c3d4e5f6a7b8c9d0e1f2", "amazon:X", True) is None
