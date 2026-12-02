"""Evaluation of review trust and "Ask about this product", on real reviews
the app collected on the phone. Nothing here is generated.

Two sets of products:
  dev   eval/data (+ tests/data): used while building. Mistakes found there
        were fixed, so its numbers after the fixes flatter HTH.
  test  eval/test_data: collected after those fixes and never used for
        tuning. These are the numbers to report.

There is no public labelled dataset of fake reviews from Indian shops, and no
ground truth for "is this review fake". So what is measured is whether each
thing HTH *shows* is right:

  Trust   per warning sign, of the reviews HTH flags, how many really show
          that sign (precision). Plus a keyword sweep for rewarded reviews
          HTH did NOT flag (misses), labelled the same way.
  Ask     for each question, every review HTH counted:
            - is it really about the topic?            (retrieval precision)
            - is HTH's praise/complaint label right?    (stance accuracy)

Step 1 writes the sheets, with empty label columns, into eval/<set>/:
    venv\\Scripts\\python -m eval.eval_new_features sheets test
Step 2: a person fills in the labels (y/n for trust and "about";
positive/negative/neutral for the true stance) and saves them as
trust_labels.csv and qa_labels.csv in that folder. Then:
    venv\\Scripts\\python -m eval.eval_new_features score test
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.services import review_analyzer as ra  # noqa: E402
from app.services import review_qa as qa  # noqa: E402

EVAL = ROOT / "eval"
SET = sys.argv[2] if len(sys.argv) > 2 else "test"
OUT = EVAL / SET
OUT.mkdir(exist_ok=True)
if SET == "dev":
    # The newest collection of each product (eval/data re-reads some test products).
    _by_name = {f.stem: f for f in sorted((ROOT / "tests" / "data").glob("*_*.json")) if not f.name.startswith("match_")}
    _by_name.update({f.stem: f for f in sorted((EVAL / "data").glob("*.json"))})
else:
    _by_name = {f.stem: f for f in sorted((EVAL / "test_data").glob("*.json"))}
FILES = [_by_name[k] for k in sorted(_by_name)]
PER_QUESTION = 5  # counted reviews labelled per question (spread evenly over the list)

# Questions people ask, per product type (the same list for every product
# of that type, written before looking at the answers).
QUESTIONS = {
    "audio": ["How is the sound quality?", "Is the bass good?", "How long does the battery last?",
              "Is the mic good for calls?", "Is it comfortable to wear?", "Does it disconnect?",
              "Is it worth the price?", "Does it stop working?"],
    "phone": ["How is the camera?", "Does it heat up?", "How is the battery life?", "Is it good for gaming?",
              "How is the display?", "Does it lag?", "Is it worth the price?"],
    "wearable": ["Is the step and heart rate tracking accurate?", "How long does the battery last?",
                 "How is the display?", "Is the strap comfortable?", "Are calls clear?", "Is it worth the price?"],
    "footwear": ["Are they comfortable?", "Does the size fit?", "How is the grip?", "Are they durable?",
                 "Is it worth the price?"],
    "beauty": ["Does it work?", "Does it cause breakouts or irritation?", "Is it good for oily skin?",
               "How is the texture?", "Is it worth the price?"],
    "appliance": ["Is it powerful?", "Is it noisy?", "How is the build quality?", "Is it easy to clean?",
                  "Is it worth the price?"],
    "clothing": ["Does it run small?", "Is the fabric good?", "Does the colour fade after washing?",
                 "Is it comfortable?", "Is it worth the price?"],
    "general": ["How is the quality?", "Is it worth the price?"],
}
_INCENTIVE_WORDS = re.compile(r"\b(free|cashback|cash back|gift|sponsor\w*|paid|in exchange|reward\w*|coupon|voucher|"
                              r"asked (me )?(to|for)|5 ?star rating)\b", re.I)


def load(f: Path):
    payload = json.loads(f.read_text(encoding="utf-8"))
    out = ra.analyze_reviews(payload)
    reviews, _ = ra.clean_reviews(payload.get("sources") or [], payload.get("collected_at"))
    return payload, out, reviews


def sheets():
    trust_rows, qa_rows, coverage = [], [], []
    for f in FILES:
        payload, out, reviews = load(f)
        name = f.stem
        t = out["trust"]
        flagged_texts = set()
        for s in t.get("signs", []):
            for e in s["examples"]:
                trust_rows.append({"product": name, "signal": s["signal"], "rating": e["rating"], "text": e["text"], "label": ""})
                flagged_texts.add(e["text"])
        # Possible misses: reviews mentioning rewards that HTH didn't flag.
        for r in reviews:
            q = ra._quote(r["text"], 220)
            if _INCENTIVE_WORDS.search(r["text"]) and not ra.incentivised(r["text"]) and q not in flagged_texts:
                trust_rows.append({"product": name, "signal": "incentive_missed?", "rating": r["rating"], "text": q, "label": ""})
        cat = out["category"]["key"]
        for question in QUESTIONS.get(cat, QUESTIONS["general"]):
            a = qa.answer(question, out["corpus"], cat, trace=True)
            coverage.append({"product": name, "category": cat, "question": question, "status": a["status"],
                             "headline": a["headline"], "mentions": a["mentions"], "answer": a["answer"]})
            trace = a.get("trace", [])
            step = max(1, len(trace) / PER_QUESTION)
            for row in [trace[int(i * step)] for i in range(min(PER_QUESTION, len(trace)))]:
                qa_rows.append({"product": name, "question": question, "topic": a["topic"], "rating": row["rating"],
                                "text": row["text"], "hth_stance": row["stance"], "about_topic": "", "true_stance": ""})
    _write(OUT / "trust_sheet.csv", trust_rows)
    print(f"[{SET}] sheets in {OUT}")
    _write(OUT / "qa_sheet.csv", qa_rows)
    _write(OUT / "qa_coverage.csv", coverage)
    print(f"{len(FILES)} products: {len(trust_rows)} trust rows, {len(qa_rows)} counted reviews, {len(coverage)} questions")


def _write(path: Path, rows: list[dict]):
    if not rows:
        return
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def _read(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def score():
    print(f"[{SET}] {len(FILES)} products")
    trust = [r for r in _read(OUT / "trust_labels.csv") or _read(OUT / "trust_labels_dev.csv") if r["label"].strip()]
    if trust:
        print("Review trust: is the flagged review really showing the sign?")
        by = defaultdict(Counter)
        for r in trust:
            by[r["signal"]][r["label"].strip().lower()[:1]] += 1
        for sig, c in sorted(by.items()):
            n = c["y"] + c["n"]
            if sig == "incentive_missed?":
                print(f"  rewarded reviews HTH missed: {c['y']} of {n} keyword matches")
            else:
                print(f"  {sig:10s} precision {c['y']}/{n} = {c['y'] / n:.0%}" if n else f"  {sig}: no labels")
    rows = [r for r in _read(OUT / "qa_labels.csv") or _read(OUT / "qa_labels_dev.csv") if r["about_topic"].strip()]
    if rows:
        about = [r for r in rows if r["about_topic"].strip().lower().startswith("y")]
        print("\nAsk about the product (every review HTH counted):")
        print(f"  about the topic (retrieval precision): {len(about)}/{len(rows)} = {len(about) / len(rows):.0%}")
        judged = [r for r in about if r["true_stance"].strip()]
        right = [r for r in judged if r["true_stance"].strip().lower() == r["hth_stance"]]
        print(f"  praise/complaint label right (stance accuracy): {len(right)}/{len(judged)} = {len(right) / len(judged):.0%}")
        conf = Counter((r["hth_stance"], r["true_stance"].strip().lower()) for r in judged)
        print("  confusion (HTH -> true):", dict(conf))
    cov = _read(OUT / "qa_coverage.csv") or _read(OUT / "qa_coverage_dev.csv")
    if cov:
        c = Counter(r["status"] for r in cov)
        print(f"\nQuestions: {len(cov)} asked; answered {c['answer']}, too few mentions {c['few']}, "
              f"not mentioned {c['none']}, unclear {c['unclear']}")


if __name__ == "__main__":
    {"sheets": sheets, "score": score}[sys.argv[1] if len(sys.argv) > 1 else "sheets"]()
