// End-to-end check of the extension's pipeline (extension/job.js) without a
// browser: a fake reader plays back real reviews the app collected
// (backend/eval/data), while matching, opinions and the analysis run on the
// live server. Run from the repo root:
//   node web-shared/live/job-live.mjs [backend/eval/data/<file>.json]
import { readFileSync } from 'node:fs';
import { Job } from '../../extension/job.js';
import { identify } from '../../extension/shared/core.js';

// --slow: each page takes 3 s to load, like a real shop page.
const slow = process.argv.includes('--slow');
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'backend/eval/data/flipkart_ACCHGG7NBBMK5GGJ.json';
const data = JSON.parse(readFileSync(file, 'utf8'));
const cfg = JSON.parse(readFileSync('extension/review_selectors.json', 'utf8'));
const src = data.sources[0];
const normal = src.reviews.filter((r) => !r.sample);
const critical = src.reviews.filter((r) => r.sample === 'critical');
const urls = [];

/** Plays a shop: product page, review pages, critical pages, search pages. */
class FakeReader {
  constructor() {
    this.url = '';
  }
  async load(url) {
    this.url = url;
    urls.push(url);
    if (slow) await new Promise((r) => setTimeout(r, 3000));
    return true;
  }
  async call(action, pcfg, opts = {}) {
    const u = new URL(this.url);
    const page = Number(u.searchParams.get('page') || 1);
    const mine = identify(this.url);
    if (action === 'search') return { blocked: null, url: this.url, results: [] };
    if (action === 'probe') return { blocked: null, ready: 'complete' };
    if (action === 'api') return { blocked: null, reviews: normal.slice((page - 1) * 10, page * 10) };
    if (action !== 'extract') return { blocked: null };
    if (!mine || mine.platform !== src.platform) return { blocked: null, url: this.url, meta: null, reviews: [] };
    const isCritical = /NEGATIVE_FIRST|sort=lowest|critical/i.test(this.url);
    const isReviews = /product-reviews|reviews/i.test(u.pathname) || u.searchParams.has('sortOrder');
    const list = isCritical
      ? critical.slice((page - 1) * 10, page * 10)
      : isReviews
        ? normal.slice(5 + (page - 1) * 10, 5 + page * 10)
        : normal.slice(0, 5);
    return { blocked: null, url: this.url, meta: opts.meta ? src.meta : null, reviews: list };
  }
  async reveal() {}
  dispose() {}
}

const link = identify(src.url);
let updates = 0;
const job = new Job(link, 1, () => updates++, { readerFactory: () => new FakeReader(), cfg });
const t0 = Date.now();
await job.start();
const body = job.requestBody();
console.log(`stage=${job.stage} in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${updates} updates`);
console.log(`read ${job.total} reviews (app collected ${src.reviews.length}); critical tagged: ${body.sources[0].reviews.filter((r) => r.sample).length}`);
console.log(`query="${job.query}" searched=${JSON.stringify(job.shopSearch)} match="${job.matchSummary}"`);
console.log(`pages opened: ${urls.length}`, urls.slice(0, 4));
if (job.stage !== 'done') {
  console.error('FAILED:', job.problem);
  process.exit(1);
}
const v = job.analysis.verdict;
console.log(`verdict: ${v.label} (${v.score}) — ${v.sentence}`);
console.log(`problems: ${(job.analysis.problems || []).map((p) => p.key).join(', ')}`);
