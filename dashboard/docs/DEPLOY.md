# Deploying HTH Insights to Firebase Hosting

The dashboard is a static site: `ng build` makes HTML, JS and CSS that any static host can serve.
Firebase Hosting serves it over HTTPS from a CDN, for free on the Spark plan.

## How a deploy happens

```
push to main ──► Dashboard CI: format · lint · typecheck · unit tests · build · e2e
                         │ all green
                         ▼
                 deploy job: takes the exact build that passed
                         │ FirebaseExtended/action-hosting-deploy
                         ▼
                 https://<project-id>.web.app   (live)
```

- **Which build goes live:** the deploy job doesn't rebuild. It downloads the `dashboard-dist`
  artifact the checks produced, so what goes live is exactly what was tested.
- **When it runs:** on a push to `main` that changes `dashboard/`, or from **Actions → Dashboard
  CI → Run workflow** on `main`. It is skipped until `FIREBASE_PROJECT_ID` is set, so CI stays
  green before setup.
- **Pull requests:** they run the checks but never deploy.
- **Settings:** `dashboard/firebase.json` has the hosting settings (see "What firebase.json does"
  below).

## One-time setup

You'll need about 15 minutes. Nothing secret is ever committed: the key goes only into GitHub's
encrypted secrets.

### 1. Create the Firebase project
1. Open <https://console.firebase.google.com> → **Create a project**.
2. Name it, e.g. `hth-insights`. Firebase shows the **project ID** under the name (it may add a
   suffix such as `hth-insights-1a2b3`). Write it down: it becomes your URL,
   `https://<project-id>.web.app`.
3. Google Analytics: not needed, so turn it off.
4. In the project: **Build → Hosting → Get started**. Click through the steps; you don't need to
   run the commands it shows. That's all on the free Spark plan; no billing account is needed.

### 2. Create a deploy key (service account)
A service account is a robot Google account that GitHub Actions uses to deploy, with permission
for Hosting only.

1. Open <https://console.cloud.google.com/iam-admin/serviceaccounts> and pick the same project at
   the top.
2. **Create service account**. Name: `github-deploy`. Then **Create and continue**.
3. Role: **Firebase Hosting Admin**. Then **Continue**, then **Done**.
4. Open the new account → **Keys → Add key → Create new key → JSON**. A `.json` file downloads.
   It is a password: don't commit it, email it or paste it anywhere except step 3 below.

### 3. Give GitHub the key and the project ID
In the repository on GitHub: **Settings → Secrets and variables → Actions**.

- **Secrets** tab → **New repository secret**. Name: `FIREBASE_SERVICE_ACCOUNT`. Value: the
  whole content of the downloaded `.json` file.
- **Variables** tab → **New repository variable**. Name: `FIREBASE_PROJECT_ID`. Value: the
  project ID from step 1. It isn't secret, because it's in the URL.

Or from a terminal in the repository folder:

```powershell
gh secret set FIREBASE_SERVICE_ACCOUNT -f "C:\path\to\downloaded-key.json"
```

```powershell
gh variable set FIREBASE_PROJECT_ID --body "your-project-id"
```

Then delete the downloaded key file. If it's ever exposed, delete that key in the Google Cloud
console (step 2.4) and make a new one.

### 4. Let the dashboard call the backend (CORS)
Browsers only let `https://<project-id>.web.app` call the HTH API if the backend allows that
origin. The backend reads the list from an environment variable (`backend/app/cors.py`); no code
change is needed.

1. Open the backend service in the Render dashboard → **Environment**.
2. Add or edit `CORS_ORIGINS`:
   ```
   https://<project-id>.web.app,https://<project-id>.firebaseapp.com
   ```
   If it already has other origins (a hosted website), keep them and add these after a comma.
3. Save. Render redeploys the backend by itself.

The Android app and the Chrome extension don't use CORS, so this can't break them.

### 5. Deploy
**Actions → Dashboard CI → Run workflow** on `main`, or push a dashboard change. When the deploy
job finishes, its link (the `production` environment) opens the live site.

## Checking a deploy
- Open `https://<project-id>.web.app/demo` in a private window. The demo should load with no
  account, and an Ask question should be answered. The answer comes from the backend, so this
  also checks CORS.
- Sign in at `/signin` with an HTH account and open a check. The price history comes from the
  backend.
- If Ask or sign-in says it **couldn't reach HTH**, check step 4. The browser console will show a
  CORS error.

## What firebase.json does
| Setting | Why |
|---|---|
| Rewrite `**` → `/index.html` | Angular handles the routes, so `/demo` or `/checks/abc` opened directly (or refreshed) still loads the app. |
| `index.html` and pages: `Cache-Control: no-cache` | Browsers check for a new version on every visit, so a deploy shows up at once. |
| `*.js`, `*.css`: one year, `immutable` | Their names contain a content hash (`main-24ZKMSI5.js`), so a changed file always has a new name. |
| `assets/**`: one hour | The demo result changes rarely and isn't hashed. |
| Content-Security-Policy | Scripts only from the site itself. The API is only on the Render backend. Styles from the site and Google Fonts. Images over HTTPS (shop product photos). The page can't be framed. |
| `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS | Standard hardening; the site needs no camera, microphone or location. |

If the backend URL ever changes, update it in both `src/environments/environment.ts` and the
`connect-src` part of the Content-Security-Policy in `firebase.json`.

## Running it locally like Firebase
```powershell
npm run build
```

```powershell
npx firebase-tools emulators:start --only hosting --project demo-hth-insights
```

Then open <http://127.0.0.1:5000>. The `demo-` project name runs everything offline, with no
Google account. The local build calls the live backend, which only allows the origins in step 4,
so sign-in and Ask won't work on port 5000. The demo page and all the headers can be checked.
