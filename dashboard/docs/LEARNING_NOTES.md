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
