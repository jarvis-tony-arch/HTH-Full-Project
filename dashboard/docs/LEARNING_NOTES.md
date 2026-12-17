# Learning notes

Short explanations of each Angular idea, in the order it appears in this project. Each note points
to the file where you can see it in use.

## Phase 1: scaffold

### Angular CLI workspace
`ng new` creates a *workspace* (`angular.json`, `package.json`, `tsconfig*.json`) holding one
*application*. `ng serve` runs a dev server with live reload, `ng build` makes the optimised files in
`dist/`, `ng test` runs the unit tests and `ng lint` runs ESLint. Everything is configured in
`angular.json`.

### Standalone components
A component is a TypeScript class with a `@Component` decorator that joins a template (HTML), styles
and logic. "Standalone" means it lists what it uses in its own `imports: [...]` array, so there are no
NgModules to wire up. See `src/app/core/top-bar.ts`, which imports `MatToolbarModule`, `RouterLink`
and the rest directly.

### Bootstrapping and `app.config.ts`
`main.ts` starts the app with `bootstrapApplication(App, appConfig)`. `appConfig.providers` is the
app-wide setup: the router, error listeners, and an *app initializer* that runs once at start-up
(here it sets the icon font). Later phases add `provideHttpClient(...)` here.

### Zoneless change detection and `OnPush`
Angular has to know when to re-render. Older apps used zone.js, which patched every browser event to
guess. This app is *zoneless*: Angular re-renders when a signal it reads changes, an event handler in
the template runs, or an async pipe emits. `ChangeDetectionStrategy.OnPush` on every component (the
linter enforces it) means "only re-check me when my inputs or signals change", which is faster and
easier to reason about.

### Routing and lazy loading
`app.routes.ts` maps URLs to components. `loadComponent: () => import('./…')` makes a *lazy* route:
that page's code is a separate file (a "chunk") downloaded only when someone first opens it. You can
see this in the build output, where `checks-page`, `watchlist-page` and `not-found-page` are separate
lazy chunks. `redirectTo` sends `/` to `/checks`, and `'**'` catches every unknown URL.

### `routerLink` and `routerLinkActive`
`<a routerLink="/checks">` navigates inside the app without reloading the page. `routerLinkActive="active"`
adds the CSS class `active` while that route is open, and `ariaCurrentWhenActive="page"` tells screen
readers which page you're on. See `top-bar.ts`.

### Built-in control flow (`@for`, `@if`)
Templates use `@for (link of links; track link.path) { … }` to repeat markup and `@if (cond) { … }`
to show it conditionally. `track` gives Angular a stable id for each item, so it only updates the rows
that changed. These replace the older `*ngFor` and `*ngIf`, and the linter enforces the new syntax.

### Dependency injection (DI) and `InjectionToken`
Instead of a class creating what it needs, it *asks* Angular for it with `inject(Something)`.
Angular creates one shared instance and hands it out. That makes code easy to test, because a test can
provide a fake instead. `APP_ENVIRONMENT` in `core/environment.ts` is an `InjectionToken`: a key for
injecting a plain value (the API URL) rather than a class.

### Environment files
`src/environments/environment.ts` holds the production settings (the Render API URL).
`environment.development.ts` holds the local ones (`http://127.0.0.1:8000`). `angular.json`'s
`fileReplacements` swaps them at build time: `npm start` uses development, and `ng build` uses
production. `npm run start:live` is a dev server that talks to the live backend.

### Angular Material theming
Material components (toolbar, buttons, icons) read their colours from CSS variables named
`--mat-sys-*`. `styles.scss` calls `mat.theme(...)` with palettes generated from HTH's coral and navy,
then `mat.theme-overrides(...)` pins exact HTH values (e.g. `surface: #0b1230`). So every Material
component matches the app without styling each one separately.

### Strict TypeScript and strict templates
`"strict": true` in `tsconfig.json` turns on checks such as no implicit `any` and no unchecked `null`.
`"strictTemplates": true` type-checks the HTML templates too, so a typo like `link.lable` fails the
build. ESLint adds `no-explicit-any`, so `any` can't be written by hand either: use `unknown` and narrow
it.

### Unit tests with Vitest and `TestBed`
`*.spec.ts` files are tests, run by Vitest (the CLI default). `TestBed` builds a small Angular app for a
test. `RouterTestingHarness` lets a test navigate to a URL and inspect the page shown. See
`src/app/app.spec.ts`, which checks the nav links, the `/` redirect, lazy loading and the 404 page.

## Phase 2: core layer and sign-in

### Signals, `computed` and `signal.set`
A signal is a value Angular can watch: `const pending = signal(false)`. Read it by calling it
(`pending()`), change it with `pending.set(true)` or `.update(n => n + 1)`. `computed(() => …)`
makes a read-only signal derived from others, and it recalculates by itself. In `auth.service.ts`,
`user` and `isSignedIn` are computed from the private `session` signal, so the top bar and the guards
update the moment you sign in or out, with no events to wire up.

### Services and `providedIn: 'root'`
A service is a class for logic shared by many components: talking to the API, holding the session.
`@Injectable({ providedIn: 'root' })` makes Angular create **one** instance for the whole app the
first time someone injects it. See `AuthService`, `ServerStatus` and `Notifier` in `core/`.

### `HttpClient` and Observables
`http.post<AuthResponse>(url, body)` returns an **Observable**: a description of a request that
runs when someone calls `.subscribe(...)`, and then emits the response (or an error). `pipe(...)` adds
steps: `tap` does something on the side (save the session) and `map` changes the value (keep only
the user). The `<AuthResponse>` type tells TypeScript what the JSON looks like.

### Functional HTTP interceptors
An interceptor sees every request on its way out and every response on its way back, which suits
work that every call needs. `core/interceptors.ts` has three, registered in order with
`provideHttpClient(withInterceptors([...]))`:
1. `serverStatusInterceptor`: after 4 s it flags "server waking up".
2. `apiErrorInterceptor`: adds a 75 s time limit and turns any failure into an `ApiError` with a
   readable message.
3. `authInterceptor`: adds `Authorization: Bearer <token>`, and on a 401 signs out and redirects.

### Route guards (`CanActivateFn`)
A guard is a function the router calls before opening a route. It returns `true` (go ahead) or a
`UrlTree` (go somewhere else instead). `authGuard` sends signed-out visitors to
`/signin?returnUrl=…`, and `guestGuard` keeps signed-in users away from the sign-in pages. See
`core/guards.ts` and how `app.routes.ts` attaches them with `canActivate`.

### Reactive forms
The form is built in TypeScript with `FormBuilder.nonNullable.group({ email: ['', [validators]] })`,
and the template connects to it with `[formGroup]` and `formControlName`. Validators are plain
functions that return `null` (valid) or an error object such as `{ email: true }`. The template then
shows the matching `<mat-error>`. `validators.ts` has custom ones that copy the backend's rules
exactly, so the form and the server never disagree.

### Router input binding
With `withComponentInputBinding()`, query parameters arrive as component inputs:
`readonly returnUrl = input<string>()` receives `?returnUrl=/watchlist`. No `ActivatedRoute`
subscription is needed.

### A custom `ErrorHandler`
Angular sends every error nobody caught to the `ErrorHandler`. `AppErrorHandler` logs it and shows
a short message, so a page never fails silently. It's swapped in with
`{ provide: ErrorHandler, useClass: AppErrorHandler }`: dependency injection replacing a built-in
service.

### `provideAppInitializer`
Runs code once while the app starts. Here it checks a saved session with `GET /auth/me` in the
background: if the token was revoked or expired, the 401 signs you out.

### Lazy `import()` inside a service
`Notifier` loads the Material snack bar with `await import('@angular/material/snack-bar')` the first
time a message is shown. That kept the first page under its 500 kB budget.

### Testing HTTP with `HttpTestingController`
`provideHttpClientTesting()` swaps the real network for a fake one. A test makes a request, then
`expectOne(url)` finds it, checks its method, body and headers, and `.flush(data, { status })`
answers it. `afterEach(() => http.verify())` fails the test if any request was left unanswered.
`vi.useFakeTimers()` lets the "waking up" test skip ahead 4 seconds instantly.

## Phase 3: saved checks

### A signal store in a service (`ChecksStore`)
The list and the detail page need the same data, so it lives in one `providedIn: 'root'` service.
Private `signal`s hold the checks and a status (`idle`, `loading`, `ready`, `error`). Pages only see
read-only versions (`.asReadonly()`), so only the store can change them. The backend has no
"get one check" endpoint, but the list already holds every full result, so the detail page just
calls `store.find(key)`. Opening a check from the list costs no extra request.

### `effect()` and `untracked()`
An `effect` re-runs whenever a signal it reads changes. The store reads `auth.user()` in one, so
when you sign out or another account signs in, the store forgets the old checks. Inside,
`untracked(...)` reads or writes other signals without making the effect depend on them. Without
it, resetting the store could trigger the effect again.

### RxJS where it fits: `toObservable` → `debounceTime` → `toSignal`
Signals are for state; RxJS is for things that happen over time. The search box is both. Its text
is a signal, `toObservable` turns it into a stream, `debounceTime(200)` waits until typing pauses,
and `toSignal` turns the result back into a signal that a `computed()` can use. The filtering
itself is a plain function (`applyFilters`), so it's tested without any Angular at all.

### `computed()` for derived lists
`shown`, `platforms` and `verdicts` are `computed()`: Angular recalculates them only when the
signals they read change, and caches the result otherwise. No manual subscriptions and no
"remember to update the filtered list" bugs.

### Route parameters as inputs
`/checks/:key` plus `withComponentInputBinding()` means `readonly key = input.required<string>()`
receives the key. Since it's a signal, `check = computed(() => store.find(this.key()))` follows the
URL automatically if the page is reused for another check.

### `@switch`, `@let` and `@if (... ; as x)`
The list page switches on `store.status()` to show the skeleton, the error, the empty state or the
list. The detail page uses `@if (check(); as c)` to name the found check and `@let r = c.result`
for a short local name, which keeps the template readable.

### Content projection (`<ng-content />`)
`StatePanel` draws the "nothing here" and "something went wrong" boxes. The buttons inside it
("Try again", "Clear filters") come from the page using it, and `<ng-content />` marks where they
go. One component, many different actions.

### `MatDialog`
`dialog.open(ConfirmDialog, { data })` shows a component in an overlay. The dialog reads its text
with `inject(MAT_DIALOG_DATA)`, and the buttons close it with `[mat-dialog-close]="true"`.
`afterClosed()` is an Observable of that value. `filter(yes => yes)` then `switchMap` to the DELETE
request reads as "if they said yes, delete". `cdkFocusInitial` puts the focus on Cancel, so an
accidental Enter is safe.

### Charts with ng2-charts and Chart.js
`<canvas baseChart type="bar" [data] [options]>` is the `BaseChartDirective`. Chart.js is modular,
so `provideCharts({ registerables: [BarController, BarElement, CategoryScale, LinearScale, Tooltip] })`
registers only the parts a horizontal bar chart needs. It's provided in the chart component itself,
so the code loads only with the lazy detail page. A canvas has no text for screen readers, so it
gets `role="img"` with an `aria-label` summary, plus a visually hidden table with the same numbers.

### Component harnesses in tests
`MatSelectHarness` opens a Material select and clicks an option the way a user would, without the
test knowing Material's internal DOM: `loader.getHarness(MatSelectHarness.with({ selector }))`.
Two other test tricks: `TestBed.overrideComponent` swaps the chart for a stand-in (jsdom has no
canvas), and `MATERIAL_ANIMATIONS` with `animationsDisabled: true` makes dialogs close at once.

### `DestroyRef`
`inject(DestroyRef).destroyed` says whether the injector has been torn down. `Notifier` checks it
after its lazy `import()`, because by then the app (or a test) may already be gone.

## Phase 4: price history

### `httpResource`: an HTTP request as a signal
`httpResource<PriceHistory>(() => ({ url, params }))` starts a GET request and exposes the result as
signals: `value()`, `isLoading()`, `error()` and `hasValue()`. The function inside is reactive. If a
signal it reads changes (here, the product URL), the request runs again. Returning `undefined`
means "nothing to load", which is how a product without a link skips the call. It uses `HttpClient`
underneath, so the auth, error and timeout interceptors still apply. `reload()` retries it.
Compare with Phase 3: the checks list needs to be shared and changed (delete), so it lives in a
store. The price history belongs to one card, so a resource inside the component is enough.

### A real time axis without a date library
Chart.js's `time` scale needs a date adapter package. Each day is turned into a timestamp
(`Date.UTC(y, m - 1, d)`), plotted on a `linear` scale, and the tick labels are formatted back into
"2 Dec". Kept in UTC, an Indian day stays the same day in any timezone. Gaps between checks keep
their real length. `afterBuildTicks` replaces Chart.js's round-number ticks with days that have a
price.

### Several datasets in one chart
The price line, the dashed "usual price" line (two points, `borderDash`) and the lowest-price dot
(one point, `showLine: false`) are three datasets of the same line chart. The legend is plain HTML,
which is easier to style and to hide from screen readers than Chart.js's own.

### Falling back to saved data
`pickView` is a pure function: the live history if it knows anything, otherwise the snapshot saved
with the check, otherwise "still learning". The page always shows something true and says where it
came from ("Showing the prices saved with this check on …").

### Testing a component that loads data
`fixture.whenStable()` waits for pending work, and an unanswered `httpResource` request counts as
pending, so the test would hang. The price tests use `TestBed.tick()` to let the resource send its
request, answer it with `HttpTestingController`, then wait. The detail page tests replace the
whole price section with a stand-in (`overrideComponent`), because it has its own tests.

### FastAPI side: dependencies and response models
`Depends(current_user)` makes sign-in a requirement in one argument: FastAPI runs it before the
route and answers 401 if it fails. `response_model=PriceHistoryOut` validates and documents the
JSON, so `/docs` shows exactly what the dashboard receives.

## Phase 5: Ask, YouTube opinions and the watchlist

### Cancelling stale requests with `Subject` + `switchMap`
Each question goes into a `Subject<string>` (a stream you push values into with `next()`). The
pipeline `switchMap`s every question to its HTTP request. When a new question arrives, `switchMap`
unsubscribes from the previous request, and Angular's `HttpClient` then cancels it. So a slow answer to
an old question can never overwrite the answer to a newer one. The test checks this with
`HttpTestingController.match()` and `request.cancelled`. `catchError` sits *inside* the `switchMap`,
so one failed question doesn't end the whole stream.

### `takeUntilDestroyed()`
It unsubscribes automatically when the component is destroyed. With no argument it must run in an
injection context (the constructor). Elsewhere, pass `inject(DestroyRef)`, as the opinions section
does.

### State as a union type
`AskState` is `idle | asking | answered | failed`, each with only the data that state has. The
template `@switch`es on `kind`, and TypeScript won't let the code read `answer` in the `asking` state.
That's safer than four loose booleans that can disagree.

### A plain `<form>` and `(submit)`
`(ngSubmit)` only exists with `FormsModule`'s `NgForm` or a `[formGroup]`. On a plain form with a
standalone `[formControl]`, it's just an event name nobody fires, and pressing Enter makes the browser
submit the form and reload the page. The tests caught this. The fix is `(submit)` plus
`event.preventDefault()`, and a test checks `defaultPrevented`.

### Chained requests
"Look for newer videos" first asks the backend for the search words (`/search-query`), then calls
`/independent-opinions` with them: `searchQuery(product).pipe(switchMap(q => opinions(q)))`. The
query rules stay in one place (the backend) instead of being copied into TypeScript.

### `httpResource` that you can edit
The watchlist uses `httpResource` with `defaultValue: []`. After a successful DELETE, `update()`
removes the item from the resource's value locally, so the list changes without loading it again.
`reload()` is the "Try again" button.

### Content projection gotcha (NG8011)
Material buttons put a `<mat-icon>` into an icon slot. Inside `@if/@else` with more than one node, the
icon can't be projected there, and Angular warns. The fix: keep one icon outside the `@if` and change
only the label.

## Phase 6: demo mode, polish, accessibility and end-to-end tests

### One view, two pages
The check page's content moved into `CheckView`, a component that only takes inputs (`check`,
`demo`). The account page (`CheckDetailPage`) adds loading, errors and delete around it, and the demo
page (`DemoPage`) adds the DEMO banner. Both show exactly the same components, so the demo can't drift
from the real thing. This is the usual split between a "smart" page that gets data and a
"presentational" component that shows it.

### Turning features off with inputs, not `if (demo)` everywhere
`PriceSection` has `useApi` and `OpinionsSection` has `allowRefresh`. `CheckView` sets them from its
`demo` input. Each section only knows "may I call the API?", not what a demo is.

### Loading a static file with `httpResource`
`httpResource(() => 'assets/demo-result.json')` loads a file shipped with the app (from `public/`).
The interceptors only add the token and error handling to calls to the HTH API, so this request goes
out unchanged.

### `ErrorStateMatcher`
Material shows a field's `<mat-error>` when the control is invalid and *touched*. Tabbing through an
empty field counts as touching it, so "Type a question first" appeared before anyone tried to ask. A
custom `ErrorStateMatcher` decides when errors show: after typing, or after an attempt to ask.

### Visible focus
`:focus-visible` (not `:focus`) gives keyboard users a ring without showing it on mouse clicks.
Material turns the outline off on its buttons and expansion headers and uses a faint tint instead, so
`styles.scss` puts the same coral ring back on them, inset on the expansion headers because their
panel clips its edges.

### Playwright
- `webServer` starts `ng serve` before the tests. The development build calls `127.0.0.1:8000`,
  and `page.route()` answers those calls from the test (`e2e/mock-api.ts`), so the tests never
  touch a real backend.
- Anything not mocked gets a 404 and is recorded, and each test asserts the list is empty. Other
  sites are blocked so the tests run offline.
- Locators use roles and accessible names (`getByRole('img', { name: /^Price from/ })`), the
  same way a screen reader finds things. A chart without a good label would fail the test.
- Two projects (desktop Chrome and a Pixel 7) run each flow on both layouts.

## Phase 7: deploying to Firebase Hosting

### A static app needs a rewrite
Only `index.html` exists on the server. Angular's router decides what `/checks/abc` shows *in the
browser*. Without the `**` → `/index.html` rewrite, refreshing any page except `/` would be a 404.

### Caching hashed files
`outputHashing: "all"` puts a content hash in every JS/CSS file name. Those files never change
under the same name, so they can be cached for a year (`immutable`). Only `index.html`, which names
the current files, must be re-checked every time (`no-cache` means "ask first", not "don't store").

### Content-Security-Policy
A response header that tells the browser where scripts, styles, images and API calls may come from.
Even if an attacker got text into the page, injected `<script>` tags wouldn't run. Angular's
critical-CSS step adds a small inline script to `index.html`, which `script-src 'self'` blocks, so
that step is turned off in `angular.json`. Lighthouse barely changed. Styles still need
`'unsafe-inline'`, because Angular injects component styles as `<style>` tags at runtime.

### Deploying from CI
- **Two jobs:** the `check` job builds and tests, and the `deploy` job `needs: check`. So nothing
  deploys unless everything passed, and it deploys the same artifact, not a rebuild.
- **Secrets and variables:** `secrets.*` are encrypted and hidden from logs (the deploy key).
  `vars.*` are plain settings (the project ID).
- **Skipped until set up:** `if: ... && vars.FIREBASE_PROJECT_ID != ''` skips the job until
  setup is done.
- **Pinned action:** a third-party action that receives a secret is pinned to a commit SHA, not
  a tag that could be moved.

### Firebase emulator
`firebase emulators:start --only hosting --project demo-…` serves `firebase.json` exactly as
Firebase does (rewrites and headers), offline. A `demo-` project ID needs no Google account.

## Phase 8: measuring on the real site

### Test where users are
The local emulator and the live site gave different Lighthouse scores for the same build (91 vs 85
on the demo, phone). Lighthouse's network throttling magnifies whatever the page downloads, and the
real site pulled a 3 MB icon font from Google. Measuring the deployed site found what local runs had
hidden.

### Reading a Lighthouse report
- **Largest Contentful Paint** splits into four phases: time to first byte, load delay, load time
  and render delay.
- **The demo's case:** almost all of it was render delay. The page had to wait for JavaScript and
  fonts before it could draw the title.
- **How the cause was found:** the "network dependency tree" listed every download in order, and
  the 3 MB font stood out.

### Subsetting fonts
Icon fonts map names to glyphs with ligatures: the text `thumb_up` draws the thumb icon. Asking
Google Fonts for only the icons you use (`icon_names=a,b,c`, in alphabetical order) gives a font of
a few KB. The trade-off: a new icon must be added to the list. A script that checks the list
catches it before it ships.

