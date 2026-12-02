"""Watchlist: account endpoints, and the rules for price-drop and new-problem
alerts. Runs on a throwaway in-memory database (never Neon)."""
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
from app.routes.watch import MAX_WATCHES
from app.routes.watch import router as watch_router
from app.services import watch_service as ws

URL = "https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ"
KEY = "flipkart:ACCHGG7NBBMK5GGJ"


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
    app.include_router(watch_router)
    app.dependency_overrides[get_db] = db
    return TestClient(app), Session


def _token(c, email="asha@example.com"):
    r = c.post("/auth/signup", json={"name": "Asha", "email": email, "password": "goodpass1"})
    return {"Authorization": f"Bearer {r.json()['token']}"}


def W(**k):
    return {"key": KEY, "url": URL, "title": "boAt Airdopes 141", "platform": "flipkart", "image": "",
            "category": "audio", "start_price": 999, "baseline": {"stopped_working": 0.01}, **k}


# ─── account watchlist ────────────────────────────────────────────────
def test_watch_add_list_update_remove(env):
    c, _ = env
    h = _token(c)
    assert c.put("/me/watch", json=W(), headers=h).status_code == 200
    assert c.put("/me/watch", json=W(start_price=949), headers=h).status_code == 200  # same product: updated
    rows = c.get("/me/watch", headers=h).json()
    assert len(rows) == 1 and rows[0]["start_price"] == 949 and rows[0]["baseline"] == {"stopped_working": 0.01}
    assert c.delete(f"/me/watch/{KEY}", headers=h).json() == {"deleted": True}
    assert c.get("/me/watch", headers=h).json() == []


def test_watchlist_needs_sign_in_and_is_private(env):
    c, _ = env
    assert c.get("/me/watch").status_code == 401
    c.put("/me/watch", json=W(), headers=_token(c, "a@example.com"))
    assert c.get("/me/watch", headers=_token(c, "b@example.com")).json() == []


def test_only_real_product_links_can_be_watched(env):
    c, _ = env
    h = _token(c)
    assert c.put("/me/watch", json=W(url="https://example.com/x"), headers=h).status_code == 422
    assert c.put("/me/watch", json=W(key="flipkart:SOMETHINGELSE00"), headers=h).status_code == 422


def test_watchlist_has_a_limit(env):
    c, _ = env
    h = _token(c)
    for i in range(MAX_WATCHES):
        asin = f"B0{i:08d}"
        assert c.put("/me/watch", json=W(key=f"amazon:{asin}", url=f"https://www.amazon.in/dp/{asin}"), headers=h).status_code == 200
    r = c.put("/me/watch", json=W(), headers=h)
    assert r.status_code == 409 and "up to" in r.json()["detail"]


def test_deleting_the_account_removes_its_watchlist(env):
    c, Session = env
    h = _token(c)
    c.put("/me/watch", json=W(), headers=h)
    c.delete("/auth/me", headers=h)
    assert Session().query(models.WatchDB).count() == 0


# ─── alert rules ──────────────────────────────────────────────────────
def test_price_drop_needs_at_least_five_percent():
    assert ws.price_drop(999, 960) is None
    d = ws.price_drop(999, 899)
    assert d["percent"] == 10 and d["saving"] == 100 and d["text"] == "Now ₹899 (was ₹999, 10% less)"
    assert ws.price_drop(None, 899) is None and ws.price_drop(999, None) is None


def R(text, rating, rid):
    return {"text": text, "rating": rating, "id": rid, "date_raw": "", "verified": True, "helpful": 0}


def test_new_complaints_beyond_the_usual_rate_alert():
    new = [R("Stopped working after a week, waste of money.", 1, "n1"),
           R("Stopped working in 10 days.", 1, "n2"),
           *[R(f"Good earbuds, happy with them {i}", 5, f"g{i}") for i in range(8)]]
    out = ws.new_problems(new, "flipkart", "audio", {"stopped_working": 0.02})
    assert [p["key"] for p in out] == ["stopped_working"]
    assert out[0]["text"] == "2 of 10 new reviews say: stopped working"


def test_a_steady_fault_rate_does_not_alert():
    new = [R("Stopped working after a week.", 1, "n1"), R("Stopped working in 10 days.", 1, "n2"),
           *[R(f"Good earbuds, happy {i}", 5, f"g{i}") for i in range(8)]]
    # 20% of new reviews, but it was already 15% when watching started
    assert ws.new_problems(new, "flipkart", "audio", {"stopped_working": 0.15}) == []


def test_one_complaint_is_not_enough():
    new = [R("Stopped working after a week.", 1, "n1"), R("Good earbuds.", 5, "g1")]
    assert ws.new_problems(new, "flipkart", "audio", {}) == []


def test_minor_problems_do_not_alert():
    new = [R("The case is a bit loose and scratches easily.", 3, f"n{i}") for i in range(4)]
    assert all(p["severity"] == "high" for p in ws.new_problems(new, "flipkart", "audio", {}))


# ─── the whole check ──────────────────────────────────────────────────
def test_watch_check_records_the_price_and_reports_a_drop(env):
    c, Session = env
    body = {"product": {"platform": "flipkart", "url": URL, "price": 899}, "reviews": [], "category": "audio",
            "baseline": {}, "alert_price": 999}
    out = c.post("/watch-check", json=body).json()
    assert out["key"] == KEY
    assert out["price_drop"]["to"] == 899
    assert out["price"]["current"] == 899
    rows = Session().query(models.PriceObservationDB).all()
    assert [(r.product_key, r.price, r.source) for r in rows] == [(KEY, 899, "watch")]


def test_a_misread_price_never_alerts(env):
    c, Session = env
    s = Session()
    for d in (20, 10, 5):
        s.add(models.PriceObservationDB(product_key=KEY, platform="flipkart", price=999,
                                        observed_at=datetime.utcnow() - timedelta(days=d)))
    s.commit()
    body = {"product": {"platform": "flipkart", "url": URL, "price": 99}, "alert_price": 999}
    out = c.post("/watch-check", json=body).json()
    assert out["price_drop"] is None and out["price"]["status"] == "unsure"
