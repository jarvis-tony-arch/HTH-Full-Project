# HTH Insights: web dashboard

**Your HTH product checks on the web: verdicts, what buyers say, review trust, price history and
answers from real reviews.**

**Live:** https://hth-insights.web.app · **Try it without an account:**
[hth-insights.web.app/demo](https://hth-insights.web.app/demo)

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Material](https://img.shields.io/badge/Angular_Material-22-757575)
![Chart.js](https://img.shields.io/badge/Chart.js-4-FF6384?logo=chartdotjs&logoColor=white)
![Playwright](https://img.shields.io/badge/e2e-Playwright-2EAD33?logo=playwright&logoColor=white)
![Firebase Hosting](https://img.shields.io/badge/Firebase-Hosting-FFCA28?logo=firebase&logoColor=black)

![The demo check on desktop: DEMO banner, product, "Good buy 75/100" verdict and the reasons behind it](docs/images/demo-overview.png)

## What it is

[HTH](../README.md) reads a product's reviews on the shopper's phone (Android app) or in their
browser (Chrome extension) and gives a plain-words verdict. Every check is saved to the shopper's
HTH account. This dashboard is the place to come back to those checks on a bigger screen:

| Page | What it shows |
|---|---|
| **Sign in / Create account** | The same HTH account as the app and the extension. |
| **Saved checks** | Every check, newest first, with search, shop and verdict filters, and sorting. |
| **Check** | Verdict and reasons · **"Should you buy now?"** with a price-history chart · **"What buyers say"** per topic, with the reviews behind each one · **Ask about this product** (answered only from that product's reviews) · **Can you trust these reviews?** · **Independent opinions** from YouTube · delete. |
| **Watchlist** | The products the app is watching for price drops and new problems, with "Stop watching". |
| **Demo** | One real check, shown with the same components, for anyone without an account. |

Nothing is made up: outside the clearly labelled demo, everything comes from the HTH API.

| Price history | What buyers say | Ask about this product |
|---|---|---|
| ![Price chart with the lowest price marked](docs/images/price-history.png) | ![Bar chart of how happy buyers are with each topic](docs/images/what-buyers-say.png) | ![Answer to "How is the value for money?" with a happy/unhappy bar and buyers' quotes](docs/images/ask.png) |

<details>
<summary>On a phone</summary>

<img src="docs/images/demo-phone.png" alt="The demo on a phone-sized screen" width="320" />

</details>

## Architecture

```mermaid
flowchart LR
    U([Browser]) -->|HTTPS| H[Firebase Hosting<br/>static Angular build<br/>CSP · caching]
    U -->|JSON + Bearer token| B[FastAPI on Render<br/>Python 3.11]
    B --> D[(Neon PostgreSQL<br/>accounts · checks · prices · watches)]
    B -->|search| Y[YouTube Data API]
    A[Android app] -->|saves checks| B
    X[Chrome extension] -->|saves checks| B
    G[GitHub Actions] -->|tested build| H
```

- **Single-page app:** the dashboard is a static Angular app. The browser downloads it once from
  Firebase Hosting, then talks to the existing HTH backend directly.
- **Backend changes:** two endpoints were added for it, `GET /products/price-history?url=` and
  `GET /products/{key}/price-history`, with tests. CORS was tightened from `*` to an explicit list
  of origins.
- **Same source of truth:** the app and the extension create checks; the dashboard reads them,
  asks questions about them and deletes them.

Inside the app:

```
src/app/
├── core/        API base URL, auth service + interceptors + guards, API clients, error type, top bar
├── models/      TypeScript types that mirror backend/app/schemas.py
├── shared/      verdict badge, state panel, confirm dialog, formatting helpers
├── features/
│   ├── auth/       sign in, sign up, form rules shared with the backend
│   ├── checks/     list + filters, signal store, CheckView (verdict, charts, Ask, trust, opinions)
│   ├── watchlist/  watched products
│   └── demo/       the public demo page
└── testing/     fixtures and test helpers
e2e/             Playwright tests with a mocked API
```

## Tech stack

| Area | Choice |
|---|---|
| Framework | **Angular 22**: standalone components, **zoneless**, `OnPush` everywhere, signals and `computed`, `httpResource`, lazy-loaded routes |
| Language | **TypeScript, strict**, no `any` (lint-enforced) |
| UI | **Angular Material 22**, themed with HTH's colours; Plus Jakarta Sans; Material Symbols, cut down to the 29 icons used |
| Charts | **Chart.js 4** through **ng2-charts**, with only the chart parts each chart needs registered |
| State | Signals: a small signal store for saved checks; RxJS only where a stream fits (debounced search, cancelling an older question) |
| HTTP | Functional interceptors: token only for the API origin, one error type for every FastAPI error shape, sign-out on 401 |
| Tests | **Vitest** through `ng test` (136 unit and component tests), **Playwright** end-to-end (2 flows × desktop and phone) |
| Quality | ESLint (angular-eslint, template accessibility rules), Prettier, `tsc --noEmit`, bundle budgets |
| Hosting | **Firebase Hosting**, deployed by GitHub Actions after every check passes on `main` |

## Run it locally

Needs **Node 24 LTS** (or 22.22.3+). From this `dashboard/` folder:

```powershell
npm install
```

```powershell
npm run start:live
```

Open http://localhost:4200. `start:live` uses the live HTH backend; sign in with an HTH account, or
open `/demo`.

To use a backend on your own machine instead, run the backend from `backend/` (see the
[main README](../README.md#run-it-locally-windows-powershell)), then `npm start` (port 4200,
calls `http://127.0.0.1:8000`).

## Testing

```powershell
npm run lint
```

```powershell
npm run typecheck
```

```powershell
npm test
```

```powershell
npm run e2e
```

- **Unit and component tests** (`*.spec.ts` next to the code, Vitest, 136 tests):
  - pages are tested through the DOM, the way a user sees them, with `HttpTestingController`
    answering requests;
  - this covers loading, error and empty states, guards, interceptors and the filters;
  - it also covers chart data and the rules copied from the app (aspect rows, Ask starters).
- **End-to-end** (`e2e/`, Playwright, Chromium on desktop and a Pixel 7):
  - "Try the demo" from the sign-in page, then ask a question;
  - sign in, open a saved check and see its price chart.

  The API is mocked inside the browser, and any call a test didn't expect fails it. So CI needs no
  backend or secrets.
- **Backend:** the price-history endpoint and the CORS rules have 32 pytest tests in `backend/tests`.
- **`npm run lint`** also runs `scripts/check-icons.mjs`, which fails if the code uses an icon the
  cut-down icon font doesn't include.

CI (`.github/workflows/dashboard.yml`) runs format, lint, type-check, unit tests, the production
build and the end-to-end tests on every change to `dashboard/`.

## Deployment

Pushing to `main` runs the checks. When they all pass, the exact build that was tested is deployed
to Firebase Hosting. `firebase.json` sets:
- **links:** every route works when opened directly;
- **caching:** `no-cache` for HTML, a year for content-hashed JS and CSS;
- **security headers:** a strict Content-Security-Policy plus HSTS, nosniff, Referrer-Policy and
  Permissions-Policy.

Setup (Firebase project, deploy key as a GitHub secret, `CORS_ORIGINS` on Render) is written up in
[docs/DEPLOY.md](docs/DEPLOY.md).

## Lighthouse

The production build, measured locally in the Firebase Hosting emulator with Lighthouse 12:

| Page | Form | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Sign in | phone | 92 | 100 | 100 | 100 |
| Sign in | desktop | 100 | 100 | 100 | 100 |
| Demo | phone | 90 | 100 | 100 | 100 |
| Demo | desktop | 99 | 100 | 100 | 100 |

Lighthouse's phone test simulates a slow 4G phone. The demo is the heaviest page: the app renders in
the browser, and then loads the demo data and the product photo.

## Design decisions

The full reasoning, with the alternatives considered, is in [docs/DESIGN.md](docs/DESIGN.md). The
main ones:

- **Signals for state, RxJS where it fits:**
  - a small signal store holds the saved checks, so there's no NgRx;
  - `httpResource` loads the price history and the watchlist;
  - RxJS is used only for streams: debounced search, and cancelling an older Ask question with
    `switchMap`.
- **Token in `localStorage`:** you stay signed in after a refresh, like the website and the
  extension. The risk is kept small:
  - Angular escapes everything it shows, and the page never inserts HTML itself;
  - a strict Content-Security-Policy;
  - the token is sent only to the API's address;
  - a 401 signs you out.

  An HttpOnly cookie would be safer, but needs cross-site cookies and changes to every HTH client.
- **Chart.js via ng2-charts:** a small, well-known library. Charts are drawn on a canvas, so each
  one also has a text summary for screen readers, plus a hidden table of the values.
- **Demo mode:** a recruiter or a curious shopper can see a real result in one click, with no
  account. It's a real analysis, clearly labelled. Live price history and the YouTube search are off
  there, because they need an account or cost API quota.
- **CORS:** the backend used to allow `*`. It now allows an explicit list, read from an environment
  variable. The Android app and the Chrome extension aren't affected by CORS, which was checked
  before changing it.

What I learned along the way, concept by concept: [docs/LEARNING_NOTES.md](docs/LEARNING_NOTES.md).
How the backend's API looked before any code was written: [docs/DISCOVERY.md](docs/DISCOVERY.md).

## Limitations

- **Read and manage only.** New checks are made in the app or the extension, because reviews are
  read on the shopper's own device. The dashboard can't check a new product, and can't add to the
  watchlist (the app needs the review baseline it collects).
- **Price advice needs time.** HTH judges a price only after it has seen the product on 3 different
  days over at least a week, so most products start as "Still learning the price".
- **Waking server.** The backend runs on Render's free tier, which sleeps when idle. The first
  request can take up to a minute; the dashboard shows a "Waking up the HTH server…" notice.
- **YouTube** depends on the server's API key and its daily quota. "Look for newer videos" is a live
  search, so the dashboard shows the videos saved with the check first.
- **Client-side rendering.** There is no server-side rendering. The pages are personal, so search
  engines don't need them, but first paint on a slow phone waits for the JavaScript.
- **One demo product.** The demo shows a single real check.

## License

MIT, see [LICENSE](../LICENSE). Part of the HTH project by Surya Shah.
