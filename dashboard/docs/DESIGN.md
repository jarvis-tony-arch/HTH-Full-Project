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
