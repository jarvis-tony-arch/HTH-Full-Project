# HTH Insights: Phase 0 discovery

Written from reading `backend/main.py`, `backend/app/routes/*`, `backend/app/schemas.py`,
`backend/app/models.py`, `backend/app/services/{auth_service,price_service,product_keys,review_qa,opinions_service}.py`,
`website/app.js`, `website/demo-result.json`, `web-shared/api.js`, `extension/manifest.json` and
`extension/sidepanel.js`. Nothing below is assumed; each shape is copied from the code or from the real
demo result.

Base URL: `https://hth-backend-5q9g.onrender.com` (production) and `http://127.0.0.1:8000` (local).

## 1. Endpoints the dashboard will use

All bodies are JSON. Errors are FastAPI's `{"detail": string}`. Pydantic validation errors (422) have
`{"detail": [{loc, msg, type}]}` instead, so the error handler must accept both.

### Accounts (`routes/auth.py`)

| Call | Auth | Request | Response | Errors |
|---|---|---|---|---|
| `POST /auth/signup` | none | `{name, email, password}` | `AuthResponse` | 422 with a plain message (rules below), 409 "An account with this email already exists. Please sign in." |
| `POST /auth/login` | none | `{email, password}` | `AuthResponse` | 401 "Email or password is wrong" (same message for an unknown email) |
| `GET /auth/me` | Bearer | none | `UserOut` | 401 "Please sign in again" |
| `GET /me/checks` | Bearer | none | `SavedCheckOut[]`, newest first, at most 200 | 401 |
| `DELETE /me/checks/{key}` | Bearer | none | `{"deleted": true}` (also when the key didn't exist) | 401 |
| `GET /me/watch` | Bearer | none | `WatchOut[]`, newest first, at most 20 | 401 |
| `DELETE /me/watch/{key}` | Bearer | none | `{"deleted": true}` | 401 |

`PUT /me/checks` and `PUT /me/watch` exist, but the dashboard doesn't need them: checks are created by the
app and the extension, never by the dashboard.

Signup rules (`auth_service.problem_with_signup`), mirrored by the form validators:
- name: required after trimming, at most 60 characters
- email: trimmed and lowercased, matches `^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$`
- password: 8 to 200 characters, no other rules

The token is `<base64 payload>.<HMAC signature>` and expires after **60 days**. The client never needs to
read it.

```ts
interface UserOut { id: number; name: string; email: string }
interface AuthResponse { token: string; user: UserOut }

interface SavedCheckOut {
  key: string;            // the client's own id; its format differs between app and extension
  title: string;
  platform: string;       // "amazon" | "flipkart" | "myntra" | "ajio" | ...
  verdict_label: string;  // e.g. "Good buy", "Think twice", "Avoid", "Not enough reviews"
  verdict_color: string;
  demo: boolean;
  checked_at: string;     // ISO datetime, no timezone (UTC)
  result: AnalysisResult; // the full /analyze-reviews response, see section 2
}

interface WatchOut {
  key: string;            // "platform:id", e.g. "flipkart:ACCHGG7NBBMK5GGJ"
  url: string; title: string; platform: string; image: string;
  category: string;       // "general" by default
  start_price: number | null;
  baseline: Record<string, number>;
  created_at: string;
}
```

### Review analyser (`routes/reviews.py`), no sign-in needed

| Call | Request | Response |
|---|---|---|
| `POST /ask-reviews` | `{question: string (1-200 chars), corpus: CorpusItem[] (max 600), category: string}` | `AskReviewsResponse` |
| `POST /search-query` | the saved `result.product` | `{query: string}` (brand + model words) |
| `POST /independent-opinions` | `{query: string}` | `OpinionsResponse` |

```ts
interface AskReviewsResponse {
  question: string;
  status: 'answer' | 'few' | 'none' | 'unclear';
  topic: string;
  headline: string;        // "Too few buyers mention this", "Buyers don't talk about this", ...
  answer: string;
  mentions: number; total: number;
  positive_share: number | null;
  positive: number; negative: number; neutral: number;
  figures: Record<string, unknown> | null;   // numbers buyers give, e.g. "6-8 hours"
  sizing: Record<string, unknown> | null;
  quotes: { positive?: Quote[]; negative?: Quote[]; all?: Quote[] };
  note: string;
  suggestions: string[];   // topics to try instead
  basis: string;           // "HTH only counts and quotes what buyers wrote. It doesn't guess."
}

interface OpinionsResponse {
  query: string;
  youtube: { configured: boolean; items: OpinionItem[]; error?: string | null };
}
interface OpinionItem {
  source: string; title: string; text: string; channel: string;
  published: string; url: string; comments: string[];
}
```

Real example (demo product, "how is the battery"): `status: "few"`, `mentions: 1`, `total: 74`,
`headline: "Too few buyers mention this"`, with `suggestions: ["Value for money", "Sound quality", ...]`.

## 2. The saved analysis (`SavedCheckOut.result`)

`AnalyzeReviewsResponse` types most fields as `Dict[str, Any]`, so the precise shapes come from the real
demo result (`website/demo-result.json`) and the services that build them. Fields the dashboard uses:

```ts
interface AnalysisResult {
  product: { title: string; brand: string; platform: string; url: string; image: string;
             price: number | null; rating: number | null; rating_count: number | null };
  reviews_analysed: number;
  verdict: { label: string; color: string; score: number; sentence: string; reasons: string[] };
  confidence: { level: 'low' | 'medium' | 'high' | string; text: string; reasons: string[] };
  aspects: Record<string, Aspect>;          // quality, size_fit, value, durability, delivery, ...
  trust: {
    score: number; level: string; checked: number;
    suspicious_count: number; suspicious_share: number;
    flags: { signal: string; severity: string; text: string }[];
    signs: { signal: string; label: string; explain: string; strong: boolean;
             count: number; share: number; examples: Quote[] }[];
  };
  price?: PriceInsight | null;              // missing on older saved checks
  corpus?: CorpusItem[];                    // needed by Ask; missing on older saved checks
  category?: { key: string; label: string } | null;
  cross_platform: { shops: Shop[]; independent?: IndependentOpinions };
  quotes: (Quote & { sentiment: string })[];
  // also: stats, not_as_shown, trend, size_advice, details, problems, sampling, survey
}

interface Aspect {
  label: string; mentions: number; positive: number; negative: number;
  positive_share: number | null;            // null when too few mentions
  quotes: { positive: Quote[]; negative: Quote[] };
}
interface Quote { text: string; rating: number; platform: string; helpful?: number }
interface CorpusItem { t: string; r: number; p: string; w: number }   // text, stars, platform, weight

interface PriceInsight {
  current: number | null; platform: string;
  status: 'unknown' | 'collecting' | 'unsure' | 'stable' | 'lowest' | 'below_usual' | 'above_usual' | 'usual';
  advice: 'good_time' | 'fair' | 'wait' | null;
  headline: string; detail: string;
  lowest: { price: number; date: string } | null;
  typical: number | null;                   // median of daily lows; null until enough data
  highest: number | null;
  days_seen: number; since: string | null;
  history: { date: string; price: number }[];   // daily lows (IST) up to the time of the check
  elsewhere: { platform: string; label: string; price: number; saving: number; url: string } | null;
  note: string;
}
```

During Phase 2 these become TypeScript interfaces in `dashboard/src/app/models/`. They're written by
hand, because the `Dict[str, Any]` fields mean generated OpenAPI types would just be `{[k: string]: unknown}`.
The plain account and Ask schemas could be generated, but generating only half of them adds a tool and
saves little. I'll explain this in DESIGN.md.

## 3. Gaps and findings

1. **No price-history read endpoint** (as the spec says). Prices are in `price_observations`
   (`product_key`, `platform`, `price`, `source`, `observed_at`), and `price_service.py` already has
   `history()`, `daily_lows()` and the median and lowest rules to reuse.
2. **A saved check's `key` is not the price `product_key`.** The app saves its own id and the extension
   saves another. Price history is keyed `platform:id` (e.g. `flipkart:ACCHGG7NBBMK5GGJ`), derived from the
   product URL by `product_keys.product_key()`. The dashboard has `result.product.url`, not the
   `platform:id` key. Copying the URL rules into TypeScript would mean two copies that can drift apart.
   **Proposal:** the endpoint works the key out on the server (see Phase 4 below).
3. **The saved result already holds a price snapshot.** `result.price.history` is the daily-lows series *up
   to the moment of the check*. Demo mode charts it, and it's the fallback when the live endpoint fails.
4. **The saved result already holds YouTube opinions** (`result.cross_platform.independent.sources[]`, with
   titles, channels and links collected at check time). Each live `/independent-opinions` call costs about
   100+ YouTube quota units (the free quota is 10,000 a day; the server caches results for 6 hours).
   **Proposal:** show the saved videos first, with a "Refresh from YouTube" button for a live call, and
   handle `configured: false` and `error`.
5. **`GET /me/checks` returns every full result** (up to 200 checks of ~18-80 KB each, because each holds
   its review corpus). That's fine for a student account, but it isn't a scalable list API. There's no
   `GET /me/checks/{key}` either. **Plan:** load once into a signal store, and the detail page reads from
   it. I'll note the limit in DESIGN.md without changing the backend, since the spec limits backend
   changes to Phase 4.
6. **Ask needs `result.corpus`.** Older saved checks may not have it. In that case Ask is hidden with an
   explanation.
7. **CORS** is `allow_origins=["*"]`. Here's how each client is affected by an explicit list:
   - **Android app:** a native HTTP client, not a browser, so CORS never applies. Not affected.
   - **Chrome extension:** `manifest.json` lists `https://hth-backend-5q9g.onrender.com/*` in
     `host_permissions`, so its fetches are exempt from CORS. Not affected. `content.js` never calls the
     backend.
   - **Website:** a browser, so it is affected. It isn't hosted anywhere yet; it runs at
     `http://localhost:5173`. That origin goes in the list, and a hosted website origin has to be added to
     the environment variable when it's deployed.
   - **Dashboard:** affected. Needs `http://localhost:4200` and `https://<project>.web.app` /
     `https://<project>.firebaseapp.com`.
   - **UptimeRobot and `/docs`:** not cross-origin. Not affected.
8. **The machine's Node is 22.14.0. Angular 22 (current stable, 22.3.x) needs Node ^22.22.3, ^24.15.0
   or ≥26.** Node must be upgraded before Phase 1 (the Node 24 LTS installer is simplest), and firebase-tools
   16 needs Node ≥22 too.
9. **The backend has 244 tests now** (not 229, as written in the spec). They pass on Python 3.12, the only
   Python on this laptop. Render runs 3.11.9, and the CI workflow will use 3.11 to match.
10. **Firebase config:** Hosting alone needs no Firebase SDK and no config inside the Angular app. The only
    secret is the deploy service account, stored as a GitHub Actions secret. So there's nothing to put in
    `environment.ts` except the API base URL.

## 4. Proposed pages and routes

| Route | Page | Access |
|---|---|---|
| `/signin` | Sign in, plus a **Try the demo** button | guests only (redirects to `/checks` if signed in) |
| `/signup` | Create account | guests only |
| `/checks` | Saved checks: search, filter by platform and verdict, sort by date | signed in |
| `/checks/:key` | Check detail: verdict, aspects chart, trust, price chart, Ask, YouTube, delete | signed in |
| `/watchlist` | Watched products, remove | signed in |
| `/demo` | The demo product through the same detail components, with a DEMO banner | anyone |
| `**` | Not found | anyone |

All feature routes are lazy-loaded (`loadComponent`). `/checks` and `/watchlist` use `authGuard`, and
`/signin` and `/signup` use `guestGuard`.

## 5. Wireframes

```
┌──────────────────────────────────────────────────────────────────┐
│ HTH Insights        Checks   Watchlist                 (S) ▾     │  top bar (menu: name, Sign out)
├──────────────────────────────────────────────────────────────────┤
│ Saved checks                                      12 checks      │
│ [ Search by title…            ] [Platform ▾] [Verdict ▾] [Newest▾]│
│ ┌──────────────────────────────────────────────────────────────┐ │
│ │ [img] boAt Airdopes 141 Gen 2        Flipkart   (Good buy)   │ │
│ │       Checked 11 Dec 2026 · 74 reviews · score 72            │ │
│ ├──────────────────────────────────────────────────────────────┤ │
│ │ [img] Roadster Women T-shirt          Myntra    (Think twice)│ │
│ └──────────────────────────────────────────────────────────────┘ │
│  empty: "No checks yet. Share a product to HTH on your phone…"   │
└──────────────────────────────────────────────────────────────────┘

/checks/:key
┌──────────────────────────────────────────────────────────────────┐
│ ← Back   [img] boAt Airdopes 141 Gen 2   Flipkart · ₹999  Open ↗ │
│ ┌─ Verdict ───────────────────┐ ┌─ Should you buy now? ────────┐ │
│ │ (Good buy) 72/100           │ │ Still learning the price     │ │
│ │ "Most buyers are happy…"    │ │ Lowest ₹799 on 6 Dec         │ │
│ │ • reason 1  • reason 2      │ │ Usual: not enough data yet   │ │
│ │ Confidence: medium (why)    │ └──────────────────────────────┘ │
│ └─────────────────────────────┘                                  │
│ ┌─ What buyers say (aspects) ── horizontal bars, % positive ─────┐│
│ │ Quality   ████████░░ 80%  (25 mentions)   tap → quotes         ││
│ │ Value     ██████░░░░ 60%                                       ││
│ └────────────────────────────────────────────────────────────────┘│
│ ┌─ Price history ── line chart, dashed "usual", dot at "lowest" ─┐│
│ └────────────────────────────────────────────────────────────────┘│
│ ┌─ Review trust: signs, not proof ───────────────────────────────┐│
│ │ One-line praise 53% (26 reviews)  [show examples]              ││
│ └────────────────────────────────────────────────────────────────┘│
│ ┌─ Ask about this product ─────────────────────────────────────┐  │
│ │ [ Is the battery good?                     ] [Ask]           │  │
│ │ Too few buyers mention this · 1 of 74 reviews · quotes…      │  │
│ └──────────────────────────────────────────────────────────────┘  │
│ ┌─ Independent opinions (YouTube) ─── saved · [Refresh] ───────┐  │
│ │ [▶ title · channel ↗]  [▶ title · channel ↗]                 │  │
│ └──────────────────────────────────────────────────────────────┘  │
│                                         [Delete this check]       │
└──────────────────────────────────────────────────────────────────┘
```

On mobile widths the two top cards stack, and the list rows drop the image.

## 6. Decisions to approve

1. **Price-history endpoint shape.** The spec names `GET /products/{product_key}/price-history`.
   Proposal: keep that route for a known key, **and** accept `?url=<product url>` on
   `GET /products/price-history`, which runs `product_key()` on the server. That way the dashboard sends
   the saved product URL and never copies the URL rules. The response includes the resolved key.
2. **Price-history access: require sign-in.** Prices aren't personal data, but the list of keys shows
   which products HTH users have checked, and an open endpoint can be scraped. The dashboard only needs it
   for the signed-in user's own checks. Demo mode uses the saved snapshot. *Alternative:* leave it public
   like `/ask-reviews`.
3. **Token storage: `localStorage`.** The acceptance test "refresh and stay signed in" rules out
   memory-only storage. An HttpOnly cookie would be safer against XSS, but the dashboard (Firebase) and the
   API (Render) are different sites, so that needs `SameSite=None` cookies, CSRF protection and backend
   changes, which is out of scope. Mitigations: Angular's built-in output escaping (never use
   `[innerHTML]`), a strict Content-Security-Policy header on Firebase Hosting, and signing out on any 401.
   The full trade-off goes in DESIGN.md.
4. **Unit test runner: Vitest**, the Angular CLI default for new projects. Karma is still supported but
   deprecated.
5. **Charts: `ng2-charts` 11 + `chart.js` 4.** ng2-charts is a thin, maintained wrapper that supports
   Angular ≥22, and Chart.js is tree-shakable (only the bar and line controllers get registered).
6. **No Firebase SDK in the app** (Hosting only, see finding 10).
7. **Node upgrade** to 24 LTS before Phase 1 (finding 8). This is something you have to do.

## 7. Time estimate per phase

Focused working time, including your review between phases:

| Phase | Work | Estimate |
|---|---|---|
| 1 | Scaffold, strict TS, ESLint, Prettier, Material theme, CI workflow | 1.5-2 h |
| 2 | Models, API services, auth, interceptor, guards, sign-in/up, tests | 2.5-3 h |
| 3 | Checks list and detail, aspect chart, trust, delete, tests | 3-4 h |
| 4 | Price endpoint + pytest, CORS env var, price chart | 2.5-3 h |
| 5 | Ask panel, YouTube section, watchlist | 2-3 h |
| 6 | Demo mode, responsive, a11y, Lighthouse, Playwright | 3-4 h |
| 7 | Firebase Hosting, deploy workflow (plus ~30 min for you to create the project) | 1.5-2 h |
| 8 | README, DESIGN.md, root README section, resume bullet | 1-1.5 h |
| | **Total** | **~17-22 h** |
