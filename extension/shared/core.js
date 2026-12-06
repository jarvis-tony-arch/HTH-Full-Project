// HTH shared logic for the website and the extension. Ported from the app
// (mobile/lib/features/reviews: link_parser.dart, cross_platform.dart,
// collector.dart, models.dart, verdict_hero.dart, price_card.dart,
// ask_card.dart, watch_store.dart) so all three give the same answers.
// Plain ES module, no dependencies; tested with node (web-shared/test).

export const SHOPS = {
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  myntra: 'Myntra',
  ajio: 'AJIO',
  nykaa: 'Nykaa',
  croma: 'Croma',
  reliance: 'Reliance Digital',
  youtube: 'YouTube',
};
export const SHAREABLE = ['amazon', 'flipkart', 'myntra', 'ajio'];

export const shopLabel = (p) => SHOPS[p] || p || '';

/** ₹1,29,999 (Indian digit grouping), same as the server's rupees(). */
export function rupees(x) {
  const n = Math.round(Number(x) || 0);
  let s = String(Math.abs(n));
  if (s.length > 3) {
    let head = s.slice(0, -3);
    const tail = s.slice(-3);
    const groups = [];
    while (head.length > 2) {
      groups.unshift(head.slice(-2));
      head = head.slice(0, -2);
    }
    if (head) groups.unshift(head);
    s = `${groups.join(',')},${tail}`;
  }
  return `${n < 0 ? '-' : ''}₹${s}`;
}

export const grouped = (n) => rupees(n).replace('₹', '');

/** "12%", or "<1%" for a share that is above zero but rounds to 0. */
export function pct(share) {
  const x = (Number(share) || 0) * 100;
  return x > 0 && x < 1 ? '<1%' : `${Math.round(x)}%`;
}

export const verdictColor = (c) =>
  ({ green: 'var(--good)', amber: 'var(--caution)', yellow: 'var(--caution)', red: 'var(--bad)' })[c] || 'var(--neutral)';

// ─── Links ─────────────────────────────────────────────────────────────

const host = (u) => u.hostname.toLowerCase().replace(/^(www|m)\./, '');

/** Platform + product id from a full product URL, or null. (identify) */
export function identify(input) {
  let u;
  try {
    u = input instanceof URL ? input : new URL(String(input));
  } catch {
    return null;
  }
  const h = host(u);
  const path = u.pathname;
  const q = (k) => u.searchParams.get(k);
  const mk = (platform, productId) => ({ platform, productId, url: u.href });

  if (h === 'amazon.in' || h === 'amazon.com' || h.endsWith('.amazon.in')) {
    const m = path.match(/\/(?:dp|gp\/product|gp\/aw\/d|product-reviews|gp\/offer-listing)\/([A-Z0-9]{10})(?:[/?]|$)/i);
    const asin = (m && m[1]) || q('asin');
    return asin && /^[A-Z0-9]{10}$/i.test(asin) ? mk('amazon', asin.toUpperCase()) : null;
  }
  if (h === 'flipkart.com' || h.endsWith('.flipkart.com')) {
    const pid = q('pid');
    if (pid && /^[A-Z0-9]{16}$/i.test(pid)) return mk('flipkart', pid.toUpperCase());
    const m = path.match(/\/(?:p|product-reviews)\/(itm[a-z0-9]+)/i);
    return m ? mk('flipkart', m[1]) : null;
  }
  if (h === 'myntra.com') {
    const m = path.match(/\/(\d{6,10})(?:\/buy)?\/?$/) || path.match(/\/reviews\/(\d{6,10})/);
    return m ? mk('myntra', m[1]) : null;
  }
  if (h === 'ajio.com' || h.endsWith('.ajio.com')) {
    const m = path.match(/\/p\/([a-z0-9_-]+)/i) || (q('productCode') || '').match(/^(\d{9}(?:_[a-z0-9]+)?)$/i);
    return m ? mk('ajio', m[1]) : null;
  }
  if (h === 'nykaa.com' || h === 'nykaafashion.com') {
    const m = path.match(/\/p\/(\d+)/);
    return m ? mk('nykaa', m[1]) : null;
  }
  if (h === 'croma.com') {
    const m = path.match(/\/p\/(\d+)/);
    return m ? mk('croma', m[1]) : null;
  }
  if (h === 'reliancedigital.in') {
    const m = path.match(/\/p\/(\d+)/) || path.match(/\/(\d{6,})\/?$/);
    return m ? mk('reliance', m[1]) : null;
  }
  return null;
}

/** A clean product page URL with tracking parameters removed. (canonical) */
export function canonical(link) {
  const u = new URL(link.url);
  switch (link.platform) {
    case 'amazon':
      return `https://www.amazon.in/dp/${link.productId}`;
    case 'myntra':
      return `https://www.myntra.com/${link.productId}`;
    case 'flipkart': {
      const pid = u.searchParams.get('pid');
      const out = new URL(`https://${u.host || 'www.flipkart.com'}${u.pathname}`);
      if (pid) out.searchParams.set('pid', pid);
      return out.href;
    }
    default:
      return `${u.origin}${u.pathname}`;
  }
}

/** "amazon:B09N3ZNHTY", the account's key for a watched product. */
export function productKeyOf(url) {
  const l = identify(url);
  return l ? `${l.platform}:${l.productId}` : null;
}

/** "flipkart_ACCHGG7NBBMK5GGJ", the account's key for a saved check. */
export const checkKeyOf = (link) => `${link.platform}_${link.productId}`;

/** Fills a selector-config URL template for a product. (fillUrl) */
export function fillUrl(template, link, page = 1) {
  let s = template
    .replaceAll('{id}', link.productId)
    .replaceAll('{url}', canonical(link))
    .replaceAll('{page}', String(page));
  if (s.includes('{flipkart_reviews}')) {
    const u = new URL(link.url);
    const path = u.pathname.includes('/p/') ? u.pathname.replace('/p/', '/product-reviews/') : u.pathname;
    const pid = u.searchParams.get('pid') || (link.productId.startsWith('itm') ? null : link.productId);
    const base = new URL(`https://www.flipkart.com${path}`);
    if (pid) base.searchParams.set('pid', pid);
    else base.searchParams.set('x', '1');
    s = s.replaceAll('{flipkart_reviews}', base.href);
  }
  return s;
}

const MISSING_PAGE = new RegExp(
  String.raw`(^|[:|–-]\s*)(page not found|not found|error 404|404)(\s*[:|–-].{0,30})?$` +
    String.raw`|\bpage (could not|couldn'?t|cannot|can'?t) be (found|displayed)\b` +
    String.raw`|\b(sorry|oops)\b.{0,40}\b(could ?n[o']?t|cannot|can'?t|unable to) find\b` +
    String.raw`|\b(page|product|item) (does ?n[o']?t|no longer) exists?\b` +
    String.raw`|^something went wrong`,
  'i',
);
/** Shop error pages ("Page Not Found") must never count as a product. */
export const looksLikeMissingPage = (title) => MISSING_PAGE.test(String(title || '').trim());

// ─── Reviews ───────────────────────────────────────────────────────────

/** Same review seen twice (product page + page 1) has the same key. */
export function reviewKey(platform, r) {
  if (r.id) return `${platform}:${String(r.id).replace(/^.*_(?=R[A-Z0-9]{8,}$)/, '')}`;
  return `${platform}:${Math.round(r.rating || 0)}:${String(r.title || '').toLowerCase()}:${String(r.text || '').toLowerCase()}`;
}

/** Reviews gathered from one listing. (SourceReviews) */
export class Source {
  constructor(link) {
    this.link = link;
    this.platform = link.platform;
    this.meta = null;
    this.reviews = [];
    this.keys = new Set();
    this.state = 'waiting'; // waiting | reading | needsUser | done | failed | skipped
    this.note = '';
    this.signInWouldHelp = false;
  }

  /** Adds new reviews; returns how many were new. */
  addAll(list, sample = '') {
    let n = 0;
    for (const raw of list || []) {
      const r = {
        platform: this.platform,
        id: raw.id || '',
        title: raw.title || '',
        text: raw.text || '',
        rating: Number(raw.rating) || 0,
        date_raw: raw.date_raw || '',
        verified: raw.verified ?? null,
        variant: raw.variant || '',
        helpful: Number(raw.helpful) || 0,
      };
      if (sample || raw.sample) r.sample = sample || raw.sample;
      if (!r.text.trim() && !r.title.trim()) continue;
      const k = reviewKey(this.platform, r);
      if (this.keys.has(k)) continue;
      this.keys.add(k);
      this.reviews.push(r);
      n++;
    }
    return n;
  }

  /** Keep the first non-empty value for each product field. */
  mergeMeta(m) {
    if (!m) return;
    const fresh = {
      platform: this.platform,
      product_id: this.link.productId,
      url: canonical(this.link),
      title: m.title || '',
      brand: m.brand || '',
      model: m.model || '',
      variant: m.variant || '',
      price: m.price ?? null,
      image: m.image || '',
      rating: m.rating ?? null,
      rating_count: m.rating_count ?? null,
      histogram: m.histogram || {},
      specs: m.specs || {},
      fit_summary: m.fit_summary || '',
      ...(Array.isArray(m.survey) && m.survey.length ? { survey: m.survey } : {}),
      ...(m.survey_count != null ? { survey_count: m.survey_count } : {}),
    };
    if (!this.meta) {
      this.meta = fresh;
      return;
    }
    const a = this.meta;
    for (const k of ['title', 'brand', 'model', 'variant', 'image', 'fit_summary']) if (!a[k]) a[k] = fresh[k];
    for (const k of ['price', 'rating', 'rating_count']) if (a[k] == null) a[k] = fresh[k];
    if (!Object.keys(a.histogram || {}).length) a.histogram = fresh.histogram;
    if (!Object.keys(a.specs || {}).length) a.specs = fresh.specs;
  }
}

// ─── Other shops ───────────────────────────────────────────────────────

const NOISE = new Set(('new launch launched latest with and for the of in up to upto buy online best price india pack combo ' +
  'edition official original genuine free offer sale deal hot bestseller sponsored men women').split(' '));
const COLOURS = new Set(('black white blue red green grey gray silver gold pink purple yellow orange brown beige navy ' +
  'maroon olive teal cream charcoal').split(' '));

/** Brand + the first few model-ish words. Mirrors the app and the server. */
export function searchQuery(meta, maxWords = 6) {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[™®]/g, ' ')
    .replace(/[^a-z0-9.+\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const brand = norm(meta.brand).replace(/^(visit the|brand)\s+/, '').replace(' store', '').trim();
  let ws = norm(meta.title).replaceAll('-', ' ').split(' ')
    .filter((w) => w && !NOISE.has(w) && !COLOURS.has(w) && !/^\d{4}$/.test(w));
  if (brand && ws.length && ws[0] === brand) ws = ws.slice(1);
  const keep = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (keep.length >= maxWords) break;
    const next = ws[i + 1] || '';
    if (/^\d+(\.\d+)?(h|hrs?|hours?|mah|gb|tb|w|mm|ml|l|kg|g)$/.test(w)) break;
    if (/^[\d.]+$/.test(w) && /^(h|hrs?|hours?|mah|gb|tb|w|watt|mm|ml|kg)$/.test(next)) break;
    keep.push(w);
  }
  return [...(brand ? [brand] : []), ...keep].join(' ');
}

/** Which shops to look in, from the product's title. (shopsFor) */
export function shopsFor(meta, cfg) {
  const cats = cfg.categories || {};
  const t = ` ${String(meta.title || '').toLowerCase()} `;
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const name of ['fashion', 'beauty']) {
    const c = cats[name];
    if (!c) continue;
    if ((c.words || []).some((w) => new RegExp(`\\b${esc(w)}s?\\b`).test(t))) return c.shops || [];
  }
  if (meta.platform === 'myntra') return (cats.fashion && cats.fashion.shops) || [];
  return (cats.electronics && cats.electronics.shops) || ['amazon', 'flipkart'];
}

export function searchUrl(scfg, query) {
  return String(scfg.url)
    .replaceAll('{q}', encodeURIComponent(query).replace(/%20/g, '+'))
    .replaceAll('{q_dash}', query.replace(/\s+/g, '-'));
}

// ─── Result screen helpers ─────────────────────────────────────────────

/**
 * The few things that matter most in a result, most important first.
 * Same rules and wording as keyPoints() in verdict_hero.dart.
 * Returns [{icon, tone, text, kind, priority}].
 */
export function keyPoints(r, max = 3) {
  const out = [];
  const m = (k) => (r && r[k] && typeof r[k] === 'object' ? r[k] : {});
  const v = m('verdict');
  if (v.score == null) return [];
  const P = (icon, tone, text, kind, priority) => out.push({ icon, tone, text, kind, priority });

  for (const p of r.problems || []) {
    const share = Number(p.share) || 0;
    if ((Number(p.count) || 0) >= 3 && share >= 0.02) {
      const bad = p.severity === 'high';
      P('error', bad ? 'bad' : 'caution', `${pct(share)} of buyers report: ${String(p.label).toLowerCase()}`, 'problem', bad ? 100 : 78);
      break;
    }
  }
  const nasShare = Number(m('not_as_shown').share) || 0;
  if (v.basis !== 'ratings' && nasShare >= 0.06) {
    P('image_not_supported', nasShare >= 0.15 ? 'bad' : 'caution', `${pct(nasShare)} say it isn't like the photo`, 'photo', 90);
  }
  const price = m('price');
  if (price.advice === 'good_time') P('local_offer', 'good', `${price.headline}`, 'price', 74);
  else if (price.advice === 'wait') P('hourglass_bottom', 'caution', `${price.headline}`, 'price', 85);
  const elsewhere = price.elsewhere;
  if (elsewhere && elsewhere.saving != null) {
    P('storefront', 'good', `${rupees(elsewhere.saving)} cheaper on ${elsewhere.label}`, 'cheaper', 72);
  }
  const details = r.details || [];
  const rows = [...details, ...(details.length ? [] : Object.values(m('aspects')))]
    .filter((a) => a && (Number(a.positive) || 0) + (Number(a.negative) || 0) >= 5 && a.positive_share != null);
  const weak = rows.filter((a) => a.positive_share < 0.5).sort((a, b) => a.positive_share - b.positive_share);
  if (weak.length) {
    const a = weak[0];
    P('thumb_down', 'caution', `Complaints about ${String(a.label).toLowerCase()} (${pct(1 - a.positive_share)} unhappy)`, 'weak', 80);
  }
  const strong = rows.filter((a) => a.positive_share >= 0.75).sort((a, b) => (b.mentions || 0) - (a.mentions || 0));
  if (strong.length) {
    const a = strong[0];
    P('thumb_up', 'good', `Buyers like the ${String(a.label).toLowerCase()} (${pct(a.positive_share)} happy)`, 'strong', 70);
  }
  for (const q of r.survey || []) {
    if (q.kind !== 'quality' || q.counts !== true) continue;
    const share = (rx) => (q.answers || []).filter((a) => rx.test(String(a.text))).reduce((s, a) => s + (Number(a.share) || 0), 0);
    const bad = share(/bad|poor/i);
    const good = share(/^(excellent|very good|good)$/i);
    if (bad >= 0.15) P('fact_check', 'caution', `${pct(bad)} of ${q.shop} survey answers rate the quality bad`, 'survey', 76);
    else if (good >= 0.6) P('fact_check', 'good', `${pct(good)} of ${q.shop} survey answers rate the quality good`, 'survey', 68);
  }
  const size = m('size_advice');
  if (size.advice != null) P('straighten', 'neutral', `${size.advice}`, 'size', 60);
  const trust = m('trust');
  if (trust.level === 'low') P('flag', 'bad', 'Many reviews show warning signs', 'trust', 88);
  else if ((Number(trust.suspicious_share) || 0) >= 0.05) {
    P('flag', 'caution', `${pct(trust.suspicious_share)} of reviews show warning signs`, 'trust', 66);
  }
  const p = m('product');
  if (p.rating != null && p.rating_count != null && p.rating_count > 0) {
    P('star', 'neutral', `Rated ${Number(p.rating).toFixed(1)}★ by ${grouped(p.rating_count)} buyers`, 'stars', 10);
  }
  out.sort((a, b) => b.priority - a.priority);
  const seen = new Set();
  return out.filter((k) => !seen.has(k.kind) && seen.add(k.kind)).slice(0, max);
}

/** Starter questions for Ask: the details buyers talk about most. */
export function askStarters(result) {
  const rows = [...(result.details || []), ...Object.values(result.aspects || {})]
    .filter(Boolean)
    .sort((a, b) => (b.mentions || 0) - (a.mentions || 0));
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const label = String(r.label || '').toLowerCase();
    if (!label || (r.mentions || 0) < 3 || seen.has(label)) continue;
    seen.add(label);
    out.push(`How is the ${label}?`);
    if (out.length === 4) break;
  }
  return out;
}

export const priceShows = (p) => p && p.current != null && p.status !== 'unknown';

/** The body the account's watch list stores for a finished check. */
export function watchFromResult(r) {
  const p = r.product || {};
  const url = String(p.url || '');
  const key = productKeyOf(url);
  if (!key) return null;
  const title = String(p.title || '').trim() || 'Product';
  const price = p.price == null ? null : Number(p.price);
  const baseline = {};
  for (const x of r.problems || []) baseline[String(x.key)] = Number(x.share) || 0;
  return {
    key,
    url,
    title: title.slice(0, 300),
    platform: String(p.platform || key.split(':')[0]),
    image: String(p.image || '').slice(0, 1000),
    category: String((r.category && r.category.key) || 'general'),
    start_price: price,
    baseline,
  };
}

/** "2 min ago", "3 h ago", "5 Dec". */
export function timeAgo(date, now = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const s = Math.max(0, (now - d) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** HTML-escape untrusted text (review text, titles) before it reaches the page. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Only http(s) links may become hrefs. */
export function safeUrl(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch {
    return '';
  }
}
