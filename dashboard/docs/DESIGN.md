# HTH Insights: design decisions

Each decision has the choice, why, and the alternatives considered. Added phase by phase.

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
