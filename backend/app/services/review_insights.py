"""Deeper review reading: star-bias correction, product-type details and
specific problems.

  star_weights      HTH reads extra 1-3 star reviews on purpose (they describe
                    the real problems). Each review gets a weight so the stars
                    of the reviews read match the shop's real star split;
                    percentages are then fair, not tilted towards complaints.
  detect_category   earphones, phone, clothing, ... from the title and reviews
  fine_aspects      the details buyers talk about for that kind of product
                    (e.g. earphones: sound, bass, mic & calls, battery, ...),
                    sentence by sentence
  problems          specific faults ("stopped working", "one side not working",
                    "skin reaction", ...) with the share of buyers who report
                    them. "No heating issue" is not counted as a complaint.

Every number comes from the reviews the phone read; nothing is invented.
"""
from __future__ import annotations

import re
from collections import Counter

from app.services.review_analyzer import _quote, _sentence_polarity, about, sentences, topic_polarity

# ─── 1. Star-bias correction ──────────────────────────────────────────
W_MIN, W_MAX = 0.1, 10.0


def _star(r: dict) -> int | None:
    x = r.get("rating") or 0
    return int(min(5, max(1, round(x)))) if x else None


def star_weights(reviews: list[dict], sources: list[dict]) -> dict:
    """Sets r["w"] on every review and returns a short summary.

    Target star split per shop: the shop's own histogram (all buyers) when
    known, else the split of the normally-ordered reviews we read. Without
    either, every review counts once.
    """
    hist = {}
    for s in sources:
        h = (s.get("meta") or {}).get("histogram") or {}
        try:
            h = {int(k): float(v) for k, v in h.items() if float(v) >= 0}
        except (TypeError, ValueError):
            h = {}
        if sum(h.values()) > 0:
            hist[s.get("platform", "")] = h

    critical = sum(1 for r in reviews if r.get("sample") == "critical")
    weighted = False
    for p in {r["platform"] for r in reviews}:
        rs = [r for r in reviews if r["platform"] == p]
        target = hist.get(p)
        if not target:
            normal = Counter(_star(r) for r in rs if r.get("sample") != "critical" and _star(r))
            if critical and sum(normal.values()) >= 10:
                target = dict(normal)
        got = Counter(_star(r) for r in rs if _star(r))
        if not target or not got:
            for r in rs:
                r["w"] = 1.0
            continue
        t_tot, g_tot = sum(target.values()), sum(got.values())
        for r in rs:
            s = _star(r)
            if not s or not got[s]:
                r["w"] = 1.0
                continue
            want = target.get(s, 0) / t_tot
            have = got[s] / g_tot
            # A star level the shop says nobody gave still counts a little.
            r["w"] = max(W_MIN, min(W_MAX, (want / have) if want else W_MIN))
        weighted = True
    text = None
    if critical:
        text = (f"Includes {critical} critical (1–3★) reviews read on purpose; "
                "percentages are balanced back to the shop's real star split")
    elif weighted:
        text = "Percentages are balanced to the shop's real star split"
    return {"critical": critical, "normal": len(reviews) - critical, "weighted": weighted, "text": text}


def wshare(flags: list[bool], reviews: list[dict]) -> float:
    tot = sum(r.get("w", 1.0) for r in reviews)
    return sum(r.get("w", 1.0) for f, r in zip(flags, reviews) if f) / tot if tot else 0.0


# ─── 2. Product type ──────────────────────────────────────────────────
CATEGORIES: dict[str, list[str]] = {
    "audio": [r"ear ?phones?", r"head ?phones?", r"ear ?buds?", r"neck ?band", r"\btws\b", r"speakers?", r"sound ?bar",
              r"airdopes", r"rockerz", r"\bbuds\b", r"bluetooth headset", r"in-ear", r"over-ear"],
    "phone": [r"smart ?phones?", r"\bmobile phone", r"\b5g\b", r"\biphone\b", r"\bredmi\b", r"\brealme\b", r"\bgalaxy [ams]\d",
              r"\bpoco\b", r"\bvivo\b", r"\boppo\b", r"\bmotorola\b", r"\boneplus\b", r"\(\d+ ?gb ram"],
    "laptop": [r"\blaptops?\b", r"\bnotebook\b", r"\bchromebook\b", r"\bmacbook\b", r"\bmonitor\b"],
    "wearable": [r"smart ?watch", r"fitness band", r"\bsmart band\b", r"\bwatch\b.*\b(calling|bluetooth|amoled|display)\b"],
    "appliance": [r"mixer", r"grinder", r"kettle", r"\biron\b", r"\bfan\b", r"cooker", r"purifier", r"trimmer", r"hair dryer",
                  r"straightener", r"vacuum", r"induction", r"heater", r"geyser", r"blender", r"juicer", r"air fryer"],
    "footwear": [r"\bshoes?\b", r"sneakers?", r"sandals?", r"slippers?", r"flip ?flops?", r"\bboots?\b", r"loafers?", r"heels\b",
                 r"\bslides\b", r"floaters?"],
    "clothing": [r"t-?shirts?", r"\bshirts?\b", r"kurta", r"kurti", r"jeans", r"\bdress\b", r"\btops?\b", r"trousers?", r"\bsaree",
                 r"jackets?", r"hoodie", r"sweatshirt", r"track ?pants?", r"joggers?", r"leggings", r"shorts\b", r"\bbra\b",
                 r"briefs?", r"\bpyjama", r"\bco-ord", r"lehenga", r"blazer"],
    "beauty": [r"\bcream\b", r"serum", r"face ?wash", r"shampoo", r"conditioner", r"lotion", r"sunscreen", r"lipstick",
               r"perfume", r"deodorant", r"moisturi[sz]er", r"hair oil", r"\bspf\b", r"cleanser", r"\btoner\b", r"kajal",
               r"foundation", r"body wash", r"\bsoap\b", r"face pack", r"\bgel\b"],
}
_CAT_RE = {k: re.compile("|".join(v), re.I) for k, v in CATEGORIES.items()}
CATEGORY_LABELS = {"audio": "Earphones & speakers", "phone": "Phone", "laptop": "Laptop & computer",
                   "wearable": "Smartwatch & band", "appliance": "Appliance", "footwear": "Footwear",
                   "clothing": "Clothing", "beauty": "Beauty & personal care", "general": "Product"}


def detect_category(product: dict, reviews: list[dict]) -> str:
    """The product title decides; reviews only break a tie or fill a blank."""
    title = f"{product.get('title', '')} {product.get('category', '')}"
    order = list(CATEGORIES)
    for k in order:  # earlier categories win ("headphones" is audio, not phone)
        if _CAT_RE[k].search(title):
            return k
    votes = Counter()
    for r in reviews[:200]:
        for k in order:
            if _CAT_RE[k].search(r["en"]):
                votes[k] += 1
    if votes:
        k, n = votes.most_common(1)[0]
        if n >= max(3, 0.08 * len(reviews)):
            return k
    return "general"


# ─── 3. Finer aspects per product type ────────────────────────────────
# (key, label, words). Words are matched per sentence on the English text
# (Hinglish already normalised), so "awaaz" etc. are covered where useful.
FINE: dict[str, list[tuple[str, str, list[str]]]] = {
    "audio": [
        ("sound", "Sound quality", [r"sound", r"audio", r"clarity", r"treble", r"vocals?", r"music", r"awaaz"]),
        ("bass", "Bass", [r"bass"]),
        ("mic", "Mic & calls", [r"mic", r"microphone", r"calls?", r"calling", r"voice"]),
        ("battery", "Battery life", [r"battery", r"backup", r"playback", r"lasts? \d+ ?h", r"\d+ ?hours?"]),
        ("charging", "Charging", [r"charg\w*", r"type.?c"]),
        ("connect", "Bluetooth & connection", [r"bluetooth", r"connect\w*", r"pairing", r"paired", r"range", r"lag", r"latency", r"delay"]),
        ("comfort", "Comfort & fit", [r"comfort\w*", r"(hurts?|pains?|paining|sore|fits?|stays?|falls? out of) (in |my |the )?ears?", r"fit(s|ting)?", r"pain", r"heavy", r"light ?weight", r"wear"]),
        ("anc", "Noise cancelling", [r"\banc\b", r"noise cancel\w*", r"enc\b"]),
        ("build", "Build quality", [r"build", r"plastic", r"material", r"wire", r"case", r"hinge", r"cheap feel\w*"]),
    ],
    "phone": [
        ("camera", "Camera", [r"camera", r"photos?", r"pictures?", r"selfie", r"video recording", r"night mode"]),
        ("battery", "Battery life", [r"battery", r"backup", r"sot", r"screen on time"]),
        ("display", "Display", [r"display", r"screen", r"amoled", r"brightness", r"refresh rate"]),
        ("performance", "Speed & performance", [r"performance", r"speed", r"fast", r"smooth", r"lag\w*", r"hang\w*", r"gaming", r"processor"]),
        ("heating", "Heating", [r"heat\w*", r"hot", r"warm", r"garam"]),
        ("software", "Software & ads", [r"software", r"\bui\b", r"updates?", r"ads", r"bloatware", r"os\b", r"android"]),
        ("network", "Network & calls", [r"network", r"signal", r"calls?", r"5g", r"4g", r"wifi", r"sim"]),
        ("charging", "Charging", [r"charg\w*", r"charger"]),
        ("sound", "Speaker sound", [r"speakers?", r"sound", r"loud\w*"]),
    ],
    "laptop": [
        ("performance", "Speed & performance", [r"performance", r"speed", r"fast", r"slow", r"lag\w*", r"hang\w*", r"processor", r"ram", r"ssd", r"boot"]),
        ("display", "Display", [r"display", r"screen", r"brightness", r"resolution"]),
        ("battery", "Battery life", [r"battery", r"backup"]),
        ("keyboard", "Keyboard & touchpad", [r"keyboard", r"keys?", r"touch ?pad", r"trackpad", r"backlit"]),
        ("heating", "Heating & fan noise", [r"heat\w*", r"hot", r"fan", r"noise"]),
        ("build", "Build quality", [r"build", r"body", r"hinge", r"plastic", r"metal", r"weight"]),
    ],
    "wearable": [
        ("tracking", "Tracking accuracy", [r"steps?", r"heart ?rate", r"spo2", r"sleep", r"accura\w*", r"track\w*", r"bp\b"]),
        ("battery", "Battery life", [r"battery", r"backup", r"charg\w*"]),
        ("display", "Display", [r"display", r"screen", r"brightness", r"amoled", r"sunlight"]),
        ("strap", "Strap & comfort", [r"strap", r"belt", r"comfort\w*", r"wrist"]),
        ("app", "App & connection", [r"\bapp\b", r"bluetooth", r"connect\w*", r"sync\w*", r"notifications?"]),
        ("calls", "Calling", [r"calls?", r"calling", r"mic", r"speaker"]),
    ],
    "appliance": [
        ("performance", "Performance", [r"performance", r"power\w*", r"motor", r"speed", r"works?", r"working", r"grind\w*", r"heats? (up )?(fast|quickly)"]),
        ("noise", "Noise", [r"noise", r"noisy", r"loud", r"sound"]),
        ("build", "Build quality", [r"build", r"plastic", r"material", r"body", r"jar", r"blade"]),
        ("cleaning", "Cleaning", [r"clean\w*", r"wash(ing)?"]),
        ("ease", "Ease of use", [r"easy", r"easily", r"simple", r"handy", r"use"]),
        ("safety", "Safety", [r"shock", r"burn\w*", r"smell", r"spark\w*", r"smoke"]),
    ],
    "clothing": [
        ("fit", "Fit", [r"fit\w*", r"size", r"tight", r"loose", r"length", r"waist", r"chest", r"shoulder", r"sleeves?",
                         r"small", r"big", r"large", r"oversized"]),
        ("fabric", "Fabric feel", [r"fabric", r"material", r"cloth", r"cotton", r"soft", r"thin", r"thick", r"rough", r"see.?through", r"transparent", r"kapda"]),
        ("colour", "Colour", [r"colou?r", r"shade", r"rang"]),
        ("stitching", "Stitching", [r"stitch\w*", r"thread\w*", r"seams?"]),
        ("washing", "After washing", [r"wash\w*", r"shrink\w*", r"shrunk", r"fade\w*", r"bleed\w*"]),
        ("comfort", "Comfort", [r"comfort\w*", r"breathable", r"itch\w*", r"sweat\w*"]),
        ("looks", "Looks & design", [r"looks?", r"design", r"print", r"style", r"stylish", r"pattern"]),
    ],
    "footwear": [
        ("comfort", "Comfort", [r"comfort\w*", r"cushion\w*", r"soft", r"pain", r"bite", r"light ?weight", r"heavy"]),
        ("size", "Size & fit", [r"size", r"fit\w*", r"tight", r"loose", r"narrow", r"wide", r"small", r"big", r"large"]),
        ("sole", "Sole & grip", [r"sole", r"grip", r"slipp\w*", r"slip\b"]),
        ("durability", "Durability", [r"durab\w*", r"lasts?", r"tear", r"torn", r"broke\w*", r"glue", r"peel\w*", r"months?"]),
        ("looks", "Looks", [r"looks?", r"design", r"colou?r", r"style\w*"]),
        ("smell", "Smell", [r"smell\w*", r"odou?r"]),
    ],
    "beauty": [
        ("results", "Results", [r"results?", r"effect\w*", r"works?", r"difference", r"glow\w*", r"acne", r"tan", r"dark spots?", r"hair ?fall", r"dandruff"]),
        ("skin", "Skin reaction", [r"rash\w*", r"allerg\w*", r"irritat\w*", r"break ?outs?", r"pimples?", r"itch\w*", r"burn\w*", r"sensitive"]),
        ("fragrance", "Fragrance", [r"smell\w*", r"fragrance", r"scent", r"perfume"]),
        ("texture", "Texture", [r"texture", r"sticky", r"greasy", r"oily(?! skin)", r"consistency", r"light ?weight", r"absorb\w*"]),
        ("quantity", "Quantity & value", [r"quantity", r"\bml\b", r"price", r"worth", r"value"]),
        ("packaging", "Packaging", [r"packag\w*", r"bottle", r"pump", r"leak\w*", r"seal\w*"]),
    ],
    "general": [
        ("quality", "Overall quality", [r"quality", r"build", r"material", r"finish\w*"]),
        ("performance", "Works as expected", [r"works?", r"working", r"performance", r"function\w*"]),
        ("design", "Design & looks", [r"design", r"looks?", r"colou?r", r"style"]),
        ("ease", "Ease of use", [r"easy", r"easily", r"simple", r"handy", r"use"]),
        ("size", "Size", [r"size", r"small", r"big", r"large", r"compact"]),
    ],
}
_FINE_RE = {cat: [(k, lbl, re.compile(r"\b(" + "|".join(ws) + r")\b", re.I)) for k, lbl, ws in v]
            for cat, v in FINE.items()}


def fine_aspects(reviews: list[dict], category: str) -> list[dict]:
    """Per detail: how many reviews talk about it, the balanced share of
    them that are happy, and real quotes. Most-discussed first."""
    out = []
    for key, label, rx in _FINE_RE.get(category, _FINE_RE["general"]):
        pos = neg = 0
        wpos = wneg = 0.0
        quotes = {"positive": [], "negative": []}
        mentioned = 0
        for r in reviews:
            hits = [s for s in sentences(r["en"]) if rx.search(s)]
            if not hits:
                continue
            mentioned += 1
            score = sum(topic_polarity(s, rx, r["rating"]) for s in hits)
            if score == 0:
                continue
            w = r.get("w", 1.0)
            bucket = "positive" if score > 0 else "negative"
            if score > 0:
                pos += 1
                wpos += w
            else:
                neg += 1
                wneg += w
            q = _sentence_quote(r, rx)
            quotes[bucket].append({"text": _quote(q), "rating": r["rating"], "platform": r["platform"],
                                   "helpful": r["helpful"]})
        for b in quotes:
            quotes[b] = sorted(quotes[b], key=lambda q: (-q["helpful"], len(q["text"])))[:3]
        if pos + neg < 3:
            continue
        out.append({"key": key, "label": label, "mentions": mentioned, "positive": pos, "negative": neg,
                    "positive_share": round(wpos / (wpos + wneg), 3), "quotes": quotes})
    return sorted(out, key=lambda a: -a["mentions"])


def _sentence_quote(r: dict, rx: re.Pattern) -> str:
    """The buyer's own words that matched (original words when possible),
    only the part of the sentence about the topic."""
    for s in sentences(r["text"]):
        if rx.search(s):
            return about(s, rx)
    for s in sentences(r["en"]):
        if rx.search(s):
            return s
    return r["text"]


# ─── 4. Specific problems ─────────────────────────────────────────────
# (key, label, severity, categories or None for all, patterns)
# severity "high": a defect that makes the product unusable or unsafe.
PROBLEMS: list[tuple[str, str, str, set | None, list[str]]] = [
    ("one_side", "One side stopped working", "high", {"audio"}, [
        r"(one|left|right) (side|ear ?bud|bud|ear ?phone|speaker)\w* (is |was )?(not working|stopped|dead|no sound)",
        r"sound (only|coming) (in|from) one (side|ear)", r"only one (side|bud|ear ?bud) (works|is working)"]),
    ("stopped_working", "Stopped working", "high", None, [
        r"stopped working", r"not working", r"doesn'?t work", r"does not work", r"did ?n'?t work", r"dead", r"died",
        r"stopped (charging|turning on)", r"not turning on", r"won'?t turn on", r"band ho gaya", r"kaam nahi", r"chalna band"]),
    ("charging_fault", "Charging problems", "high", {"audio", "phone", "laptop", "wearable", "appliance"}, [
        r"not charging", r"doesn'?t charge", r"won'?t charge", r"charging (issues?|problems?)",
        r"charging port (issues?|problems?|not working|damaged|broken|loose)", r"stopped charging",
        r"case (is )?not charging"]),
    ("battery_drain", "Battery drains fast", "medium", {"audio", "phone", "laptop", "wearable"}, [
        r"battery (drain\w*|dies|died quickly)", r"battery (backup )?(is |was )?(very )?(poor|bad|worst|low|weak|not good)",
        r"poor battery", r"bad battery", r"battery doesn'?t last"]),
    ("overheating", "Overheating", "high", {"phone", "laptop", "appliance", "wearable", "audio"}, [
        r"over ?heat\w*", r"heat(s|ing)? (up )?(a lot|too much|very much|quickly|issue|problem)", r"gets? (very |too )?hot",
        r"heating (issue|problem)", r"bahut garam"]),
    ("connection_drop", "Connection keeps dropping", "medium", {"audio", "wearable", "phone"}, [
        r"disconnect\w*", r"connection (drop\w*|issue|problem)", r"pairing (issue|problem)", r"keeps? (dis)?connecting",
        r"not connecting", r"won'?t connect", r"bluetooth (issue|problem)"]),
    ("mic_bad", "Poor mic on calls", "medium", {"audio", "wearable", "phone"}, [
        r"mic (is |was )?(not working|bad|poor|worst|useless|not good|not clear)", r"(other|other person|people) can'?t hear",
        r"voice (is )?(not clear|breaking|muffled)", r"poor mic", r"bad mic", r"worst mic"]),
    ("damaged", "Arrived damaged", "high", None, [
        r"(received|got|came|delivered|arrived) (a )?(broken|damaged|cracked)", r"damaged (product|item|piece|box)",
        r"broken (product|item|piece) (received|delivered)", r"product (is |was )?damaged"]),
    ("wrong_item", "Wrong item sent", "medium", None, [
        r"wrong (product|item|colou?r|size|model)", r"different product", r"not the same product", r"sent (me )?(a )?different",
        r"received (a )?different"]),
    ("fake_used", "Fake or used product", "high", None, [
        r"\bfake\b", r"duplicate product", r"first copy", r"used product", r"refurbished", r"already used",
        r"seal (was |is )?(broken|open)", r"not (an )?original", r"not genuine"]),
    ("fade_shrink", "Colour fades or shrinks after washing", "medium", {"clothing", "footwear"}, [
        r"colou?r (fade\w*|bleed\w*|came off|comes off|run\w*)", r"fade\w* (after|in) (the )?(first |1st |one )?wash",
        r"shrunk", r"shrinks?", r"shrinkage"]),
    ("stitching", "Stitching comes apart", "medium", {"clothing", "footwear"}, [
        r"stitch\w* (came|coming|come|is|was|are|were)? ?(open|off|out|loose|apart|bad|poor)", r"threads? (coming|came) out",
        r"seams? (open|tore|torn)"]),
    ("sole", "Sole comes off or breaks", "high", {"footwear"}, [
        r"sole (came|comes|coming|got)? ?(off|out|apart|detached|separated|broke\w*|crack\w*)", r"glue (came|coming|comes) off",
        r"sole (is )?(broken|torn)"]),
    ("skin_reaction", "Skin reaction", "high", {"beauty", "clothing", "wearable"}, [
        r"rash\w*", r"allerg\w*", r"irritation", r"break ?outs?", r"(gave|giving|got|getting|caused) (me )?pimples?",
        r"burning sensation", r"itch\w*", r"red(ness)? (on|patches)"]),
    ("bad_smell", "Bad smell", "medium", {"beauty", "clothing", "footwear", "appliance"}, [
        r"bad smell", r"smells? (bad|weird|awful|terrible|like (plastic|chemical|burn\w*))", r"stinks?", r"burning smell",
        r"chemical smell", r"pungent"]),
    ("leak", "Leaking", "medium", {"beauty", "appliance"}, [r"leak\w*", r"spill\w* (in|inside) (the )?(box|package)"]),
    ("return_refund", "Trouble with return or refund", "low", None, [
        r"return (was |is )?(not|never) (accepted|picked|approved)", r"return (rejected|denied|request rejected)",
        r"refund (not|never) (received|given|processed)", r"no return", r"not returnable", r"didn'?t get (my )?refund"]),
]
_PROB_RE = [(k, lbl, sev, cats, re.compile(r"\b(" + "|".join(ps) + r")", re.I)) for k, lbl, sev, cats, ps in PROBLEMS]
# "no heating issue", "didn't face any disconnect", "not a fake": not complaints.
_NEGATED = re.compile(r"\b(no|never|without|zero|any|nor|not a|isn'?t a|not at all)\b\W+(\w+\W+){0,2}$", re.I)
_POSITIVE_FRAME = re.compile(r"\b(no|not any|never had|never faced|without|zero)\s+(\w+\s+){0,2}(issues?|problems?)\b", re.I)


def _mentions(rx: re.Pattern, text: str) -> str | None:
    """The matched words, unless the buyer is saying it did NOT happen."""
    for m in rx.finditer(text):
        before = text[max(0, m.start() - 40):m.start()]
        if _NEGATED.search(before) and not m.group(0).lower().startswith(("not ", "no ")):
            continue
        after = text[m.end():m.end() + 25]
        if re.match(r"\W*(issues?|problems?)\b", after) and _POSITIVE_FRAME.search(before + m.group(0) + after):
            continue
        return m.group(0)
    return None


def problems(reviews: list[dict], category: str) -> list[dict]:
    """Specific faults buyers report, with the balanced share of buyers.

    Only counted when the review is unhappy about it: a 4-5 star review
    has to say so in clearly negative words (e.g. "stopped working after a
    month" in a 4★ review still counts).
    """
    out = []
    one_side: set[int] = set()  # "one side not working" isn't also "stopped working"
    for key, label, sev, cats, rx in _PROB_RE:
        if cats is not None and category not in cats and category != "general":
            continue
        flags, hits = [], []
        for i, r in enumerate(reviews):
            hit = None
            if key == "stopped_working" and i in one_side:
                flags.append(False)
                continue
            for s in sentences(r["en"]):
                if _mentions(rx, s) and (r["rating"] <= 3 or _sentence_polarity(s, r["rating"]) < 0
                                         or key in {"stopped_working", "damaged", "fake_used", "skin_reaction", "one_side"}
                                         and r["rating"] <= 4):
                    hit = s
                    break
            flags.append(bool(hit))
            if hit:
                hits.append((r, hit))
                if key == "one_side":
                    one_side.add(i)
        if not hits:
            continue
        share = wshare(flags, reviews)
        ex = sorted(hits, key=lambda h: (-h[0]["helpful"], h[0]["rating"], -len(h[1])))[:3]
        out.append({"key": key, "label": label, "severity": sev, "count": len(hits), "share": round(share, 3),
                    "examples": [{"text": _quote(_sentence_quote(r, rx)), "rating": r["rating"], "platform": r["platform"]}
                                 for r, _ in ex]})
    sev_rank = {"high": 0, "medium": 1, "low": 2}
    out.sort(key=lambda p: (-p["share"], sev_rank[p["severity"]]))
    return out
