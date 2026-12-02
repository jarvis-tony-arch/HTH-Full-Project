"""Review trust: warning signs with their evidence.

Inputs are short sentences written for the tests (not shown to users).
"""
import pytest

from app.services import review_analyzer as ra


def R(text, rating=5, rid="", date_raw="", sample="", verified=True):
    return {"text": text, "title": "", "rating": rating, "date_raw": date_raw, "verified": verified, "id": rid,
            "helpful": 0, "sample": sample}


def clean(reviews):
    out, _ = ra.clean_reviews([{"platform": "flipkart", "reviews": reviews}], "2026-12-01T10:00:00")
    return out


def ordinary(n, start=0):
    topics = ["sound is clear", "battery lasts long", "calls are fine", "bass is decent", "fits well in the ear",
              "charging is quick", "build feels solid", "connects fast", "mic works on calls", "good for the gym"]
    return [R(f"{topics[i % 10].capitalize()} and I use it every day for {i + 2} hours on my commute", 4, rid=f"o{i}")
            for i in range(start, start + n)]


# ─── rewarded reviews ─────────────────────────────────────────────────
@pytest.mark.parametrize("text", [
    "I received this product for free in exchange for my honest review.",
    "Got it free of cost from the brand, sound is good.",
    "The seller asked me to give 5 stars and promised a cashback.",
    "Got cashback for writing a 5 star review.",
    "Gift card for a positive review, so here it is.",
    "Doing this review for cashback.",
    "This is a sponsored review.",
])
def test_rewarded_reviews_are_recognised(text):
    assert ra.incentivised(text)


@pytest.mark.parametrize("text", [
    "This is not a paid review, I bought it with my own money.",
    "Not a sponsored review. Sound is great.",
    "Delivery boy asked me to give 5 star rating for the delivery.",
    "Got free delivery and the earphones work well.",
    "Free gift came with it, a small pouch.",
    "I never got any cashback for this review.",
    "Asked for a refund because it stopped working.",
])
def test_ordinary_mentions_of_free_or_cashback_are_not_counted(text):
    assert not ra.incentivised(text)


def test_rewarded_reviews_lower_trust_and_show_their_evidence():
    rewarded = [R("Received this for free in exchange for my honest review, sound is great", 5, rid=f"r{i}") for i in range(2)]
    t = ra.trust_signals(clean(ordinary(30) + rewarded))
    assert "incentive" in {f["signal"] for f in t["flags"]}
    sign = next(s for s in t["signs"] if s["signal"] == "incentive")
    assert sign["count"] == 2 and sign["strong"]
    assert "in exchange for my honest review" in sign["examples"][0]["text"]


# ─── evidence and shares ──────────────────────────────────────────────
def test_copy_paste_reviews_are_listed_with_examples():
    copies = [R("This is the best earphone I have ever used in my whole life", 5, rid=f"d{i}") for i in range(4)]
    t = ra.trust_signals(clean(ordinary(30) + copies))
    sign = next(s for s in t["signs"] if s["signal"] == "copy")
    assert sign["count"] == 4
    assert t["suspicious_count"] == 4 and t["suspicious_share"] == pytest.approx(4 / 34, abs=0.001)


def test_one_line_praise_is_context_not_a_warning_sign():
    praise = [R("Nice product", 5, rid=f"g{i}") for i in range(5)]
    t = ra.trust_signals(clean(ordinary(30) + praise))
    sign = next(s for s in t["signs"] if s["signal"] == "generic")
    assert sign["count"] == 5 and not sign["strong"]
    assert t["suspicious_count"] == 0  # short praise alone isn't called suspicious
    assert "generic" not in {f["signal"] for f in t["flags"]}  # 5 of 35 is not enough to lower the score


def test_burst_marks_only_the_positive_reviews_inside_it():
    burst = [R(f"Great earbuds, really like them, number {i} of the day", 5, date_raw="2026-11-20", rid=f"b{i}") for i in range(10)]
    complaint = [R("Stopped working after a day, very bad", 1, date_raw="2026-11-20", rid="c1")]
    spread = [R(f"Okay product, sound is fine overall number {i}", 4, date_raw=f"2026-{m:02d}-10", rid=f"s{i}")
              for i, m in enumerate(range(1, 11))]
    t = ra.trust_signals(clean(burst + complaint + spread))
    sign = next(s for s in t["signs"] if s["signal"] == "burst")
    assert sign["count"] == 10
    assert all(e["rating"] >= 4 for e in sign["examples"])


def test_a_launch_spread_over_months_is_not_a_burst():
    rs = [R(f"Good sound and battery, review {i}", 5, date_raw=f"2026-{(i % 10) + 1:02d}-{(i % 27) + 1:02d}", rid=f"x{i}")
          for i in range(40)]
    t = ra.trust_signals(clean(rs))
    assert not any(s["signal"] == "burst" for s in t["signs"])


def test_critical_reviews_read_on_purpose_do_not_dilute_the_shares():
    praise = [R("Nice product", 5, rid=f"g{i}") for i in range(12)]
    critical = [R(f"Bass is weak and the left side cracks sometimes, review {i}", 2, rid=f"c{i}", sample="critical")
                for i in range(40)]
    t = ra.trust_signals(clean(ordinary(8) + praise + critical))
    assert t["checked"] == 20  # only the shop's normal order
    assert t["signals"]["generic_share"] == pytest.approx(0.6)


def test_ordinary_reviews_have_no_warning_signs():
    t = ra.trust_signals(clean(ordinary(30)))
    assert t["level"] == "high" and t["suspicious_count"] == 0 and t["flags"] == []


def test_no_reviews():
    t = ra.trust_signals([])
    assert t["score"] is None and t["signs"] == []


def test_a_steady_stream_of_recent_reviews_is_not_a_burst():
    # Found on a real phone listing: ~4 reviews a day for two weeks, plus two
    # old reviews months earlier. Reading newest-first, that's just steady sales.
    recent = [R(f"Good phone for the price, review {i}", 5, date_raw=f"2026-11-{18 + i % 13:02d}", rid=f"r{i}")
              for i in range(50)]
    old = [R(f"Nice phone overall, old review {i}", 5, date_raw=f"2026-06-0{i + 2}", rid=f"o{i}") for i in range(2)]
    t = ra.trust_signals(clean(recent + old))
    assert not any(s["signal"] == "burst" for s in t["signs"])
    assert t["signals"]["burst"]["suspicious"] is False


def test_bursts_are_judged_per_shop():
    flipkart = [R(f"Okay product, sound is fine overall number {i}", 4, date_raw=f"2026-{m:02d}-10", rid=f"s{i}")
                for i, m in enumerate(range(1, 11))]
    amazon_burst = [{"text": f"Superb product, loved it, number {i}", "title": "", "rating": 5, "date_raw": "2026-11-20",
                     "verified": True, "id": f"a{i}", "helpful": 0} for i in range(12)]
    rs, _ = ra.clean_reviews([{"platform": "flipkart", "reviews": flipkart},
                              {"platform": "amazon", "reviews": amazon_burst + [
                                  {**amazon_burst[0], "id": f"x{m}", "text": f"Fine, review {m}", "date_raw": f"2026-{m:02d}-01"}
                                  for m in range(1, 11)]}], "2026-12-01T10:00:00")
    t = ra.trust_signals(rs)
    sign = next(s for s in t["signs"] if s["signal"] == "burst")
    assert sign["count"] == 12 and all(e["platform"] == "amazon" for e in sign["examples"])


def T(title, text, rating):
    return {"text": text, "title": title, "rating": rating, "date_raw": "", "verified": True, "id": text, "helpful": 0}


@pytest.mark.parametrize("title,text,expected", [
    ("Worth every penny", "Good", True),            # a title picked from the shop's list + one word
    ("Must buy!", "very nice", True),
    ("", "Recived in good condition", True),
    ("Could be way better", "Very bad quality", False),  # not praise at all
    ("", "flawless phone good bettery", False),
    ("Great product", "Comfortable shoes", False),  # says something specific
    ("", "Good fit nd beautiful", False),
    ("", "Pattern is too good", False),
    ("", "Battery backup is good", False),
])
def test_one_line_praise_means_no_detail_at_all(title, text, expected):
    r = clean([T(title, text, 5)])[0]
    assert ra._generic(r) is expected


@pytest.mark.parametrize("title,text,rating,expected", [
    ("Could be way better", "Very bad quality, waste of money", 5, True),
    ("Good quality product", "The product is good. U can buy", 1, True),
    ("Terrific", "Great product, good in every aspect. But I feel pain, uncomfortable in my ear", 5, False),  # mixed
    ("", "Sound is loud and clear. But sometimes one earbud stops working, very bad", 4, False),  # mixed
])
def test_stars_against_every_sentence(title, text, rating, expected):
    r = clean([T(title, text, rating)])[0]
    assert ra._mismatch(r) is expected


def test_amazon_photo_popup_copy_is_the_same_review():
    text = "Amazing watch! Totally underrated, love the blue strap and premium features."
    rs, _ = ra.clean_reviews([{"platform": "amazon", "reviews": [
        {"text": text.replace("! ", "!"), "title": "Supper affordable", "rating": 5, "id": "carouselModal_IMAGE_R31AM93JI4NXVI",
         "date_raw": "Reviewed in India on 25 July 2025", "verified": True, "helpful": 0},
        {"text": text, "title": "Supper affordable", "rating": 5, "id": "R31AM93JI4NXVI",
         "date_raw": "Reviewed in India on 25 July 2025", "verified": True, "helpful": 0},
    ]}], "2026-12-01T10:00:00")
    assert len(rs) == 1
