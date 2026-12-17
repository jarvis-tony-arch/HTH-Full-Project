# HTH Insights: design decisions

Each decision has the choice, why, and the alternatives considered. Added phase by phase.

## At a glance

The five decisions that shaped the dashboard most. Each links to the phase where it was made and
explained in full.

| Decision | Chosen | Alternatives considered | Why |
|---|---|---|---|
| **State** | **Signals.** A small `ChecksStore` (signal + `computed`), `httpResource` for per-page data, and RxJS only for real streams (debounced search, `switchMap` to cancel an older Ask question). | NgRx Store; services exposing RxJS `BehaviorSubject`s. | One list of checks and a few page-level loads don't need actions, reducers and effects. Signals fit zoneless `OnPush` rendering, and templates read them without `async` pipes. See Phase 3 and Phase 5. |
| **Token storage** | **`localStorage`**, sent only to the API origin. Any 401 signs out. A strict CSP from Phase 7. | Memory only; `sessionStorage`; an HttpOnly cookie. | "Refresh and stay signed in" rules out memory. A cookie is safer against XSS, but needs cross-site cookies, CSRF protection and changes to every HTH client. See the table in Phase 2. |
| **Charts** | **Chart.js 4 via ng2-charts**, registering only the parts each chart uses. | ngx-charts; ECharts; D3; hand-made SVG. | Small, well documented, and covers a bar and a line chart. A canvas isn't readable by screen readers, so every chart has a `role="img"` summary and a hidden data table. See Phase 3 and Phase 4. |
| **Demo mode** | **`/demo`**: one real saved analysis through the same `CheckView`, clearly labelled, with no account. | No demo (sign-up wall); a video; a shared demo account. | A visitor sees the real thing in one click. A shared account would let strangers change it and would need a password in public. Live price history and YouTube search are off there (they need an account or cost quota). See Phase 6. |
| **CORS** | **An explicit allow-list:** local dev ports plus `CORS_ORIGINS` from the environment. | Keep `*`; a regex such as `https://.*\.web\.app`. | `*` lets any website call the API from a visitor's browser. A `web.app` regex would allow anyone's Firebase site. Checked first: the Android app and the Chrome extension don't use CORS, so they weren't affected. See Phase 4 and Phase 7. |

## Phase 0 (approved)

The endpoint shapes, gaps and page list are in [DISCOVERY.md](DISCOVERY.md). These decisions were
approved there:

1. **Price history endpoint:** `GET /products/{product_key}/price-history`, plus a `?url=` form that
   works out the key on the server, so the URL rules exist in one place (Python) and not also in
   TypeScript.
2. **Price history requires sign-in.** It prevents scraping. Demo mode uses the price snapshot saved in
   the result.
3. **Sign-in token in `localStorage`.** The full trade-off is written up in Phase 2.
4. **Vitest**, **ng2-charts + Chart.js**, **no Firebase SDK** (Hosting only).

## Phase 1: scaffold

| Decision | Why | Alternatives considered |
|---|---|---|
| **Angular 22, standalone, zoneless** | Current stable. Zoneless with signals is the direction Angular recommends: no zone.js in the bundle, and re-renders happen only when state that the template reads changes. | zone.js: works, but it's extra bundle size and "magic" re-rendering that's harder to explain. |
| **`OnPush` on every component** (enforced by ESLint) | Each component re-renders only when its inputs or signals change. It's predictable and fits zoneless. | Default change detection: simpler for beginners, but it re-checks more than needed. |
| **No SSR** | The pages are behind sign-in and personal, so search engines never see them, and Firebase Hosting can serve static files only. The landing/demo page is light enough without it. | SSR/prerendering: adds a Node server (Cloud Run) for little benefit here. |
| **Environment files + an `APP_ENVIRONMENT` injection token** | The API base URL is the only setting that changes between builds. Injecting it (instead of importing the file in every service) lets tests provide a fake URL. | Runtime `config.json`: lets one build serve several backends, but isn't needed for one backend. |
| **`npm run start:live`** | Most development happens against the live API, without running Python locally. `npm start` still targets `127.0.0.1:8000`. | Only one dev config: you'd need to edit a file to switch backends. |
| **Angular Material, themed from HTH tokens** | Accessible components (focus, keyboard, ARIA) out of the box. The palette is generated from HTH's coral and navy, then exact values are pinned, so it looks like the app. | Hand-written components: more control, but every one needs its own accessibility work. |
| **Material Symbols Rounded icons, Plus Jakarta Sans font** | The same icon family and font as the app and website, so all four surfaces look like one product. | Material Icons (the older set): doesn't match the app. |
| **ESLint (angular-eslint) + Prettier**, with `eslint-config-prettier` | ESLint finds bugs, Prettier formats, and the config stops them from disagreeing. Template accessibility rules are on. | ESLint formatting rules: slower and easy to make conflict with each other. |
| **CI: a GitHub Actions workflow per part of the repo** | It runs only when `dashboard/**` changes, so backend or mobile commits don't wait for it. Checks: format, lint, type-check, test, build. | One workflow for everything: slower, with noisy failures. |

## Phase 2: core layer and authentication

### Token storage: localStorage

| Option | Survives refresh | XSS can steal it | CSRF risk | Backend changes |
|---|---|---|---|---|
| **Memory (a variable)** | ❌ sign in again every visit | harder (gone on reload) | none | none |
| **sessionStorage** | ✅ this tab only | ✅ | none | none |
| **localStorage** (chosen) | ✅ | ✅ | none (sent only by our code) | none |
| **HttpOnly cookie** | ✅ | ❌ JavaScript can't read it | ✅ needs CSRF tokens | Render must set cookies; dashboard (Firebase) and API (Render) are different sites, so `SameSite=None; Secure`, plus credentialed CORS |

The acceptance test "refresh and stay signed in" rules out memory-only storage. An HttpOnly cookie
is the most secure option, but it means changing every client and the backend's auth model, and
third-party cookies are increasingly blocked by browsers. So localStorage, with the XSS risk kept
small:
- Angular escapes everything it renders, and the code never uses `[innerHTML]` or
  `bypassSecurityTrust*`.
- A strict Content-Security-Policy header comes in Phase 7 (Firebase Hosting).
- The token is sent **only** to the API origin. The interceptor checks the URL, and a test proves a
  look-alike host gets no token.
- Any 401 signs out at once, and the app re-checks a saved session at start-up.

The website and the extension already keep the same token in localStorage and
`chrome.storage.local`, so the dashboard adds no new exposure.

### Errors: one `ApiError` type
FastAPI sends errors in three shapes (string, `{code, message}` object, and a Pydantic validation
list). `toApiError` reads all three once, so every page shows the server's own plain message
("Email or password is wrong") and never `HttpErrorResponse` internals. A network failure becomes
"Couldn't reach HTH…", and a time-out becomes "HTH took too long…".

### Interceptor order
`serverStatus → apiError → auth`. The auth interceptor sits innermost so it sees the raw 401 and the
real status. The error interceptor then converts that 401 for the caller, and the status interceptor
measures the whole round trip, time-outs included.

### Only some 401s sign you out
A 401 means "your session is over" only when the request carried a token. A 401 from
`/auth/login` (no token) means a wrong password, and the form shows it. Signing out there would be
wrong, and a test covers it.

### Where to come back to after signing in
`returnUrl` only accepts paths inside the app (`/…`, not `//…`, not `https://…`), so a crafted link
can't turn the sign-in page into an open redirect. The expired-session redirect reads the address
bar (`Location.path()`), not `router.url`. That bug was found while testing in the browser: at
start-up the first navigation hasn't finished, so `router.url` is still `/`.

### Waking-up message
Render's free tier sleeps. Instead of a silent 50-second spinner, any API call slower than 4 s shows
"Waking up the HTH server…" (`role="status"`, so screen readers announce it). The time limit is 75 s,
a little over Render's typical wake-up time.

### Forms mirror the backend's rules
The email pattern, the 60-character name limit and the 8-200 character password come from
`auth_service.py` (`models/account.ts`, `ACCOUNT_RULES`), so the form never accepts something the
server will reject. The server's message is still shown if they ever disagree.

### Bundle budget
Adding HttpClient, forms, the menu and the snack bar pushed the first page to 504 kB, over the 500 kB
warning. Instead of raising the budget, the snack bar now loads on first use and the waking-up bar is
plain CSS, so the first page is 479 kB raw and about 116 kB over the network.

## Phase 3: saved checks list and detail

### One store, no extra request for a check
`GET /me/checks` already returns every check with its full result (up to 200), and there is no
endpoint for a single check. So `ChecksStore` loads the list once and the detail page reads from it.
Opening a check from the list is instant. A direct link (`/checks/<key>`) loads the list first. The
store is cleared whenever the signed-in user changes, so nobody sees the previous person's checks on
a shared computer. A load that finishes after a sign-out is ignored.

### Delete waits for the server
The check disappears from the list only after `DELETE /me/checks/{key}` succeeds. If it fails, the
check stays and an error message says so. An "optimistic" delete would be faster, but it could show a
check as gone when it isn't, which matters more for an action that can't be undone. The key is
`encodeURIComponent`-ed, the same as the website does.

### The aspect chart matches the app, not the raw counts
The first version stacked raw praise and complaint counts. With real data that contradicted the
verdict: for boAt Airdopes it showed 8 praise and 9 complaints for value for money, while the reasons
say "76% positive". The backend's `positive_share` is balanced by star rating, and it's what the app
and website show as "X% happy". The chart now uses it, picks the same topics in the same order
(product-specific `details` first, at least 3 rated reviews, as in `web-shared/result-view.js`), and
colours bars with the app's thresholds (≥60% good, >40% mixed, else bad). A 0% topic keeps a small red
sliver (`minBarLength`) so it doesn't look like missing data.

### Trust wording copied from the app
The trust section uses the exact sentences from `web-shared/result-view.js` ("Reviews look genuine",
"…% of reviews show warning signs (s of c)", "Signs, not proof: HTH never calls a single review
fake"). Strong signs get a flag icon and weaker ones an info icon, like the app.

### Accessibility choices
- The chart canvas has `role="img"` and a sentence summary, plus a visually hidden table with the
  numbers. The table sits in a hidden wrapper, because a table ignores `width: 1px`. That made the
  page 56 px too wide on phones before it was fixed.
- Verdict badges use an icon and words as well as colour.
- The delete dialog focuses Cancel first, and the backdrop is darkened (the default 32% black barely
  showed on navy).
- Expansion panel headers grow for long titles, and on phones the description goes under the title.
- Product links out use `rel="noopener noreferrer"`, `target="_blank"` and an "(opens in a new tab)"
  hint. Only `http(s)` URLs are linked (`safeExternalUrl`).

### Times from the backend are UTC
The backend sends `checked_at` without a timezone (`2026-12-11T09:30:00`), but stores UTC.
`parseServerDate` adds the `Z` so dates show in the viewer's local time instead of being 5.5 hours
off in India.

### Bundle budget, revisited
The first page went from 479 kB to 518 kB raw (116 to 126 kB over the network), although both new
pages are lazy. Building both commits and comparing them showed why. esbuild moves code that the
first page and the lazy pages share into the first-page bundle. Here that is the `CommonModule` pipes
(`DatePipe`, `DecimalPipe`), more of the CDK overlay (shared by the account menu and the new dialog)
and the dialog's focus trap. Nothing page-specific moved: Chart.js, the dialog and the expansion
panels stay in the lazy chunks. The detail page chunk is 236 kB raw, 66 kB over the network. Removing
those shared pieces would mean dropping Material's menu or dialog. So the warning budget went from
500 kB to 600 kB, and the 1 MB error limit is unchanged.

## Phase 4: price history endpoint and chart

### Endpoint: two ways to ask, one answer
- `GET /products/{key}/price-history` takes a known `platform:id` key. The key is checked against the
  shapes `product_key()` produces (shop name, colon, up to 80 letters, digits, `_` or `-`).
- `GET /products/price-history?url=…` takes a product page URL, and the server runs `product_key()`.
  The dashboard uses this one, because saved checks store the URL, not the price key. So the URL
  rules exist only once, in Python (as decided in Phase 0).

Both require sign-in (Phase 0 decision 2). Both only read: the price is recorded when a check runs,
never when history is viewed (there is a test for this).

### Reusing the price rules instead of copying them
`price_history()` loads the same 90-day window, builds daily lows and calls the existing `insight()`
function. The judgement (lowest, below usual, still learning…) therefore follows exactly the rules the
app shows. One change to `insight()` was needed: a `seen_now` flag. During a check, the price on the
page counts as seen today. When reading history, the latest price is already the last point, and
counting it again would invent a "today" that never happened. The default keeps the old behaviour,
so all 244 existing tests pass unchanged.

The response has the summary (`typical` = median of daily lows, `lowest` with its date, `highest`,
`latest` with its time), the daily lows for the chart, and the raw observations, capped at the newest
500 (`HISTORY_LIMIT`). The daily lows always cover the whole window, so the cap never changes the
judgement.

### CORS: explicit origins instead of `*`
`backend/app/cors.py` allows local development (ports 4200, 4201 and 5173 on `localhost` and
`127.0.0.1`), plus any origins listed in the `CORS_ORIGINS` environment variable. Entries are cleaned:
a trailing slash is removed; wildcards, paths and non-http(s) entries are ignored. Methods and headers
are limited to what clients send (`GET/POST/PUT/DELETE`; `Authorization`, `Content-Type`,
`X-HTH-Guest`).

Effect on each client (checked in the code, see DISCOVERY finding 7):
- **Android app:** native HTTP, sends no `Origin`. Not affected (there is a test for requests without
  an `Origin`).
- **Chrome extension:** the backend is in `host_permissions`, so Chrome exempts its requests.
  `extract.js` only fetches shop pages. Not affected.
- **Website:** runs locally on port 5173, which is allowed. When it's hosted, add its origin to
  `CORS_ORIGINS`.
- **Dashboard:** `localhost:4200` and `4201` are allowed now. Phase 7 adds the Firebase domains to
  `CORS_ORIGINS` on Render.
- **UptimeRobot, `/docs`:** not cross-origin.

Alternative considered: a regex such as `https://.*\.web\.app`. Rejected, because anyone can create a
`web.app` site.

### The chart
- **Line chart on a real time axis:** linear scale, days as UTC timestamps, no date-adapter
  dependency.
- **Markers:** the usual price is a dashed line; the lowest price is a green dot.
- **Shows only with 2+ days of prices:** with one day there is no line to draw, so the card says
  "Still learning the price" instead.
- **Same headline and colours as the app's card:** good time to buy is green with a thumbs up;
  consider waiting is amber with an hourglass.
- **Accessible:** the canvas has `role="img"` and a summary sentence; a hidden table lists each day.
- **Fallback:** if the live request fails, or the product has no link, the card shows the snapshot
  saved with the check and says so, with "Try again".

Bundle: the first page is 525 kB raw (128 kB over the network), 7 kB more than Phase 3, because
`httpResource` shares HTTP code with the first page. The detail page chunk is 261 kB (73 kB over the
network), with the line chart parts. Both are under the budgets.

## Phase 5: Ask, independent opinions and watchlist

No backend changes: `/ask-reviews`, `/search-query`, `/independent-opinions` and `/me/watch` already
had everything needed.

### Ask uses the reviews saved with the check
`/ask-reviews` answers from a `corpus` sent by the client. The dashboard sends the corpus saved inside
the check (up to 600 reviews), so answers match what the app would have said for that check.
Checks saved without a corpus show an explanation instead of the form, rather than guessing. The
answer shows HTH's own honest outcomes as they come: "Too few buyers mention this", "Buyers don't talk
about this", "unclear". The suggested topics show only when there's no direct answer. Starter
questions use the app's `askStarters` rule (up to 4 topics with 3+ mentions, most-mentioned first).

### YouTube: saved first, live on request
Each live search costs YouTube API quota (about 100+ units of a 10,000-a-day free quota), so the page
first shows the videos saved with the check, at no cost. "Look for newer videos" runs a live search.
Its videos replace the saved ones only if it finds some. If YouTube isn't set up on the server
(`configured: false`), returns an error, finds nothing, or the request fails, a message appears and the
saved videos stay. Only `http(s)` links are shown, and they open in a new tab with
`rel="noopener noreferrer"`. No thumbnails: they would load images from Google for every visit,
and the titles are enough.

### Watchlist: list and remove only
As the spec says. Adding a product stays in the app, which re-checks watched products and needs the
review baseline it collects. The page says this, and the empty state tells you where to add one.
Removing asks for confirmation ("Stop watching?") and updates the list only after the server agrees,
the same rule as deleting a check.

### Bundle
The first page is 524 kB raw (128 kB over the network). The check page chunk is 246 kB (71 kB over
the network), and the watchlist chunk is 7 kB.

## Phase 6: demo mode, polish and accessibility

### Demo mode
- **Data:** `/demo` shows `public/assets/demo-result.json`, a copy of `website/demo-result.json`.
  That is a real analysis made by `backend/eval/build_demo.py` from reviews collected on a phone,
  not written by hand.
- **Access:** it needs no account and is labelled "Demo" in a banner that says where it came from
  and that nothing is saved.
- **What still works:** Ask works, because `/ask-reviews` needs no account and only reads the
  reviews sent with the question.
- **What's off, and why:**
  - Live price history needs an account, so the demo shows the prices saved with the result.
  - A YouTube search spends the server's daily quota, and anyone could press the button on a
    public page, so the demo has no "Look for newer videos" button.
- **Entry points:** "Try the demo" on the sign-in and sign-up pages. Signed-in users can open
  `/demo` too, and its banner links back to their checks.
- **Updating it:** the file is copied, not linked, so the dashboard builds on its own. Rerun
  `build_demo.py` and copy the file again to update it.

### Accessibility and responsive fixes
- Keyboard focus is clearly visible on Material buttons, chips, menu items and expansion headers.
  Material's own focus tint was too faint on the dark theme.
- Ask shows "Type a question first" only after someone tries to ask or types, not when the keyboard
  just moves past the field.
- Product titles are smaller on phones (18px below 640px), so the verdict shows on the first screen.
- `robots.txt` added, so crawlers get a real file instead of the app page.
- Checked at 375px (phone) and desktop: no sideways scrolling on any page.

### Lighthouse
Lighthouse 12 on the production build, served locally with gzip like a real host:

| Page | Form | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Sign in | mobile | 97 | 100 | 100 | 100 |
| Sign in | desktop | 100 | 100 | 100 | 100 |
| Demo | mobile | 91 | 100 | 100 | 100 |
| Demo | desktop | 100 | 100 | 100 | 100 |

Demo on mobile is the lowest: Lighthouse simulates a slow phone, and the product image comes from
Flipkart's image server. Pages behind sign-in can't be measured without an account, but they use
the same components as the demo.

### End-to-end tests
Two flows, as the spec asks, each on desktop and a phone:
1. Sign-in page → "Try the demo" → the DEMO label, verdict, charts and an Ask answer.
2. Sign in → saved checks → open a check → the price chart, with the request checked for the
   product URL and the Bearer token.

The API is mocked in the browser, so CI needs no backend or secrets. A call the test didn't expect
fails the test. CI runs them after the build and keeps the Playwright report when they fail.

## Phase 7: Firebase Hosting

- **Deploy what was tested.** The deploy job downloads the build artifact from the checks job
  instead of building again, so the live site is byte-for-byte what passed lint, the unit tests and
  the end-to-end tests.
- **No secrets in the repo.** The deploy key lives in the `FIREBASE_SERVICE_ACCOUNT` secret. The
  project ID is a repository variable, not a committed `.firebaserc`, so the repo works for anyone
  who forks it with their own project. The service account has only *Firebase Hosting Admin*.
- **Live channel only.** The spec asks for deploys on merge to main. Preview channels for pull
  requests would need the secret in PR runs, which pull requests from forks can't (and shouldn't)
  get.
- **Content-Security-Policy.** A strict policy, plus `nosniff`, `Referrer-Policy`,
  `Permissions-Policy` and HSTS. Turning off Angular's critical-CSS inlining (which needs an inline
  script) cost about one Lighthouse point on mobile sign-in (97 → 96) and demo desktop (100 → 99);
  everything else is unchanged.
  - **Checked in the Firebase emulator:** no CSP violations in the console, fonts and icons load,
    and both charts render.
  - **Lighthouse there:** accessibility, best practices and SEO 100 on both pages. Performance:
    sign-in 96 mobile / 100 desktop, demo 91 mobile / 99 desktop.
- **CORS** needs no code change: `CORS_ORIGINS` on Render gets the two Firebase origins
  (`*.web.app` and `*.firebaseapp.com`, which Firebase serves the same site on).
- **Caching:** `no-cache` for the HTML so deploys show up at once; a year for content-hashed JS and
  CSS; an hour for the demo data.

## Phase 8: documentation, and a lighter icon font

- **Icon font:** Lighthouse on the live site showed the demo at 85 for performance on a phone.
  The cause was the Material Symbols font: the request asked for the whole variable font, 3.1 MB,
  for 29 icons. Google Fonts' `icon_names=` parameter now sends only those icons (28 KB), and the
  demo page drops from 3.4 MB to 384 KB in total.
- **Guarding against missing icons:** a missing icon would show as its name (`thumb_up`), so
  `scripts/check-icons.mjs` runs with `npm run lint` and fails when code uses an icon the request
  doesn't include.
- **README:** screenshots are of the live demo, which is real data. Lighthouse numbers are from the
  production build in the Firebase emulator. Limitations are listed plainly.

