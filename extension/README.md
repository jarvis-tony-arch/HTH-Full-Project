# HTH Chrome extension

Does what the app does, next to the shop page in a side panel: reads the reviews, looks for the product on other shops, gives a verdict, and supports Ask, price watch and History. It uses the same HTH account as the app and the website.

## Load it

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this `extension` folder (or the unzipped `HTH-extension` folder from the website's Get HTH page).
3. Open a product on Amazon, Flipkart, Myntra or AJIO. Then click **Check with HTH** at the bottom right of the page, or click the HTH icon in the toolbar.

## How it reads

- Reading runs in background tabs, grouped and collapsed under **HTH reading**. They close when the check is done, or when you close the panel.
- These tabs use your own browser session and run the app's own `extract.js`.
- It never signs in or solves checks for you:
  - If a shop shows a sign-in page, HTH carries on with the reviews it already has.
  - If a shop asks "are you a person?", HTH shows you that tab.

## Files

| File | What it does |
|------|--------------|
| `sidepanel.html`, `sidepanel.js`, `sidepanel.css` | The screens: home, waiting, result, History, account |
| `job.js` | Port of the app's `AnalysisJob` and `SourceCollector` |
| `reader.js` | Background-tab page reader (the app's `PageReader`) |
| `content.js` | The "Check with HTH" button |
| `background.js` | Opens the panel and tidies up reading tabs |

`shared/`, `extract.js` and `review_selectors.json` are copies. Don't edit them here. Edit the originals in `web-shared/` and `mobile/assets/`, then run `node web-shared/sync.mjs`.

## Tests without Chrome

- Run `node web-shared/live/job-live.mjs` from the repo root.
- It plays back real collected reviews through `job.js` and gets a verdict from the live server.

The website's download zip is built with `py -3.11 web-shared/make_downloads.py`. That also copies in the release APK.
