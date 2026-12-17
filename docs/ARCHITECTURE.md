# HTH review analyser: architecture

## Flow

```mermaid
flowchart TD
    A[Shopping app: Share → HTH] --> B[link_parser.dart<br/>extract URL, expand short link,<br/>ASIN / Flipkart pid / Myntra style ID]
    B --> C[On the phone: hidden web view<br/>PageReader + extract.js]
    S[(GET /review-selectors<br/>bundled fallback)] --> C
    C -->|sign-in or check page| U[Shown to the user<br/>"Sign in yourself, or Skip"]
    U --> C
    C --> D[Product identity + reviews<br/>shared shop]
    D --> E[Search other shops on the phone<br/>Amazon · Flipkart · Myntra · AJIO · Nykaa · Croma]
    E --> F[POST /match-products<br/>entity resolution + reasons]
    F -->|match| G[Read reviews on matched listing]
    F -->|possible| Q[Ask: 'Is this the same product?']
    Q -->|yes| G
    D --> H[POST /independent-opinions<br/>YouTube Data API]
    D & G & H --> I[POST /analyze-reviews]
    I --> P[(price_observations<br/>HTH's own price history)]
    I --> R[Result screen<br/>verdict · price check · problems · photo meter · details · ask · trust · shops · trend · size · why]
    R --> L[(History on the phone + account)]
    R -->|Ask a question| QA[POST /ask-reviews<br/>answered from the result's own reviews]
    R -->|Share| SC[Verdict picture 1080×1350<br/>drawn on the phone]
    R -->|Watch| W[(Watchlist: phone + account)]
    W -->|WorkManager, ~twice a day,<br/>network + battery not low| WC[Re-read product page + newest reviews<br/>on the phone]
    WC --> WK[POST /watch-check<br/>price drop? new serious complaints?]
    WK --> N[Android notification]
```

Reviews are read **on the user's phone**, through the page the user's own browser session loads. The Render server never fetches shop pages. Sign-in pages and "are you human" checks are detected and handed to the user; the app never types into them, clicks them or solves them.

## Where things live

| Part | File |
|---|---|
| Share target, link parsing | `mobile/lib/features/reviews/share_listener.dart`, `link_parser.dart` |
| On-device reading | `page_reader.dart` (web view + JS channel), `mobile/assets/extract.js`, `collector.dart` |
| Selectors (fixable without a new APK) | `backend/app/data/review_selectors.json` → `GET /review-selectors`, copy in `mobile/assets/` |
| Cross-shop search + orchestration | `cross_platform.dart`, `analysis_job.dart` |
| Screens | `review_home.dart`, `analyse_screen.dart`, `result_screen.dart`, `settings_sheet.dart`, `rtheme.dart` |
| Product matching | `backend/app/services/product_matcher.py` → `POST /match-products` |
| YouTube | `backend/app/services/opinions_service.py` → `POST /independent-opinions` |
| Review analysis | `backend/app/services/review_analyzer.py` → `POST /analyze-reviews` |
| Product type, finer details, specific problems, star balancing | `backend/app/services/review_insights.py` |
| Price check ("Should you buy now?") | `backend/app/services/price_service.py`, `product_keys.py`; table `price_observations`; app `price_card.dart` |
| Price history (dashboard) | `backend/app/routes/products.py` → `GET /products/price-history?url=` and `GET /products/{key}/price-history` (signed in, read-only) |
| Allowed browser origins (CORS) | `backend/app/cors.py`: local dev ports plus the `CORS_ORIGINS` environment variable |
| Ask about this product | `backend/app/services/review_qa.py` → `POST /ask-reviews`; app `ask_card.dart` |
| Verdict picture | `mobile/lib/features/reviews/share_card.dart` |
| Watchlist and alerts | `backend/app/routes/watch.py`, `services/watch_service.py` (table `watches`); app `watch_store.dart`, `watch_runner.dart`, `watch_ui.dart` |
| Tests / evaluation / demo data | `backend/tests/`, `backend/eval/evaluate.py`, `backend/eval/build_demo.py`, `mobile/test/` |

The original `/analyze`, `/tickets`, `/resolve` and `/sections` endpoints are unchanged; the complaint helper is reached from "Got a problem after buying?" on Home.

## NLP techniques used

| Step | Technique | Where |
|---|---|---|
| Link understanding | Regex URL extraction, HTTP redirect following, URL pattern rules per shop | `link_parser.dart` |
| Review extraction | DOM selectors; text-sequence parsing for obfuscated pages (Flipkart); JSON-LD product data | `extract.js` |
| Cleaning | Boilerplate removal, id/text dedupe, cross-shop duplicate detection, relative date parsing ("3 days ago", "Mar, 2024") | `clean_reviews`, `parse_review_date` |
| Hinglish | Reused rule-based Hinglish → English normaliser + Hinglish opinion words added to the VADER lexicon (bakwas, badhiya, paisa vasool…) | `nlp_service.normalize_hinglish`, `review_analyzer._vader` |
| Aspect-based sentiment | 8 aspect keyword lexicons (incl. Hinglish), sentence split on punctuation and "but/lekin", VADER per sentence, star rating as tie-break for neutral sentences | `aspect_sentiment` |
| "Not as shown" | Pattern classifier for colour / size / material / looks / fake, with negation guards ("not fake") | `not_as_shown` |
| Review trust | Warning signs per review, each shown with the reviews behind it: TF-IDF (1-2 gram) cosine near-copies; rewarded reviews (free product, cashback, "seller asked for 5 stars", with negation guards such as "not a paid review"); bursts of 4-5★ reviews per shop against the product's normal pace (robust 10th-90th percentile period); one-line praise with no product detail; stars that go against every sentence. Shares use the shop's normal review order only. "Signs, not proof": a single review is never called fake | `trust_signals`, `incentivised`, `positive_burst` |
| Opinion per topic | Clause-level ("Bass is good, mic is bad"), complaint words with negation ("no heating" is praise), complaint phrases ("don't waste your money", "could've been better", "price is high"), resolved problems ("reduced my acne"), VADER, stars as tie-break. One function for aspects, details and questions, so they agree | `opinion_polarity`, `topic_polarity` |
| Ask about this product | Topic detection (product-type details, usage contexts like gym/gaming, faults, broad aspects, other words with stemming; Hinglish normalised), retrieval of matching sentences (all topics in one review), stance per review, star-balanced share, numbers buyers give ("6-8 hours"), sizing counts; under 5 opinions: no verdict, just the reviews; nothing found: says so and suggests topics | `review_qa.answer` |
| Price check | One price per product per day (IST), judgement only after 3 days spread over 7+, median "usual" price, lowest within 1%, below usual -5%, above usual +8%, steady within 2%, misread guard (4× off the usual) | `price_service.insight` |
| Ratings-based verdict and shop survey | Under 15 written reviews but 50+ star ratings with the star split: score from the shop's stars only, survey quality ("bad / very bad" beyond the 1-2★ share, so unhappy buyers aren't counted twice), never "Good buy" below 1,000 ratings; fit advice from the survey; photo, trust and trend sections hidden (5 reviews say nothing about them) | `shop_survey.py` |
| Watch alerts | Price drop ≥5% from the last price the user was told about; a serious fault in ≥2 new reviews and ≥2× the share when watching started (and ≥10%) | `watch_service` |
| Trend | Last 60 days vs older: average stars and per-aspect negative share | `trend` |
| Product matching | Brand match + look-alike brand detection (SequenceMatcher), model-code normalisation ("Airdopes141" = "Airdopes 141"), generation/series conflicts, spec agreement (GB, W, mAh…), TF-IDF char 3-5-gram cosine + token overlap | `product_matcher.py` |
| Cross-shop comparison | Per-shop listing rating vs sample, gap ≥ 0.7★ with likely reasons (fake complaints, weaker aspects), cheapest confirmed listing, YouTube sentiment vs shop sentiment | `cross_platform` |
| Verdict (XAI) | Weighted score from blended stars (shop histogram + sample), complaints, trust, aspects, trend; every deduction becomes a plain reason; real review excerpts as evidence | `star_basis`, `verdict`, `pick_quotes` |
| Confidence | Review count, number of shops, trust level, rating variance; below 15 reviews: no verdict | `confidence` |

No PyTorch or transformers on Render: everything above is regex, lexicons, VADER and scikit-learn.

## Evaluation (real data only)

Run from `backend/`: `venv\Scripts\python -m pytest tests -q` and `venv\Scripts\python -m eval.evaluate`. All numbers below were re-run on 2026-12-06 (commit 88bbc83) unless marked otherwise; the project report uses these.

| What | Data | Result |
|---|---|---|
| Unit tests per analyser function, matcher, source hygiene, price, trust, questions, watchlist | written test sentences + real data | 229 backend tests pass (re-run 2026-12-06); 58 app tests passed at their last run (not re-run on 2026-12-06) |
| Golden tests | 2 real products collected by the app (Myntra T-shirt 141 reviews, Flipkart earbuds 81) | verdicts, trust flag and size card as expected; every quote checked to be a real excerpt |
| Product matching, tuning set | 46 real Amazon/Flipkart title pairs, 9 products (`tests/data/match_pairs.json`): variants, storage, accessories, look-alike brands, bundles | before fixes: precision 0.78 (2 wrong merges); after: precision 1.00, recall 1.00 (rules were tuned on this set). Baselines on the same pairs: title TF-IDF cosine ≥ 0.5 precision 0.75 / recall 0.75 (2 wrong merges); SequenceMatcher ≥ 0.6 precision 0.70 / recall 0.88 (3 wrong merges) |
| Product matching, **held-out set** | 37 real pairs, 7 other products (`tests/data/match_pairs_holdout.json`) | **blind run: precision 1.00, recall 0.25** (no wrong merges, but 6 of 8 true matches were asked about instead of matched); after recall fixes: precision 1.00, recall 0.75 (no longer blind). Remaining misses are a laptop and a power bank whose titles lack a model number: the app asks "Is this the same product?" (scores 0.619 and 0.648, i.e. POSSIBLE). Baselines on the same pairs: title TF-IDF cosine ≥ 0.5 precision 1.00 / recall 0.13; SequenceMatcher ≥ 0.6 precision 0.38 / recall 0.38 (5 wrong merges); ≥ 0.7 precision 0.67 / recall 0.25 |
| Review sentiment | 250 real reviews with 1-2★ or 4-5★ from 3 products (238 positive, 12 negative), star rating as the label | positive F1 0.979, negative F1 0.833, macro-F1 0.906 (always-positive baseline: 0.487). Plain VADER scores exactly the same: none of these reviews is Hinglish, so the Hinglish additions never fire. Per product macro-F1: Flipkart earbuds 0.926, Flipkart mobile listing 0.893, Myntra T-shirt 0.822 |
| Aspects, "not as shown" | `eval/labelling_sheet.csv`: 264 real reviews with empty label columns (rewritten by each `eval.evaluate` run) | **not measured yet**: needs human labels. Fill it in, save as `eval/labels.csv`, re-run `eval.evaluate` |
| Transformer baseline | — | not done |
| Review trust signs (precision: is the flagged review really showing the sign?) | dev: 10 products; **held-out: 7 new products, measured blind** (`eval/dev`, `eval/test`) | one-line praise: dev 54/54, held-out 35/36 (97%). Stars vs words: dev 2/3, held-out 1/1. Copy-paste: held-out 0/4: all four were Amazon showing the same review twice (list + photo pop-up); fixed by normalising Amazon review ids when reading. Re-scoring the saved held-out payloads on 2026-12-06 still shows these 4 false flags, so confirm the fix on freshly collected pages. Rewarded reviews and bursts: no real cases in these 17 products, so only covered by unit tests (`test_review_trust.py`) |
| Ask about this product: every review HTH counted, hand-labelled | dev: 61 questions, 189 counted reviews; **held-out: 41 questions, 117 counted reviews** | **held-out, blind: 90% of counted reviews are about the question, praise/complaint label right 91%.** Re-run on 2026-12-06: held-out 105/117 = 90% and 96/105 = 91%; dev 170/189 = 90% and 152/170 = 89%. Earlier notes recorded held-out 95% / 95% and dev 97% / 96% after fixes; the re-run does not reproduce those, so use the re-run figures. Remaining misses: sarcasm, typos ("accept display" = "except"), neutral remarks |
| Ask: how often a question gets an answer | held-out, 41 questions over 7 products (~50 reviews each) | re-run 2026-12-06: answered 13, "too few buyers mention this" 21, "buyers don't talk about this" 7 (dev: 26 / 25 / 10 of 61): with ~50 reviews many specific questions can't be answered, and HTH says so instead of guessing |
| Price check, watch alerts, verdict picture | rules and UI | unit + widget tests (`test_price_service.py`, `test_watch.py`, `price_card_test.dart`, `watch_test.dart`, `share_card_test.dart`); checked on the emulator end to end, including a background check with HTH closed that sent a real "Price drop" notification |

The labels for the two rows above were made by Claude Code (the AI assistant that built these features) reading each review. For the report, have a person re-label `eval/test/qa_labels.csv` and `eval/test/trust_labels.csv` and compare. Run: `venv\Scripts\python -m eval.eval_new_features score test`.

## Fail-safe rules (no silent errors)

- A match is only merged when brand, model number, version (Pro/Plus/FE/Ultra/Lite…), storage/RAM and specs all agree. Accessories, spare parts, look-alike brands and different versions are rejected; bundles ("with AppleCare") and titles without a model number become "Is this the same product?".
- "Cheapest" is only shown when at least two shops have a price; equal prices are shown as "Same price".
- Only the shop you shared from may show you a sign-in page; matched shops never interrupt and say what they couldn't read.
- Pages are re-read until the review count stops changing; Flipkart pages are scrolled through first because cards are drawn lazily.
- Below 15 reviews there is no verdict; thin or mixed data lowers the stated confidence.
- Price check: no "good time to buy" until HTH has prices from 3 days over a week; a price 4× off the usual is treated as a misread and never triggers a drop alert. The verdict never waits on the database: if it's down, the price card says it's still learning.
- Ask: under 5 reviews with an opinion there is no "mostly positive/negative", only the reviews; a question about two things with no overlap says it answered about the main one.
- Watch: a missed or blocked page is skipped until the next run (never solved); one price drop notifies once.

## Known limits

- Amazon's full review pages need sign-in; without it only the ~8 product-page reviews are available.
- AJIO: most buyers rate instead of writing (a shirt: 119 ratings, 24 survey answers, 5 written reviews; AJIO's website shows no more written reviews than its page data holds). HTH reads all of them plus AJIO's buyer survey (fit, quality) and gives a **ratings-based verdict** that says so ("Only 5 written reviews, so this verdict comes from the star ratings of 119 buyers and the shop's buyer survey"). Below 50 ratings it still says there isn't enough to judge.
- Price history starts empty: HTH judges prices only from what it has seen itself (checks and watched products), so new products show "Price tracking has started".
- Android may delay background work (battery saver, some phone brands); HTH also checks watched products when it is opened.
- AJIO, Nykaa and Croma: listings are matched and their rating/price shown, but their reviews aren't read yet. Reliance Digital search is disabled (selectors couldn't be verified).
- Shop layouts change; fix `review_selectors.json` and bump `version` (no new APK needed).
- Flipkart pages are slow on the emulator (about 20 reviews in 50 s while another shop is read at the same time); the app keeps going with what it has and says so. Not yet measured on a real phone.
- 100% accuracy isn't possible for live pages and free-text reviews; the aim is that every uncertain case is shown as uncertain.
