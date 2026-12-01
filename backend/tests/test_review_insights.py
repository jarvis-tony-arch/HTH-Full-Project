"""Star-bias correction, product type, finer details and specific problems.

Inputs are short sentences written for the tests (not shown to users), plus
the real collected data in tests/data.
"""
import json
from pathlib import Path

import pytest

from app.services import review_analyzer as ra
from app.services import review_insights as ins

DATA = Path(__file__).parent / "data"


def R(text, rating=5, sample="", rid=""):
    return {"text": text, "title": "", "rating": rating, "date_raw": "", "verified": True, "id": rid,
            "helpful": 0, "sample": sample}


def clean(reviews, platform="flipkart"):
    out, _ = ra.clean_reviews([{"platform": platform, "reviews": reviews}], "2026-12-01T10:00:00")
    return out


# ─── star-bias correction ─────────────────────────────────────────────
def test_weights_match_the_shops_real_star_split():
    # Read 10 five-star and 10 one-star reviews, but the shop says 90% gave 5★.
    rs = clean([R(f"great product number {i}", 5, rid=f"g{i}") for i in range(10)]
               + [R(f"broke in a week number {i}", 1, sample="critical", rid=f"b{i}") for i in range(10)])
    info = ins.star_weights(rs, [{"platform": "flipkart", "meta": {"histogram": {"5": 0.9, "1": 0.1}}}])
    assert info["critical"] == 10 and info["weighted"]
    low = sum(r["w"] for r in rs if r["rating"] == 1) / sum(r["w"] for r in rs)
    assert low == pytest.approx(0.1, abs=0.01)


def test_without_histogram_critical_reviews_are_balanced_by_the_normal_order():
    rs = clean([R(f"lovely thing {i}", 5, rid=f"g{i}") for i in range(12)]
               + [R(f"bad thing {i}", 1, sample="critical", rid=f"b{i}") for i in range(12)])
    ins.star_weights(rs, [{"platform": "flipkart", "meta": {}}])
    low = sum(r["w"] for r in rs if r["rating"] == 1) / sum(r["w"] for r in rs)
    assert low < 0.05  # the normal order had no 1★ at all


def test_no_critical_and_no_histogram_means_every_review_counts_once():
    rs = clean([R("fine", 4, rid="a"), R("bad", 1, rid="b")])
    ins.star_weights(rs, [{"platform": "flipkart"}])
    assert [r["w"] for r in rs] == [1.0, 1.0]


def test_critical_reviews_do_not_pull_the_star_average_down():
    rs = clean([R(f"great {i}", 5, rid=f"g{i}") for i in range(20)]
               + [R(f"awful {i}", 1, sample="critical", rid=f"b{i}") for i in range(20)])
    stars = ra.star_basis(rs, [])
    assert stars["sample_avg"] == 5 and stars["sample_n"] == 20


# ─── product type ─────────────────────────────────────────────────────
@pytest.mark.parametrize("title,cat", [
    ("boAt Rockerz 255 Pro+ Bluetooth Neckband", "audio"),
    ("Sony WH-1000XM5 Wireless Headphones", "audio"),
    ("Samsung Galaxy S24 FE 5G (Blue, 128 GB)", "phone"),
    ("Roadster Men Solid Round Neck T-shirt", "clothing"),
    ("Campus Running Shoes For Men", "footwear"),
    ("Minimalist 10% Niacinamide Face Serum", "beauty"),
    ("Philips HL7756 750W Mixer Grinder", "appliance"),
    ("Noise ColorFit Pro 5 Smart Watch", "wearable"),
    ("Mystery Box", "general"),
])
def test_detect_category(title, cat):
    assert ins.detect_category({"title": title}, []) == cat


# ─── finer details ────────────────────────────────────────────────────
def test_fine_aspects_split_sound_bass_and_mic():
    rs = clean([R("Sound is crystal clear.", 5, rid="1"), R("Sound is amazing and loud.", 5, rid="2"),
                R("Sound quality is great.", 5, rid="3"), R("Bass is weak and disappointing.", 2, rid="4"),
                R("Bass is poor.", 2, rid="5"), R("Bass is terrible.", 1, rid="6"),
                R("Mic is useless on calls.", 2, rid="7"), R("Mic is bad, people can't hear me.", 1, rid="8"),
                R("Calls are muffled and awful.", 1, rid="9")])
    ins.star_weights(rs, [])
    d = {x["key"]: x for x in ins.fine_aspects(rs, "audio")}
    assert d["sound"]["positive_share"] == 1.0
    assert d["bass"]["positive_share"] == 0.0
    assert d["mic"]["negative"] == 3


# ─── specific problems ────────────────────────────────────────────────
def test_problem_found_with_share_and_quote():
    rs = clean([R("Stopped working after 2 months, waste of money.", 1, rid="1")]
               + [R(f"Good earphones, happy with it {i}", 5, rid=f"g{i}") for i in range(9)])
    ins.star_weights(rs, [])
    p = {x["key"]: x for x in ins.problems(rs, "audio")}
    assert p["stopped_working"]["count"] == 1
    assert p["stopped_working"]["share"] == pytest.approx(0.1)
    assert "Stopped working after 2 months" in p["stopped_working"]["examples"][0]["text"]


@pytest.mark.parametrize("text", [
    "No heating issue at all, great phone.",
    "I didn't face any disconnect problem.",
    "Not a fake, genuine product.",
    "The charging port is also tight.",
])
def test_saying_a_problem_did_not_happen_is_not_a_complaint(text):
    rs = clean([R(text, 4, rid="x")])
    assert ins.problems(rs, "phone" if "phone" in text else "audio") == []


def test_one_side_not_working_is_not_also_counted_as_stopped_working():
    rs = clean([R("Left earbud not working after a week.", 1, rid="1")])
    keys = [p["key"] for p in ins.problems(rs, "audio")]
    assert keys == ["one_side"]


def test_problems_only_for_matching_product_types():
    rs = clean([R("Got a rash after using it, very itchy.", 1, rid="1")])
    assert [p["key"] for p in ins.problems(rs, "beauty")] == ["skin_reaction"]
    assert ins.problems(rs, "audio") == []


# ─── end to end ───────────────────────────────────────────────────────
def test_serious_problem_stops_a_good_buy():
    good = [R(f"Great sound and battery, really happy with it {i}", 5, rid=f"g{i}") for i in range(40)]
    bad = [R(f"Stopped working after a month, very bad {i}", 1, rid=f"b{i}") for i in range(6)]
    out = ra.analyze_reviews({"product": {"title": "Wireless Earbuds"},
                              "sources": [{"platform": "flipkart", "reviews": good + bad}],
                              "collected_at": "2026-12-01T10:00:00"})
    assert out["category"]["key"] == "audio"
    assert out["problems"][0]["key"] == "stopped_working"
    assert out["verdict"]["label"] != "Good buy"
    assert any("stopped working" in x for x in out["verdict"]["reasons"])


def test_real_data_gets_type_and_details():
    d = json.loads((DATA / "flipkart_MOBH4ZG3Z5NCBW2H.json").read_text(encoding="utf-8"))
    out = ra.analyze_reviews(d)
    assert out["category"]["key"] == "phone"
    assert {"camera", "battery", "performance"} <= {x["key"] for x in out["details"]}
