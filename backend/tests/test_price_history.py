"""GET /products/.../price-history: read-only price history for the dashboard.
Runs on a throwaway in-memory database (never Neon)."""
from datetime import datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base, get_db
from app.routes.auth import router as auth_router
from app.routes.products import router as products_router
from app.services import price_service as ps

URL = "https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ"
KEY = "flipkart:ACCHGG7NBBMK5GGJ"
NOW = datetime(2026, 12, 2, 6, 0)  # 11:30 IST


@pytest.fixture()
def env():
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
    app.include_router(auth_router)
    app.include_router(products_router)
    app.dependency_overrides[get_db] = db
    client = TestClient(app)
    r = client.post("/auth/signup", json={"name": "Asha", "email": "asha@example.com", "password": "goodpass1"})
    return client, {"Authorization": f"Bearer {r.json()['token']}"}, Session


def add(Session, *points, key=KEY, source="check"):
    """points: (days_ago, price) relative to the real clock (the endpoint uses utcnow)."""
    s = Session()
    now = datetime.utcnow()
    for days, price in points:
        s.add(models.PriceObservationDB(product_key=key, platform=key.split(":")[0], price=price,
                                        source=source, observed_at=now - timedelta(days=days)))
    s.commit()
    s.close()


# ─── access and validation ────────────────────────────────────────────
def test_sign_in_required(env):
    c, _, _ = env
    assert c.get(f"/products/{KEY}/price-history").status_code == 401
    assert c.get("/products/price-history", params={"url": URL}).status_code == 401
    assert c.get(f"/products/{KEY}/price-history", headers={"Authorization": "Bearer forged"}).status_code == 401


@pytest.mark.parametrize("bad", ["flipkart", "ebay:123", "flipkart:", "flipkart:AB CD", "amazon:" + "A" * 81,
                                 "flipkart:ACC;drop"])
def test_bad_keys_rejected(env, bad):
    c, h, _ = env
    assert c.get(f"/products/{bad}/price-history", headers=h).status_code == 422


def test_url_must_be_a_known_product_page(env):
    c, h, _ = env
    r = c.get("/products/price-history", params={"url": "https://example.com/p/1"}, headers=h)
    assert r.status_code == 422
    assert c.get("/products/price-history", params={"url": "x" * 1001}, headers=h).status_code == 422
    assert c.get("/products/price-history", headers=h).status_code == 422


# ─── answers ──────────────────────────────────────────────────────────
def test_no_prices_yet(env):
    c, h, _ = env
    r = c.get(f"/products/{KEY}/price-history", headers=h)
    assert r.status_code == 200
    body = r.json()
    assert body["key"] == KEY and body["platform"] == "flipkart"
    assert body["status"] == "unknown" and body["latest"] is None
    assert body["history"] == [] and body["observations"] == [] and body["days_seen"] == 0
    assert body["headline"] == "HTH hasn't seen a price for this product yet"


def test_url_and_key_give_the_same_answer(env):
    c, h, Session = env
    add(Session, (20, 1099), (10, 999), (1, 1049))
    by_key = c.get(f"/products/{KEY}/price-history", headers=h).json()
    by_url = c.get("/products/price-history", params={"url": URL}, headers=h).json()
    assert by_url == by_key
    assert by_url["key"] == KEY


def test_still_learning_with_few_days(env):
    c, h, Session = env
    add(Session, (2, 999), (1, 949))
    body = c.get(f"/products/{KEY}/price-history", headers=h).json()
    assert body["status"] == "collecting" and body["advice"] is None
    assert body["days_seen"] == 2 and body["typical"] is None
    assert body["latest"]["price"] == 949


def test_judged_against_the_latest_price(env):
    c, h, Session = env
    add(Session, (30, 1199), (20, 1199), (10, 1199), (5, 1199), (1, 999))
    body = c.get(f"/products/{KEY}/price-history", headers=h).json()
    assert body["status"] == "lowest" and body["advice"] == "good_time"
    assert body["typical"] == 1199 and body["highest"] == 1199
    assert body["lowest"]["price"] == 999
    assert body["latest"]["price"] == 999
    # Time-ordered, and the latest price isn't counted twice as "today".
    assert [p["price"] for p in body["history"]] == [1199, 1199, 1199, 1199, 999]
    assert [o["price"] for o in body["observations"]] == [1199, 1199, 1199, 1199, 999]
    assert body["days_seen"] == 5


def test_other_products_and_old_prices_left_out(env):
    c, h, Session = env
    add(Session, (5, 999))
    add(Session, (5, 49), key="amazon:B09N3ZNHTY")
    add(Session, (ps.WINDOW_DAYS + 5, 5))
    body = c.get(f"/products/{KEY}/price-history", headers=h).json()
    assert [o["price"] for o in body["observations"]] == [999]


def test_reading_never_writes(env):
    c, h, Session = env
    add(Session, (3, 999))
    for _ in range(3):
        c.get(f"/products/{KEY}/price-history", headers=h)
    s = Session()
    assert s.query(models.PriceObservationDB).count() == 1
    s.close()


def test_result_size_is_limited(env, monkeypatch):
    c, h, Session = env
    monkeypatch.setattr(ps, "HISTORY_LIMIT", 3)
    add(Session, *[(d, 1000 + d) for d in range(10, 0, -1)])
    body = c.get(f"/products/{KEY}/price-history", headers=h).json()
    assert [o["price"] for o in body["observations"]] == [1003, 1002, 1001]  # the newest 3
    assert body["days_seen"] == 10  # the summary still uses every day


# ─── the service on its own (fixed clock) ─────────────────────────────
def test_service_uses_the_same_rules_as_a_check():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    for days, price in [(40, 1000), (30, 1000), (20, 1000), (2, 1150)]:
        s.add(models.PriceObservationDB(product_key=KEY, platform="flipkart", price=price,
                                        observed_at=NOW - timedelta(days=days)))
    s.commit()
    body = ps.price_history(s, KEY, NOW)
    hist = ps.history(s, KEY, NOW)
    expected = ps.insight(1150, hist[:-1], NOW - timedelta(days=2), "flipkart")
    assert body["status"] == expected["status"] == "above_usual"
    assert body["advice"] == "wait"


@pytest.mark.parametrize("key,ok", [("flipkart:ACCHGG7NBBMK5GGJ", True), ("flipkart:itmabc123", True),
                                    ("myntra:1753418", True), ("ajio:444007099_navy", True),
                                    (" amazon:B09N3ZNHTY ", True), ("", False), (None, False),
                                    ("flipkart:../x", False), ("FLIPKART:X", False)])
def test_valid_key(key, ok):
    assert (ps.valid_key(key) is not None) is ok
