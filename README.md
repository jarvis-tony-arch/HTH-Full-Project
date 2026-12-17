# HTH: Honest reviews before you buy

**Share a product from Amazon, Flipkart or Myntra and get a plain-words verdict built from its real reviews, checked across shops.**

![Flutter](https://img.shields.io/badge/Flutter-Android-02569B?logo=flutter&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

## The problem

Indian shopping sites show thousands of star ratings, but the stars often hide the truth: one-line paid praise, copy-pasted reviews, "not like the photo" complaints buried on page 20, and the same product rated very differently on each shop. HTH reads the reviews for you on your own device, checks the same product on other shops, and tells you in one sentence whether it's a good buy. It also tells you why, and how sure it is.

## Key features

- **Review verdict.** "Good buy" or "Think twice" with a confidence level. Every deduction becomes a plain reason, backed by real review excerpts. Below 15 reviews there is no verdict.
- **Fake and paid review signs.** Near-copy reviews (TF-IDF cosine), rewarded reviews ("got it free", "seller asked for 5 stars"), bursts of 4-5★ reviews, one-line praise, and stars that contradict the text. These are shown as *signs, not proof*. A single review is never called fake.
- **Cross-shop matching.** Finds the same product on Amazon, Flipkart, Myntra, AJIO, Nykaa and Croma. Look-alike brands, accessories and different versions are rejected, and unsure matches ask "Is this the same product?"
- **Price check.** "Should you buy now?", judged against HTH's own price history (median usual price, lowest seen, steady or rising).
- **Ask about the product.** Questions like "is the battery good for gaming?" are answered only from this product's reviews, with the reviews behind the answer. When too few buyers mention something, HTH says so instead of guessing.
- **Watch alerts.** Watch a product and get an Android notification on a price drop of 5% or more, or when new reviews show a serious fault.
- **Hinglish support.** A rule-based Hinglish → English normaliser, plus Hinglish opinion words (*bakwas*, *badhiya*, *paisa vasool*) in the sentiment lexicon.
- **Complaint and escalation helper.** "Got a problem after buying?" turns a messy Hinglish message into one card per issue. Each card shows your rights (Consumer Protection E-Commerce Rules, DGCA CAR, IRCTC refund rules), the next step, a drafted complaint email, and the escalation ladder up to the National Consumer Helpline and e-Daakhil.

Reviews are read **on the user's device**, through the page their own browser session loads. The server never fetches shop pages. Sign-in pages and "are you human" checks are handed to the user and are never filled in or solved.

## Web dashboard

**HTH Insights**, the web dashboard: **https://hth-insights.web.app**. You can
[try the demo](https://hth-insights.web.app/demo) with no account.

Your saved checks on a bigger screen: verdicts, a price-history chart, what buyers say per topic,
"Ask about this product", review trust, YouTube opinions and your watchlist.
- **Built with:** Angular 22 (strict TypeScript, signals, zoneless), Angular Material and Chart.js.
- **Tested with:** 136 unit tests and Playwright end-to-end tests.
- **Deployed:** to Firebase Hosting by GitHub Actions after every check passes.

Details, screenshots and design decisions: [dashboard/README.md](dashboard/README.md).

[![HTH Insights demo: product, verdict and reasons](dashboard/docs/images/demo-overview.png)](https://hth-insights.web.app/demo)

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        A[Flutter Android app<br/>Share → HTH<br/>reads reviews on the phone]
        X[Chrome extension<br/>side panel on the shop page]
        W[Website<br/>account, history, watching, downloads]
        I[Web dashboard<br/>Angular · Firebase Hosting]
    end

    subgraph Render
        B[FastAPI backend<br/>Python 3.11]
        N[NLP services<br/>VADER + Hinglish lexicon<br/>aspects · trust · matching · Q&A]
    end

    D[(Neon PostgreSQL<br/>accounts · checks · prices · watches)]
    Y[YouTube Data API]

    A -->|reviews + product data| B
    X -->|reviews + product data| B
    W --> B
    I --> B
    B --> N
    B --> D
    B -->|independent opinions| Y
```

The app, the extension, the website and the web dashboard share one HTH account and one result screen. `web-shared/` holds the code shared by the extension and the website. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full flow.

## Tech stack

| Layer | Technology |
|---|---|
| Mobile app | Flutter (Dart), Android, WebView-based on-device reader, WorkManager for background watch checks |
| Browser extension | Chrome Manifest V3, side panel, background-tab reader |
| Website | Plain HTML, CSS and JavaScript (ES modules), no build step |
| Web dashboard | Angular 22 (TypeScript strict, signals, zoneless), Angular Material, Chart.js via ng2-charts, Firebase Hosting |
| Backend | FastAPI, Pydantic, SQLAlchemy, Uvicorn, deployed on Render |
| Database | PostgreSQL on Neon |
| NLP / ML | vaderSentiment, scikit-learn (TF-IDF), NLTK, spaCy, langdetect, deep-translator |
| Testing | pytest (backend), flutter_test (app), `node --test` (shared web code), Vitest + Playwright (dashboard) |
| Monitoring | UptimeRobot keeps the free Render instance awake |

## NLP techniques

| Technique | Used for |
|---|---|
| **VADER + Hinglish lexicon** | Sentence sentiment, with Hinglish opinion words added and a Hinglish → English normaliser run first |
| **Aspect-based sentiment** | 8 aspect lexicons (incl. Hinglish). Sentences are split on punctuation and "but/lekin", scored with VADER per clause, and the star rating breaks ties for neutral sentences |
| **TF-IDF** | 1-2 gram cosine to find near-copy reviews. Character 3-5-gram cosine for product title matching |
| **Product matching** | Brand match, look-alike brand detection (SequenceMatcher), model-code normalisation ("Airdopes141" = "Airdopes 141"), version and storage conflicts, spec agreement (GB, W, mAh) |
| **Retrieval Q&A** | Topic detection with stemming, retrieval of matching sentences, stance per review, star-balanced share |
| **Explainable verdict** | Weighted score from stars, complaints, trust, aspects and trend. Each deduction is shown as a reason |

**Why no PyTorch on the server?** The backend runs on Render's free tier, which has limited memory and sleeps when idle. Transformer models are too heavy to load there and too slow to cold-start. Everything above is regex, lexicons, VADER and scikit-learn. Every result can be explained, and every number traces back to specific reviews.

## Evaluation

All on real collected data. Re-run on 2026-12-06 (source: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

| What | Data | Result |
|---|---|---|
| Backend unit tests | analyser, matcher, price, trust, Q&A, watchlist | **229 tests pass** |
| Review sentiment | 250 real reviews, star rating as label | **macro-F1 0.906** (positive F1 0.979, negative F1 0.833). Always-positive baseline: 0.487 |
| Product matching, held-out set | 37 real title pairs, 7 unseen products | **precision 1.00, recall 0.75** after recall fixes (blind run: precision 1.00, recall 0.25). Baselines: TF-IDF cosine precision 1.00 / recall 0.13. SequenceMatcher precision 0.38 / recall 0.38 |
| Product matching, tuning set | 46 real title pairs, 9 products | precision 1.00, recall 1.00 (rules were tuned on this set) |
| Review trust: one-line praise | held-out, 7 new products, blind | **35/36 flags correct (97%)** |
| Ask about the product | held-out, 41 questions, 117 counted reviews | **90%** of counted reviews are on topic, praise/complaint label right **91%** |
| Ask: answer rate | held-out, 41 questions | 13 answered, 21 "too few buyers mention this", 7 "buyers don't talk about this" |

Honest notes: the Ask and trust labels were made by an AI assistant and still need a human re-label. Aspect and "not as shown" accuracy is **not measured yet** (needs human labels). A transformer baseline was not done.

## Run it locally (Windows, PowerShell)

### Backend

```powershell
cd backend
py -3.11 -m venv venv
venv\Scripts\pip install -r requirements.txt -r requirements-dev.txt
venv\Scripts\python -m spacy download en_core_web_sm
```

Create `backend/.env` (never commit it):

```
DATABASE_URL=postgresql://user:password@host/dbname
AUTH_SECRET=any-long-random-string
YOUTUBE_API_KEY=optional
```

```powershell
venv\Scripts\uvicorn main:app --reload
```

Open http://127.0.0.1:8000/docs. Run the tests and the evaluation:

```powershell
venv\Scripts\python -m pytest tests -q
venv\Scripts\python -m eval.evaluate
```

### Flutter app

Needs the Flutter SDK and JDK 17 (Android Studio's bundled `jbr`).

```powershell
cd mobile
flutter pub get
flutter run
```

To point the emulator at a local backend instead of Render:

```powershell
flutter run --dart-define=API_URL=http://10.0.2.2:8000
```

### Chrome extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension/` folder.
3. Open a product on Amazon, Flipkart, Myntra or AJIO and click **Check with HTH**.

After editing `web-shared/` run `node web-shared/sync.mjs` to copy the shared files into the extension and website.

### Website

```powershell
py -3.11 -m http.server 5173 --directory website
```

Open http://localhost:5173.

### Web dashboard

Needs Node 24 LTS. From `dashboard/`:

```powershell
npm install
```

```powershell
npm run start:live
```

Open http://localhost:4200 (it uses the live backend). More in [dashboard/README.md](dashboard/README.md).

## Project structure

```
HTH-Full-Project/
├── backend/                FastAPI server
│   ├── main.py             entry point
│   ├── app/
│   │   ├── routes/         analyze, reviews, watch, auth, resolve, tickets
│   │   ├── services/       review_analyzer, product_matcher, review_qa,
│   │   │                   price_service, watch_service, nlp_service, ...
│   │   └── data/           review_selectors.json, knowledge_base.json
│   ├── tests/              pytest suite + real test data
│   └── eval/               evaluation scripts, labelled dev/test sets
├── mobile/                 Flutter Android app
│   ├── lib/features/       reviews, resolve, account, home, intro
│   ├── assets/             extract.js, selectors, demo data
│   └── test/               widget tests
├── extension/              Chrome extension (side panel)
├── website/                landing page, account, history, downloads
├── dashboard/              HTH Insights web dashboard (Angular)
├── web-shared/             code shared by the extension and the website
└── docs/                   ARCHITECTURE.md, DEMO_SCRIPT.md
```

## Screenshots

| Share → HTH | Waiting screen | Verdict |
|---|---|---|
| ![Share](docs/screenshots/share.png) | ![Waiting](docs/screenshots/waiting.png) | ![Verdict](docs/screenshots/verdict.png) |

| Ask about the product | Price check | Complaint helper |
|---|---|---|
| ![Ask](docs/screenshots/ask.png) | ![Price](docs/screenshots/price.png) | ![Complaint](docs/screenshots/complaint.png) |

| Chrome extension | Website |
|---|---|
| ![Extension](docs/screenshots/extension.png) | ![Website](docs/screenshots/website.png) |

## Live backend

- API: https://hth-backend-5q9g.onrender.com
- Interactive API docs: https://hth-backend-5q9g.onrender.com/docs

The backend is on Render's free tier, so the first request after a quiet spell can take 30-60 seconds.

## Downloads

Get the Android app (`HTH.apk`) and the Chrome extension (`HTH-extension.zip`) from the [latest release](https://github.com/jarvis-tony-arch/HTH-Full-Project/releases/latest).

## Known limits

- Amazon's full review pages need sign-in. Without it only the ~8 reviews on the product page are read.
- AJIO, Nykaa and Croma listings are matched (rating and price) but their reviews aren't read yet. For AJIO products with few written reviews, HTH gives a ratings-based verdict and says so.
- Price history starts empty. HTH only judges prices it has seen itself.
- Shop layouts change. Selectors live in `review_selectors.json` and are served by the backend, so they can be fixed without a new APK.
- Android may delay background watch checks (battery saver).
- Live pages and free-text reviews can't be 100% accurate. The aim is that every uncertain case is shown as uncertain.

## License

[MIT](LICENSE)

## Author

**Surya Shah**: B.Tech project

- LinkedIn: [linkedin.com/in/surya-shah1224](https://www.linkedin.com/in/surya-shah1224)
- Email: [suryashahshah114@gmail.com](mailto:suryashahshah114@gmail.com)
