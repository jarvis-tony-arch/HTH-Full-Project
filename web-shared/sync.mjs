// Copies the shared look and logic into the website and the extension, and
// the app's own page reader + selectors into the extension, so all three
// stay identical. Run after editing web-shared/ or mobile/assets/:
//   node web-shared/sync.mjs        (or: npm run sync, from web-shared/)
//   node web-shared/sync.mjs --check   (fails if a copy is out of date)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shared = ['theme.css', 'result.css', 'core.js', 'api.js', 'result-view.js', 'logo.svg'];
const jobs = [];
for (const target of ['website', 'extension']) {
  for (const f of shared) jobs.push([join(root, 'web-shared', f), join(root, target, 'shared', f)]);
}
jobs.push([join(root, 'mobile/assets/extract.js'), join(root, 'extension/extract.js')]);
jobs.push([join(root, 'mobile/assets/review_selectors.json'), join(root, 'extension/review_selectors.json')]);

const check = process.argv.includes('--check');
let stale = 0;
for (const [from, to] of jobs) {
  const src = readFileSync(from);
  const same = existsSync(to) && Buffer.compare(readFileSync(to), src) === 0;
  if (same) continue;
  stale++;
  if (check) {
    console.error(`out of date: ${to.slice(root.length + 1)}`);
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, src);
  console.log(`copied ${from.slice(root.length + 1)} -> ${to.slice(root.length + 1)}`);
}
if (check && stale) process.exit(1);
console.log(stale ? (check ? '' : `${stale} file(s) updated`) : 'all copies up to date');
