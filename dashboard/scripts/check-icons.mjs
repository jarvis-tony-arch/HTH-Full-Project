// The icon font in src/index.html is cut down to the icons the app uses
// (Google Fonts `icon_names=`): about 30 icons instead of a 3 MB font.
// This check fails when code uses an icon the font request doesn't include,
// which would otherwise show up as plain text such as "thumb_up".
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

const used = new Set();
const quoted = (text) => [...text.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);

for (const file of files('src/app')) {
  if (!/\.(ts|html)$/.test(file) || file.endsWith('.spec.ts')) continue;
  const src = readFileSync(file, 'utf-8');
  // <mat-icon>name</mat-icon> and <mat-icon>{{ cond ? 'a' : 'b' }}</mat-icon>
  for (const [, body] of src.matchAll(/<mat-icon[^>]*>([\s\S]*?)<\/mat-icon>/g)) {
    const text = body.trim();
    if (/^[a-z0-9_]+$/.test(text)) used.add(text);
    else quoted(text).forEach((n) => used.add(n));
  }
  // icon="name" on <hth-state-panel>, `icon: 'name'` in maps, `icon = input('name')`
  for (const [, n] of src.matchAll(/\bicon="([a-z0-9_]+)"/g)) used.add(n);
  for (const [, n] of src.matchAll(/\bicon: '([a-z0-9_]+)'/g)) used.add(n);
  for (const [, n] of src.matchAll(/\bicon = input\('([a-z0-9_]+)'\)/g)) used.add(n);
  // const ICONS = { good: 'thumb_up', ... }
  for (const [, map] of src.matchAll(/const ICONS = \{([^}]*)\}/g))
    quoted(map).forEach((n) => used.add(n));
}

const html = readFileSync('src/index.html', 'utf-8');
const listed = new Set(
  (html.match(/icon_names=([a-z0-9_,]+)/)?.[1] ?? '').split(',').filter(Boolean),
);
const sorted = [...listed].join(',') === [...listed].sort().join(',');

const missing = [...used].filter((n) => !listed.has(n)).sort();
const unused = [...listed].filter((n) => !used.has(n)).sort();

if (!sorted)
  console.error(
    'icon_names in src/index.html must be in alphabetical order (Google Fonts requires it).',
  );
if (missing.length)
  console.error(`Icons used but missing from icon_names in src/index.html: ${missing.join(', ')}`);
if (unused.length)
  console.warn(`Icons in icon_names that nothing uses (can be removed): ${unused.join(', ')}`);
if (!sorted || missing.length) process.exit(1);
console.log(`Icon font: all ${used.size} icons the app uses are included.`);
