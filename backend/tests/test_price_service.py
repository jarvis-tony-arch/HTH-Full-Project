"""Price check: what is recorded, and the rules behind "Should I buy now?"."""
import json
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, get_db
from app.services import price_service as ps
from app.services.product_keys import product_key

NOW = datetime(2026, 12, 2, 6, 0)  # 11:30 IST
DATA = Path(__file__).parent / "data"


def days_ago(n, hour=6):
    return (NOW - timedelta(days=n)).replace(hour=hour)


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    yield s
    s.close()


# ─── product keys (same as the app's link_parser) ─────────────────────
@pytest.mark.parametrize("url,key", [
    ("https://www.amazon.in/boAt-Airdopes/dp/B09N3ZNHTY/ref=sr_1_1?th=1", "amazon:B09N3ZNHTY"),
    ("https://m.amazon.in/gp/aw/d/b0chx1w1xy", "amazon:B0CHX1W1XY"),
    ("https://www.flipkart.com/boat/p/itm8f1c2d3e4f5a6?pid=accg6ufdfghtzb8j&lid=x", "flipkart:ACCG6UFDFGHTZB8J"),
    ("https://dl.flipkart.com/s/p/itmabc123", "flipkart:itmabc123"),
    ("https://www.myntra.com/tshirts/roadster/x/12345678/buy", "myntra:12345678"),
    ("https://www.ajio.com/netplay-shirt/p/444007099_navy", "ajio:444007099_navy"),
    ("https://luxe.ajio.com/hugo/p/469581234_white", "ajio:469581234_white"),
    ("https://www.amazon.in/s?k=earbuds", None),
    ("https://example.com/p/1", None),
    ("", None),
])
def test_product_key(url, key):
    assert product_key(url) == key


def test_rupees_uses_indian_grouping():
    assert ps.rupees(999) == "₹999"
    assert ps.rupees(1299.4) == "₹1,299"
    assert ps.rupees(129999) == "₹1,29,999"
    assert ps.rupees(12345678) == "₹1,23,45,678"


# ─── what gets recorded ───────────────────────────────────────────────
def test_observations_take_each_product_page_once_and_skip_bad_prices():
    payload = {
        "product": {"platform": "flipkart", "url": "https://www.flipkart.com/x/p/itm1?pid=ACCG6UFDFGHTZB8J", "price": 1299},
        "sources": [
            {"platform": "flipkart", "url": "https://www.flipkart.com/x/p/itm1?pid=ACCG6UFDFGHTZB8J", "meta": {"price": 1299}},
            {"platform": "amazon", "url": "https://www.amazon.in/dp/B09N3ZNHTY", "meta": {"price": 1199}},
        ],
        "listings": [{"platform": "myntra", "url": "https://www.myntra.com/123456789", "price": "0"},
                     {"platform": "ajio", "url": "https://www.ajio.com/x/p/444007099_navy", "price": 1350}],
    }
    obs = ps.observations(payload)
    assert [(o["key"], o["price"], o["source"]) for o in obs] == [
        ("flipkart:ACCG6UFDFGHTZB8J", 1299, "check"),
        ("amazon:B09N3ZNHTY", 1199, "check"),
        ("ajio:444007099_navy", 1350, "listing"),
    ]


def test_same_price_again_within_hours_is_not_a_new_point(db):
    o = [{"key": "amazon:B09N3ZNHTY", "platform": "amazon", "price": 999.0, "source": "check"}]
    assert ps.record(db, o, NOW) == {"amazon:B09N3ZNHTY": "added"}
    assert ps.record(db, o, NOW + timedelta(hours=2)) == {"amazon:B09N3ZNHTY": "repeat"}
    assert ps.record(db, o, NOW + timedelta(hours=7)) == {"amazon:B09N3ZNHTY": "added"}
    changed = [{**o[0], "price": 949.0}]
    assert ps.record(db, changed, NOW + timedelta(hours=8)) == {"amazon:B09N3ZNHTY": "added"}


def test_a_misread_price_is_not_recorded_and_is_flagged(db):
    key = "amazon:B09N3ZNHTY"
    for i, p in enumerate([999, 1049, 999]):
        ps.record(db, [{"key": key, "platform": "amazon", "price": p, "source": "check"}], days_ago(10 - i))
    # e.g. an EMI "₹99/month" read as the price
    assert ps.record(db, [{"key": key, "platform": "amazon", "price": 99.0, "source": "check"}], NOW) == {key: "outlier"}
    out = ps.insight(99, ps.history(db, key, NOW), NOW, "amazon", outlier=True)
    assert out["status"] == "unsure" and out["advice"] is None
    assert "₹999" in out["detail"]


# ─── the judgement ────────────────────────────────────────────────────
def H(*pairs):
    """(days ago, price) pairs -> history."""
    return [(days_ago(d), float(p)) for d, p in pairs]


def test_first_check_starts_tracking_without_judging():
    out = ps.insight(1299, [], NOW, "flipkart")
    assert out["status"] == "collecting" and out["advice"] is None
    assert out["headline"] == "Price tracking has started"
    assert out["days_seen"] == 1 and out["history"] == [{"date": "2026-12-02", "price": 1299.0}]


def test_too_few_days_or_too_short_a_span_is_still_learning():
    # three days, but all within 4 days: not enough spread to know "usual"
    out = ps.insight(1299, H((4, 1199), (2, 1299)), NOW)
    assert out["status"] == "collecting"
    assert out["detail"].startswith("It was ₹1,199 on 28 Nov.")


def test_many_checks_on_one_day_count_as_one_day():
    hist = [(days_ago(1, h), 1299.0) for h in range(0, 20)]
    out = ps.insight(1299, hist, NOW)
    assert out["days_seen"] == 2 and out["status"] == "collecting"


def test_lowest_price_seen():
    out = ps.insight(1099, H((30, 1299), (20, 1399), (10, 1299), (3, 1249)), NOW)
    assert out["status"] == "lowest" and out["advice"] == "good_time"
    assert "usually ₹1,299" in out["detail"]


def test_below_usual():
    out = ps.insight(1199, H((40, 1299), (30, 1099), (20, 1299), (10, 1349)), NOW)
    assert out["status"] == "below_usual" and out["advice"] == "good_time"
    assert "lowest ₹1,099 on 2 Nov" in out["detail"]


def test_above_usual_says_wait_and_names_the_lowest():
    out = ps.insight(1499, H((40, 1299), (30, 1199), (20, 1299), (10, 1299)), NOW)
    assert out["status"] == "above_usual" and out["advice"] == "wait"
    assert out["detail"].startswith("Usually ₹1,299; lowest ₹1,199 on 2 Nov")


def test_around_usual():
    out = ps.insight(1329, H((40, 1299), (30, 1199), (20, 1349), (10, 1299)), NOW)
    assert out["status"] == "usual" and out["advice"] == "fair"


def test_steady_price_is_not_called_the_lowest():
    out = ps.insight(999, H((40, 999), (25, 999), (10, 1005)), NOW)
    assert out["status"] == "stable"


def test_old_prices_outside_the_window_are_ignored_by_the_database(db):
    key = "flipkart:ACCG6UFDFGHTZB8J"
    for d, p in [(200, 499), (40, 999), (20, 999)]:
        db.add(models.PriceObservationDB(product_key=key, platform="flipkart", price=p, observed_at=days_ago(d)))
    db.commit()
    assert [p for _, p in ps.history(db, key, NOW)] == [999, 999]


def test_cheaper_on_another_shop():
    shops = [{"platform": "flipkart", "label": "Flipkart", "price": 1299},
             {"platform": "amazon", "label": "Amazon", "price": 999, "url": "https://www.amazon.in/dp/B09N3ZNHTY"},
             {"platform": "myntra", "label": "Myntra", "price": 1295}]
    out = ps.insight(1299, [], NOW, "flipkart", shops)
    assert out["elsewhere"]["label"] == "Amazon" and out["elsewhere"]["saving"] == 300


def test_a_few_rupees_cheaper_elsewhere_is_not_worth_mentioning():
    out = ps.insight(1299, [], NOW, "flipkart", [{"platform": "amazon", "label": "Amazon", "price": 1294}])
    assert out["elsewhere"] is None


def test_no_price_on_the_page():
    out = ps.insight(None, [], NOW, "flipkart")
    assert out["status"] == "unknown" and out["advice"] is None


# ─── end to end through the API ───────────────────────────────────────
def _client(db_session):
    from app.routes.reviews import router
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_db] = lambda: db_session
    return TestClient(app)


def test_analyze_records_prices_and_returns_a_price_check(db):
    payload = json.loads((DATA / "flipkart_MOBH4ZG3Z5NCBW2H.json").read_text(encoding="utf-8"))
    payload["product"]["price"] = payload["product"].get("price") or 17999
    c = _client(db)
    r = c.post("/analyze-reviews", json=payload)
    assert r.status_code == 200
    price = r.json()["price"]
    assert price["status"] == "collecting" and price["current"] == payload["product"]["price"]
    assert db.query(models.PriceObservationDB).count() >= 1


def test_analyze_still_works_when_the_database_fails():
    class Broken:
        def query(self, *a, **k):
            raise RuntimeError("database asleep")

        def rollback(self):
            pass

    payload = json.loads((DATA / "flipkart_MOBH4ZG3Z5NCBW2H.json").read_text(encoding="utf-8"))
    payload["product"]["price"] = 17999
    r = _client(Broken()).post("/analyze-reviews", json=payload)
    assert r.status_code == 200
    assert r.json()["verdict"]["label"]
    assert r.json()["price"]["status"] == "collecting"
