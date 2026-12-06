// node --test web-shared/test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  identify, canonical, fillUrl, searchQuery, shopsFor, searchUrl, rupees, pct, keyPoints, askStarters,
  Source, reviewKey, looksLikeMissingPage, productKeyOf, checkKeyOf, watchFromResult, esc, safeUrl, priceShows,
} from '../core.js';

const fixture = (n) => JSON.parse(readFileSync(new URL(`../fixtures/${n}.json`, import.meta.url), 'utf8'));
const selectors = JSON.parse(readFileSync(new URL('../../mobile/assets/review_selectors.json', import.meta.url), 'utf8'));

test('identify: same cases as the app (link_parser_test.dart)', () => {
  const a = identify('https://www.amazon.in/boAt-Airdopes/dp/B09N3ZNHTY/ref=sr_1_1?tag=x');
  assert.equal(a.platform, 'amazon');
  assert.equal(a.productId, 'B09N3ZNHTY');
  assert.equal(canonical(a), 'https://www.amazon.in/dp/B09N3ZNHTY');
  assert.equal(identify('https://m.amazon.in/gp/aw/d/B0CHX1W1XY').productId, 'B0CHX1W1XY');
  const f = identify('https://www.flipkart.com/boat-airdopes/p/itm123?pid=ACCG6UFDFGHTZB8J&lid=x&marketplace=FLIPKART');
  assert.equal(f.productId, 'ACCG6UFDFGHTZB8J');
  assert.deepEqual([...new URL(canonical(f)).searchParams.keys()], ['pid']);
  assert.equal(identify('https://dl.flipkart.com/s/p/itmabc123').productId, 'itmabc123');
  assert.equal(identify('https://www.myntra.com/tshirts/roadster/roadster-men-black/12345678/buy').productId, '12345678');
  assert.equal(identify('https://www.ajio.com/netplay-men-slim-fit/p/444007099_navy').productId, '444007099_navy');
  assert.equal(identify('https://www.croma.com/apple-iphone/p/301234').platform, 'croma');
  assert.equal(identify('https://www.amazon.in/s?k=earbuds'), null);
  assert.equal(identify('https://example.com/p/123'), null);
  assert.equal(identify('not a url'), null);
});

test('keys match the app and the account', () => {
  const f = identify('https://www.flipkart.com/x/p/itm1?pid=ACCHGG7NBBMK5GGJ');
  assert.equal(checkKeyOf(f), 'flipkart_ACCHGG7NBBMK5GGJ');
  assert.equal(productKeyOf('https://www.amazon.in/dp/B09N3ZNHTY'), 'amazon:B09N3ZNHTY');
});

test('fillUrl builds review page addresses from the selector config', () => {
  const f = identify('https://www.flipkart.com/boat-airdopes-141-gen-2/p/itm619afae0c5b89?pid=ACCHGG7NBBMK5GGJ');
  const url = fillUrl(selectors.platforms.flipkart.reviews_url, f, 2);
  assert.match(url, /^https:\/\/www\.flipkart\.com\/boat-airdopes-141-gen-2\/product-reviews\/itm619afae0c5b89\?pid=ACCHGG7NBBMK5GGJ/);
  assert.match(url, /page=2/);
  const a = identify('https://www.amazon.in/dp/B09N3ZNHTY');
  assert.ok(fillUrl(selectors.platforms.amazon.product_url, a).includes('B09N3ZNHTY'));
});

test('searchQuery gives the queries seen in the app logs', () => {
  assert.equal(searchQuery({
    brand: 'boAt',
    title: 'boAt Airdopes 141 Gen 2, 4 Mics ENx Tech,48H Battery,ASAP Charge,Low Latency,BT v5.4 Bluetooth',
  }), 'boat airdopes 141 gen 2 4 mics');
  assert.equal(searchQuery({ brand: 'Netplay', title: 'Men Slim Fit Cotton Shirt with Patch Pocket' }),
    'netplay slim fit cotton shirt patch pocket');
});

test('shopsFor picks shops by product type', () => {
  const shirt = shopsFor({ title: 'Men Slim Fit Cotton Shirt', platform: 'ajio' }, selectors);
  assert.ok(shirt.includes('myntra'));
  const buds = shopsFor({ title: 'boAt Airdopes 141 earbuds', platform: 'flipkart' }, selectors);
  assert.ok(buds.includes('amazon'));
  assert.equal(searchUrl({ url: 'https://www.amazon.in/s?k={q}' }, 'boat airdopes 141'), 'https://www.amazon.in/s?k=boat+airdopes+141');
});

test('money and shares are written like the app', () => {
  assert.equal(rupees(129999), '₹1,29,999');
  assert.equal(rupees(799), '₹799');
  assert.equal(rupees(7285), '₹7,285');
  assert.equal(pct(0.004), '<1%');
  assert.equal(pct(0.77), '77%');
});

test('Source drops repeats and keeps the first product details', () => {
  const s = new Source(identify('https://www.amazon.in/dp/B09N3ZNHTY'));
  const r = { id: 'R21KDXXXXXXXX', text: 'Good', rating: 5 };
  assert.equal(s.addAll([r, { ...r, id: 'carouselModal_IMAGE_R21KDXXXXXXXX' }, { text: '', title: '' }]), 1);
  assert.equal(reviewKey('amazon', { text: 'Nice', rating: 4 }), 'amazon:4::nice');
  s.mergeMeta({ title: 'Earbuds', price: null });
  s.mergeMeta({ title: 'Other', price: 799 });
  assert.equal(s.meta.title, 'Earbuds');
  assert.equal(s.meta.price, 799);
  assert.equal(s.meta.url, 'https://www.amazon.in/dp/B09N3ZNHTY');
});

test('error pages are not products', () => {
  assert.ok(looksLikeMissingPage('Amazon.in: Page Not Found'));
  assert.ok(!looksLikeMissingPage('boAt Airdopes 141 with 404 mode'));
});

test('key points from a real result read like the app', () => {
  const r = fixture('flipkart_MOBH4ZG3Z5NCBW2H');
  const k = keyPoints(r);
  assert.ok(k.length >= 1 && k.length <= 3);
  for (let i = 1; i < k.length; i++) assert.ok(k[i - 1].priority >= k[i].priority);
  assert.equal(new Set(k.map((x) => x.kind)).size, k.length);
  assert.deepEqual(keyPoints({ verdict: { score: null } }), []);
});

test('Ask starters and the watch body', () => {
  const r = fixture('flipkart_ACCHGG7NBBMK5GGJ');
  const s = askStarters(r);
  assert.ok(s.length > 0 && s.every((q) => /^How is the .+\?$/.test(q)));
  const w = watchFromResult(r);
  assert.equal(w.key, 'flipkart:ACCHGG7NBBMK5GGJ');
  assert.equal(w.platform, 'flipkart');
  assert.ok(priceShows(r.price));
});

test('untrusted text is escaped and only web links pass', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>"\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://www.flipkart.com/x'), 'https://www.flipkart.com/x');
});
