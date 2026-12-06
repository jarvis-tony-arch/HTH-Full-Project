// The result screen for the website and the extension: same cards, order,
// words and rules as the app's result_screen.dart. Every piece of text that
// came from a shop page (titles, reviews) goes through esc(); every link
// through safeUrl().

import {
  esc, safeUrl, rupees, pct, shopLabel, verdictColor, keyPoints, askStarters, priceShows, grouped,
} from './core.js';
import { askReviews } from './api.js';

const icon = (name, cls = '') => `<span class="ms ${cls}" aria-hidden="true">${name}</span>`;
const tone = { good: 'var(--good)', caution: 'var(--caution)', bad: 'var(--bad)', neutral: 'var(--cream200)' };

function cardTitle(ic, title, subtitle) {
  return `<div class="card-title"><div class="chip">${icon(ic)}</div><div><h3>${esc(title)}</h3>${
    subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div></div>`;
}
const card = (ic, title, subtitle, body, extra = '') =>
  `<section class="glass-card ${extra}">${title ? cardTitle(ic, title, subtitle) : ''}${body}</section>`;
const fill = (value, color = 'var(--coral500)', order = 0) =>
  `<div class="fillbar"><i data-w="${Math.max(0, Math.min(1, value)) * 100}" data-order="${order}" style="background:${color}"></i></div>`;

function quoteTile(q) {
  const r = q.rating != null ? `${Math.round(q.rating)}★` : '';
  return `<div class="quote"><p>“${esc(q.text)}”</p><small>${esc([r, shopLabel(q.platform)].filter(Boolean).join(' · '))}</small></div>`;
}

// ─── Sheet (bottom sheet on phones, dialog on wide screens) ────────────

export function showSheet(title, subtitle, html) {
  const back = document.createElement('div');
  back.className = 'sheet-backdrop';
  back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="handle"></div>
    <div style="display:flex;align-items:flex-start;gap:12px">
      <div style="flex:1"><h3 class="title-lg">${esc(title)}</h3>${subtitle ? `<p class="muted" style="margin:4px 0 0">${esc(subtitle)}</p>` : ''}</div>
      <button class="icon-btn" data-close aria-label="Close">${icon('close')}</button>
    </div>
    <div style="margin-top:14px">${html}</div></div>`;
  const close = () => {
    back.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  back.querySelector('[data-close]').focus();
  return close;
}

function showQuotes(title, positive = [], negative = []) {
  let html = '';
  if (negative.length) html += `<p class="strong" style="margin:0 0 8px">Complaints</p>${negative.map(quoteTile).join('')}<div style="height:8px"></div>`;
  if (positive.length) html += `<p class="strong" style="margin:0 0 8px">Praise</p>${positive.map(quoteTile).join('')}`;
  if (!html) html = '<p class="muted">No quotes to show.</p>';
  showSheet(title, 'Real words from buyers', html);
}

export function toast(text) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// ─── Cards ─────────────────────────────────────────────────────────────

function verdictHero(r, demo) {
  const v = r.verdict || {};
  const score = v.score;
  const color = verdictColor(v.color);
  const conf = r.confidence || {};
  const per = (r.stats && r.stats.per_platform) || {};
  const shops = Object.keys(per).map(shopLabel).join(', ');
  const n = r.reviews_analysed || 0;
  let basis = conf.basis === 'ratings' || !shops ? `${conf.text || ''}` : `Based on ${n} reviews from ${shops}. ${conf.text || ''}`;
  // The server can send the same words as the sentence (e.g. "not enough
  // reviews"): show them once.
  if (basis.trim() === String(v.sentence || '').trim()) basis = '';
  const R = 132 / 2 - 7; // stroke 10, inset 2
  const C = 2 * Math.PI * R;
  return `<section class="vh" aria-label="${esc(`Verdict: ${v.label || ''}${score == null ? '' : `, score ${score} out of 100`}. ${v.sentence || ''}`)}">
    ${demo ? '<span class="badge" style="margin-bottom:10px">Demo</span>' : ''}
    <div class="vh-top" aria-hidden="true">
      <div class="vh-ring" data-score="${score ?? ''}">
        <div class="halo" style="background:radial-gradient(circle, color-mix(in srgb, ${color} 32%, transparent), transparent 70%)"></div>
        <svg viewBox="0 0 132 132">
          <circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--glass-border)" stroke-width="10"/>
          ${score == null ? '' : `<circle class="arc" cx="66" cy="66" r="${R}" fill="none" stroke="${color}" stroke-width="10"
            stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 66 66)"
            data-c="${C}" data-r="${R}"/><circle class="head" r="3" fill="var(--cream50)" cx="66" cy="${66 - R}" opacity="0"/>`}
        </svg>
        <div class="num">${score == null ? `<span class="dash" style="color:${color}">—</span>` : '<b>0</b><small>out of 100</small>'}</div>
      </div>
      <div><div class="vh-label" style="color:${color}">VERDICT</div><div class="vh-title">${esc(v.label || '')}</div></div>
    </div>
    <p class="vh-sentence">${esc(v.sentence || '')}</p>
    ${basis ? `<p class="vh-basis">${esc(basis)}</p>` : ''}
  </section>`;
}

function keyPointsCard(r) {
  const pts = keyPoints(r);
  if (!pts.length) return '';
  const words = ['', 'One thing', 'Two things', 'Three things'];
  return card('auto_awesome', `${words[Math.min(pts.length, 3)]} to know`, null,
    pts.map((k) => `<div class="kp"><div class="dot" style="background:color-mix(in srgb, ${tone[k.tone]} 14%, transparent);color:${tone[k.tone]}">${icon(k.icon)}</div><p>${esc(k.text)}</p></div>`).join(''));
}

function productHeader(p) {
  const img = safeUrl(p.image);
  const title = String(p.title || '').trim() || 'Product';
  const chips = [];
  if (p.platform) chips.push(`<span class="chip2">${icon('storefront')}${esc(shopLabel(p.platform))}</span>`);
  if (p.price != null) chips.push(`<span class="chip2 strong">${icon('sell')}${esc(rupees(p.price))}</span>`);
  if (p.rating != null) {
    const r = Number(p.rating).toFixed(1);
    chips.push(`<span class="chip2">${icon('star')}${esc(p.rating_count > 0 ? `${r} · ${grouped(p.rating_count)}` : r)}</span>`);
  }
  const url = safeUrl(p.url);
  return `<section class="ph">
    ${img ? `<div class="bg" style="background-image:url('${esc(img)}')"></div>` : '<div class="bg" style="background:linear-gradient(135deg,var(--navy700),var(--navy900))"></div>'}
    <div class="shade"></div>
    <div class="row">
      <div class="photo">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : icon('shopping_bag')}</div>
      <div style="flex:1;min-width:0">
        <h2>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" style="color:inherit">${esc(title)}</a>` : esc(title)}</h2>
        ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      </div>
    </div></section>`;
}

function signInForMore(r) {
  const shops = r.signin_needed || [];
  if (!shops.length) return '';
  const shop = shopLabel(shops[0]);
  return card('lock_open', `${shop} shows more reviews when you're signed in`, null,
    `<p style="margin:0 0 16px">This verdict uses the reviews ${esc(shop)} shows to everyone. Sign in to ${esc(shop)} in this browser and check again to read its full review pages.</p>
     <button class="pill primary small" data-action="signin-more" data-shop="${esc(shops[0])}">Sign in for more reviews <span class="dot">${icon('arrow_forward')}</span></button>`,
    'signin-card');
}

function priceCard(price) {
  if (!priceShows(price)) return '';
  const a = price.advice;
  const [color, ic] = a === 'good_time' ? ['var(--good)', 'thumb_up'] : a === 'wait' ? ['var(--caution)', 'hourglass_bottom']
    : a === 'fair' ? ['var(--cream50)', 'horizontal_rule'] : ['var(--label)', price.status === 'unsure' ? 'help' : 'timeline'];
  const shop = price.platform ? shopLabel(price.platform) : null;
  const history = (price.history || []).filter((x) => x && x.price != null);
  const el = price.elsewhere;
  const elUrl = el && safeUrl(el.url);
  return card('sell', 'Should you buy now?', null, `
    <div style="display:flex;align-items:flex-end;gap:8px"><span class="big-num" style="font-size:30px;color:var(--cream50)">${esc(rupees(price.current))}</span>
      <span class="muted" style="padding-bottom:3px">${shop ? `on ${esc(shop)} today` : 'today'}</span></div>
    <div style="display:flex;align-items:center;gap:8px;margin-top:12px;color:${color}">${icon(ic)}<b style="font-size:16px;font-weight:800">${esc(price.headline || '')}</b></div>
    ${price.detail ? `<p style="margin:6px 0 0">${esc(price.detail)}</p>` : ''}
    ${history.length >= 2 ? priceChart(history) : ''}
    ${el && elUrl ? `<a class="pill primary small" style="margin-top:14px" href="${esc(elUrl)}" target="_blank" rel="noopener">${icon('local_offer')}${esc(`${rupees(el.saving)} cheaper on ${el.label}: ${rupees(el.price)}`)}</a>` : ''}
    <p class="muted small" style="margin:10px 0 0">${esc(price.note || '')}</p>`);
}

function priceChart(points) {
  const W = 300, H = 72, pad = 6;
  const ps = points.map((p) => Number(p.price));
  const lo = Math.min(...ps), hi = Math.max(...ps);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, points.length - 1);
  const y = (v) => (hi === lo ? H / 2 : pad + ((hi - v) * (H - pad * 2)) / (hi - lo));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`).join(' ');
  const iLow = ps.indexOf(lo);
  const data = esc(JSON.stringify(points.map((p) => [p.date, p.price])));
  return `<div class="pc-chart" data-points="${data}" role="img" aria-label="Price history">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <path class="line" d="${d}" fill="none" stroke="var(--coral400)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${x(iLow)}" cy="${y(lo)}" r="4" fill="var(--good)"/>
      <circle cx="${x(points.length - 1)}" cy="${y(ps[ps.length - 1])}" r="4" fill="var(--coral500)"/>
      <line class="cursor" x1="0" x2="0" y1="0" y2="${H}" stroke="var(--glass-raised)" stroke-width="1" opacity="0"/>
      <circle class="pick" r="4.5" fill="var(--cream50)" opacity="0"/>
    </svg><div class="tip">Lowest ${esc(rupees(lo))} · tap or drag to see each day</div></div>`;
}

const pctText = (share) => pct(share);

function problemsCard(problems) {
  if (!problems.length) return '';
  return card('report', 'Problems buyers report', 'Share of buyers who mention each one · tap to read them',
    problems.slice(0, 5).map((p, i) => {
      const high = p.severity === 'high';
      return `<button class="tap-row" data-quotes="problem:${i}" aria-label="${esc(`${p.label}: ${pctText(p.share)} of buyers, ${p.count} reviews`)}">
      <span class="ms" aria-hidden="true" style="font-size:22px;color:${high ? 'var(--bad)' : 'var(--caution)'}">${high ? 'error' : 'info'}</span>
      <span class="grow"><b>${esc(p.label)}</b><br><span class="muted small">${esc(p.count)} review${p.count === 1 ? '' : 's'}</span></span>
      <b style="font-size:16px;font-weight:800">${pctText(p.share)}</b>${icon('chevron_right', 'chev')}</button>`;
    }).join(''));
}

function photoCard(nas) {
  const share = Number(nas.share) || 0;
  const level = nas.level || 'low';
  const color = level === 'high' ? 'var(--bad)' : level === 'some' ? 'var(--caution)' : 'var(--good)';
  const head = level === 'high' ? "Many buyers say it isn't like the photo" : level === 'some' ? "Some buyers say it isn't like the photo" : 'Buyers say it looks like the photo';
  const types = nas.types || [];
  return card('photo_library', 'Is it like the photo?', null, `
    <div style="display:flex;align-items:flex-end;gap:10px"><span class="big-num count" data-to="${share * 100}" data-fmt="pct" style="color:${color}">0%</span>
      <span class="muted" style="padding-bottom:4px">of reviews say it's different from the listing</span></div>
    <div style="margin-top:10px">${fill(Math.min(1, share / 0.3), color)}</div>
    <p class="strong" style="margin:10px 0 0">${esc(head)}</p>
    ${types.length ? `<div class="ask-chips">${types.map((t, i) => `<button class="ask-chip" data-quotes="nas:${i}">${esc(`${t.label} · ${t.count}`)}</button>`).join('')}</div>` : ''}`);
}

const ALWAYS_BROAD = new Set(['value', 'delivery', 'authenticity', 'durability']);
function aspectRows(r) {
  const details = r.details || [];
  const enough = (a) => (a.positive || 0) + (a.negative || 0) >= 3;
  const broad = Object.entries(r.aspects || {})
    .filter(([k, a]) => a && enough(a) && (!details.length || ALWAYS_BROAD.has(k)))
    .sort((a, b) => (b[1].mentions || 0) - (a[1].mentions || 0))
    .map(([, a]) => a);
  return [...details.filter(enough), ...broad];
}

function aspectsCard(r) {
  const rows = aspectRows(r);
  const cat = (r.category && r.category.label) || '';
  const title = (r.details || []).length && cat && cat !== 'Product' ? `What buyers say · ${cat}` : 'What buyers say';
  return card('forum', title, rows.length ? 'Tap a row to read real reviews' : 'Not enough detail in the reviews to break this down.',
    rows.map((a, i) => {
      const pos = a.positive || 0, neg = a.negative || 0;
      const share = a.positive_share != null ? a.positive_share : pos + neg ? pos / (pos + neg) : 0;
      return `<button class="tap-row aspect" data-quotes="aspect:${i}" aria-label="${esc(`${a.label}: ${Math.round(share * 100)} percent positive from ${pos + neg} reviews`)}">
        <span class="line"><span class="grow">${esc(a.label)}</span><b>${Math.round(share * 100)}%</b><span class="muted small" style="font-weight:600">&nbsp;happy</span>${icon('chevron_right', 'chev')}</span>
        ${fill(share, 'var(--coral500)', i)}
        <span class="muted small" style="display:block;margin-top:3px">${pos + neg} review${pos + neg === 1 ? '' : 's'} mention this</span></button>`;
    }).join(''));
}

function askCard(r) {
  if (!(r.corpus || []).length) return '';
  const starters = askStarters(r);
  return card('question_answer', 'Ask about this product', null, `
    <form class="ask-row" data-ask>
      <input class="field" name="q" maxlength="200" placeholder="e.g. Is the battery good?" aria-label="Your question" autocomplete="off">
      <button class="icon-btn" style="width:48px;height:48px;flex:none;background:var(--coral500);color:var(--navy950);border:0" aria-label="Ask">${icon('arrow_upward')}</button>
    </form>
    ${starters.length ? `<div class="ask-chips">${starters.map((s) => `<button class="ask-chip" type="button" data-starter="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
    <div data-answer></div>
    <p class="muted small" style="margin:12px 0 0">Answers are counted from these reviews and quote buyers' own words. Nothing is made up.</p>`);
}

function askAnswer(a) {
  const share = a.positive_share;
  const color = share == null ? 'var(--cream50)' : share >= 0.6 ? 'var(--good)' : share > 0.4 ? 'var(--caution)' : 'var(--bad)';
  const q = a.quotes || {};
  const block = (title, list) => (list && list.length ? `<p class="strong" style="margin:12px 0 6px">${title}</p>${list.slice(0, 3).map(quoteTile).join('')}` : '');
  const lines = [a.figures && a.figures.text, a.sizing && a.sizing.text, a.note].filter(Boolean);
  return `<div class="ask-answer reveal">
    <h4 style="color:${color}">${esc(a.headline || '')}</h4>
    <p style="margin:0;color:var(--cream50);line-height:1.4">${esc(a.answer || '')}</p>
    ${share != null ? `<div class="split"><i style="width:${share * 100}%"></i></div>` : ''}
    ${lines.map((l) => `<p class="strong" style="margin:8px 0 0;font-weight:600">${esc(l)}</p>`).join('')}
    ${block('Praise', q.positive)}${block('Complaints', q.negative)}${block('What they wrote', q.all)}
    ${(a.suggestions || []).length && a.status !== 'answer' ? `<p class="muted" style="margin:10px 0 0">Buyers do talk about: ${esc(a.suggestions.join(', '))}</p>` : ''}
    <p class="muted" style="margin:10px 0 0;font-size:12px">${esc(a.basis || '')}</p></div>`;
}

function trustCard(t) {
  const score = t.score;
  const level = t.level || 'unknown';
  const signs = t.signs || [];
  const checked = t.checked || 0, suspicious = t.suspicious_count || 0, share = t.suspicious_share || 0;
  const text = { high: 'Reviews look genuine', medium: 'Mostly genuine, with some warning signs', low: 'Be careful: many reviews look unreliable' }[level] || 'Not enough reviews to judge';
  const p = share * 100;
  const summary = !checked ? '' : !suspicious
    ? `No copy-paste, rewarded or burst reviews among the ${checked} reviews checked.`
    : `${p > 0 && p < 1 ? '<1' : Math.round(p)}% of reviews show warning signs (${suspicious} of ${checked}).`;
  return card('verified_user', 'Can you trust these reviews?', null, `
    <div style="display:flex;align-items:center;gap:12px">
      ${score != null ? `<span><span class="big-num count" data-to="${score}" style="color:var(--cream50)">0</span><span class="muted" style="font-weight:700"> /100</span></span>` : ''}
      <b style="color:var(--cream50)">${esc(text)}</b></div>
    ${score != null ? `<div style="margin-top:10px">${fill(score / 100)}</div>` : ''}
    ${summary ? `<p style="margin:10px 0 0">${esc(summary)}</p>` : ''}
    ${signs.map((s, i) => `<button class="tap-row" data-quotes="sign:${i}">
      <span class="ms" aria-hidden="true" style="font-size:20px;color:${s.strong ? 'var(--caution)' : 'var(--label)'}">${s.strong ? 'flag' : 'info'}</span>
      <span class="grow"><b>${esc(s.label)}</b><br><span class="muted small">${esc(s.explain)}</span></span>
      <b style="font-size:16px;font-weight:800">${esc(s.count)}</b>${icon('chevron_right', 'chev')}</button>`).join('')}
    <p class="muted small" style="margin:6px 0 0">Signs, not proof: HTH never calls a single review fake. Tap a sign to read the reviews.</p>`);
}

function sizeCard(s) {
  if (!s || s.advice == null) return '';
  return card('straighten', 'Size advice', null, `<p class="title-md" style="margin:0">${esc(s.advice)}</p>
    <p class="muted" style="margin:6px 0 0">${esc(s.detail != null ? s.detail : `${s.small} say small · ${s.true_to_size} say true to size · ${s.large} say large`)}</p>
    ${s.shop_summary != null ? `<p class="muted" style="margin:6px 0 0">Shop says: ${esc(s.shop_summary)}</p>` : ''}`);
}

function trendCard(t) {
  const st = t.status || 'unknown';
  const ic = { worse: 'trending_down', better: 'trending_up', stable: 'trending_flat' }[st] || 'help';
  const color = st === 'worse' ? 'var(--bad)' : st === 'better' ? 'var(--good)' : 'var(--label)';
  return card('timeline', 'Lately', null, `<div style="display:flex;align-items:center;gap:10px">
      <span class="ms" aria-hidden="true" style="font-size:28px;color:${color}">${ic}</span><b style="color:var(--cream50);font-size:16px">${esc(t.text || '')}</b></div>
    ${t.recent_rating != null ? `<p class="muted" style="margin:6px 0 0">${esc(`Last 60 days: ${t.recent_rating}★ (${t.recent} reviews) · before: ${t.older_rating}★ (${t.older})`)}</p>` : ''}
    ${(t.aspects || []).map((a) => `<p style="margin:6px 0 0">• ${esc(a.text)}</p>`).join('')}`);
}

function surveyCard(survey) {
  if (!survey.length) return '';
  const first = survey[0];
  return card('fact_check', `${first.shop || 'Shop'} buyer survey`,
    first.count == null ? 'Answers from buyers after delivery' : `${first.count} buyers answered after delivery`,
    survey.map((q) => `<p class="strong" style="margin:0 0 8px">${esc(q.question)}</p>${(q.answers || []).map((a, n) =>
      `<div class="sv-row"><span class="muted">${esc(a.text)}</span>${fill(Number(a.share) || 0, 'var(--coral500)', n)}<b>${Math.round((Number(a.share) || 0) * 100)}%</b></div>`).join('')}<div style="height:10px"></div>`).join('') +
    (survey.some((q) => q.counts === false) ? '<p class="muted small" style="margin:0">Few buyers answered, so this survey is shown but not used in the verdict.</p>' : ''));
}

function platformsCard(xp) {
  const shops = xp.shops || [];
  const gap = xp.gap, cheapest = xp.cheapest;
  const cUrl = cheapest && safeUrl(cheapest.url);
  return card('storefront', 'Across shops', shops.length <= 1 ? "Couldn't find this exact product on other shops" : null,
    shops.map((s) => {
      const url = safeUrl(s.url);
      const meta = [s.listing_rating != null ? `${s.listing_rating}★ overall` : '', (s.reviews_read || 0) > 0 ? `${s.reviews_read} reviews read` : 'rating only'].filter(Boolean).join(' · ');
      return `<div class="shop-row"><div class="grow"><b style="color:var(--cream50)">${esc(s.label)}</b><br><span class="muted small">${esc(meta)}</span></div>
        ${s.price != null ? `<span class="price">${esc(rupees(s.price))}</span>` : ''}
        ${url ? `<a class="icon-btn" style="width:40px;height:40px" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Open ${esc(s.label)}">${icon('open_in_new')}</a>` : ''}</div>`;
    }).join('') +
    (gap ? `<div class="divider"></div><b style="color:var(--cream50)">Big rating gap: ${esc(gap.text)}</b>${(gap.likely_reasons || []).map((w) => `<p class="muted" style="margin:4px 0 0">• ${esc(w)}</p>`).join('')}` : '') +
    (cheapest && cUrl && shops.length > 1 ? `<a class="pill primary small" style="margin-top:12px" href="${esc(cUrl)}" target="_blank" rel="noopener">${icon('local_offer')}${esc((cheapest.tied_with || []).length
      ? `Same price ${rupees(cheapest.price)} on ${cheapest.label} and ${cheapest.tied_with.join(', ')}` : `Cheapest: ${rupees(cheapest.price)} on ${cheapest.label}`)}</a>` : ''));
}

function independentCard(ind) {
  const sources = ind.sources || [];
  return card('smart_display', 'Independent opinions', 'Kept separate from shop reviews',
    (ind.text ? `<b style="color:var(--cream50)">${esc(ind.text)}</b>` : '') +
    sources.map((s) => `<p class="strong" style="margin:10px 0 0;font-weight:800">${esc(s.label)}</p>${
      s.status === 'not_set_up' ? '<p class="muted" style="margin:0">Not connected yet</p>'
        : s.status === 'none_found' ? '<p class="muted" style="margin:0">Nothing found for this product</p>'
          : (s.items || []).map((it) => {
            const u = safeUrl(it.url);
            return u ? `<a class="yt" href="${esc(u)}" target="_blank" rel="noopener">${icon('play_circle')}<span>${esc(it.title)}</span></a>` : '';
          }).join('')}`).join(''));
}

function whyCard(v, quotes) {
  return `<details class="glass-card why"><summary>Why this verdict? ${icon('expand_more')}</summary><div class="body">
    ${(v.reasons || []).map((r) => `<div class="reason">${icon('check')}<span>${esc(r)}</span></div>`).join('')}
    ${quotes.length ? `<p class="muted" style="font-weight:800;margin:8px 0">What buyers wrote</p>${quotes.map(quoteTile).join('')}` : ''}
    ${v.score != null ? `<p class="muted small" style="margin:6px 0 0">Score ${esc(v.score)}/100 from stars, complaints, trust and trend.</p>` : ''}
  </div></details>`;
}

function footer(r, where) {
  const notes = [...new Set((r.stats && r.stats.notes) || [])];
  const sampling = r.sampling && r.sampling.text;
  return `<div>${sampling ? `<p class="muted" style="margin:0 0 6px">Note: ${esc(sampling)}.</p>` : ''}
    ${notes.map((n) => `<p class="muted" style="margin:0 0 6px">Note: ${esc(n)}</p>`).join('')}
    <p class="muted small" style="margin:10px 0 0">${esc(where === 'extension'
      ? 'HTH reads the reviews shown to you on each shop, in your own browser. It never signs in or solves checks for you.'
      : 'HTH reads the reviews shown to you on each shop, on your own device. It never signs in or solves checks for you.')}</p></div>`;
}

// ─── Screen ────────────────────────────────────────────────────────────

/**
 * Renders a result into [root]. opts: { demo, where: 'website'|'extension',
 * onAction(name, data) } for buttons the host handles (sign in for more).
 */
export function renderResult(root, r, opts = {}) {
  const v = r.verdict || {};
  const noVerdict = v.score == null;
  const ratingsOnly = v.basis === 'ratings';
  const problems = r.problems || [];
  const survey = (r.survey || []).filter(Boolean);
  const nas = r.not_as_shown || {};
  const trust = r.trust || {};
  const xp = r.cross_platform || {};
  const parts = [
    verdictHero(r, opts.demo),
    keyPointsCard(r),
    productHeader(r.product || {}),
    opts.demo ? '' : signInForMore(r),
    priceCard(r.price || {}),
  ];
  if (!noVerdict) {
    parts.push('<p class="section-title">The details</p>', problemsCard(problems));
    if (!ratingsOnly) parts.push(photoCard(nas), aspectsCard(r));
    parts.push(askCard(r));
    if (!ratingsOnly) parts.push(trustCard(trust));
    parts.push(sizeCard(r.size_advice));
    if (!ratingsOnly) parts.push(trendCard(r.trend || {}));
  }
  parts.push(surveyCard(survey), '<p class="section-title">Shops &amp; opinions</p>', platformsCard(xp), independentCard(xp.independent || {}));
  if (!noVerdict) parts.push(whyCard(v, r.quotes || []));
  parts.push(footer(r, opts.where));

  root.classList.add('result');
  root.innerHTML = parts.filter(Boolean).map((html, i) => `<div class="reveal" style="animation-delay:${Math.min(i, 12) * 70}ms">${html}</div>`).join('');

  wire(root, r, opts);
  animate(root);
}

function wire(root, r, opts) {
  const rows = aspectRows(r);
  root.addEventListener('click', (e) => {
    const qb = e.target.closest('[data-quotes]');
    if (qb) {
      const [kind, i] = qb.dataset.quotes.split(':');
      const n = Number(i);
      if (kind === 'problem') showQuotes(r.problems[n].label, [], r.problems[n].examples || []);
      if (kind === 'nas') showQuotes(r.not_as_shown.types[n].label, [], r.not_as_shown.types[n].examples || []);
      if (kind === 'aspect') {
        const q = rows[n].quotes || {};
        showQuotes(rows[n].label, q.positive || [], q.negative || []);
      }
      if (kind === 'sign') {
        const s = r.trust.signs[n];
        const ex = s.examples || [];
        showSheet(s.label, s.explain, ex.length ? ex.map(quoteTile).join('') : '<p class="muted">No reviews to show.</p>');
      }
      return;
    }
    const st = e.target.closest('[data-starter]');
    if (st) {
      const form = root.querySelector('[data-ask]');
      form.q.value = st.dataset.starter;
      form.requestSubmit();
      return;
    }
    const act = e.target.closest('[data-action]');
    if (act && opts.onAction) opts.onAction(act.dataset.action, act.dataset);
  });

  const form = root.querySelector('[data-ask]');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const question = form.q.value.trim();
      const out = root.querySelector('[data-answer]');
      if (!question || form.dataset.busy) return;
      form.dataset.busy = '1';
      out.innerHTML = '<div class="ask-answer"><div class="skeleton"><i style="width:45%"></i><i style="width:95%"></i><i style="width:80%"></i><i style="width:60%"></i></div></div>';
      const a = await askReviews(question, r.corpus || [], String((r.category && r.category.key) || 'general'));
      delete form.dataset.busy;
      out.innerHTML = a ? askAnswer(a) : `<div class="ask-answer"><p style="margin:0">Couldn't reach HTH to answer that. Check your internet and try again.</p></div>`;
    });
  }

  root.querySelectorAll('.pc-chart').forEach(wireChart);
}

function wireChart(el) {
  const pts = JSON.parse(el.dataset.points);
  const svg = el.querySelector('svg');
  const tip = el.querySelector('.tip');
  const cursor = svg.querySelector('.cursor');
  const pick = svg.querySelector('.pick');
  const line = svg.querySelector('.line');
  try {
    line.style.setProperty('--len', String(line.getTotalLength() + 2));
  } catch {
    /* not rendered yet: no draw-in */
  }
  const W = 300, H = 72, pad = 6;
  const ps = pts.map((p) => Number(p[1]));
  const lo = Math.min(...ps), hi = Math.max(...ps);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, pts.length - 1);
  const y = (v) => (hi === lo ? H / 2 : pad + ((hi - v) * (H - pad * 2)) / (hi - lo));
  const at = (clientX) => {
    const b = svg.getBoundingClientRect();
    const fx = ((clientX - b.left) / b.width) * W;
    let i = Math.round(((fx - pad) / (W - pad * 2)) * (pts.length - 1));
    i = Math.max(0, Math.min(pts.length - 1, i));
    cursor.setAttribute('x1', x(i));
    cursor.setAttribute('x2', x(i));
    cursor.setAttribute('opacity', '1');
    pick.setAttribute('cx', x(i));
    pick.setAttribute('cy', y(ps[i]));
    pick.setAttribute('opacity', '1');
    const d = new Date(pts[i][0]);
    const day = Number.isNaN(d.getTime()) ? pts[i][0] : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    tip.textContent = `${day} · ${rupees(ps[i])}`;
  };
  el.addEventListener('pointermove', (e) => at(e.clientX));
  el.addEventListener('pointerdown', (e) => at(e.clientX));
}

/** Ring sweep + count-up, number count-ups and fill bars, once on screen. */
function animate(root) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => {
    root.querySelectorAll('.fillbar > i').forEach((b) => {
      b.style.transitionDelay = `${300 + Number(b.dataset.order || 0) * 90}ms`;
      b.style.width = `${b.dataset.w}%`;
    });
  });
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const run = (ms, delay, step, done) => {
    if (reduce) {
      step(1);
      if (done) done();
      return;
    }
    const t0 = performance.now() + delay;
    const tick = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / ms));
      step(ease(t));
      if (t < 1) requestAnimationFrame(tick);
      else if (done) done();
    };
    requestAnimationFrame(tick);
  };
  const ring = root.querySelector('.vh-ring');
  if (ring && ring.dataset.score !== '') {
    const score = Number(ring.dataset.score);
    const arc = ring.querySelector('.arc');
    const head = ring.querySelector('.head');
    const num = ring.querySelector('.num b');
    const C = Number(arc.dataset.c), R = Number(arc.dataset.r);
    ring.classList.add('on');
    run(1100, 280, (k) => {
      const v = (score / 100) * k;
      arc.setAttribute('stroke-dashoffset', String(C * (1 - v)));
      const a = -Math.PI / 2 + v * Math.PI * 2;
      head.setAttribute('cx', String(66 + Math.cos(a) * R));
      head.setAttribute('cy', String(66 + Math.sin(a) * R));
      head.setAttribute('opacity', v > 0 ? '1' : '0');
      num.textContent = String(Math.round(score * k));
    }, () => {
      if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(12); // the app's light tick, where the device supports it
    });
  }
  root.querySelectorAll('.count').forEach((el) => {
    const to = Number(el.dataset.to);
    run(1000, 350, (k) => {
      el.textContent = el.dataset.fmt === 'pct' ? `${Math.round(to * k)}%` : String(Math.round(to * k));
    });
  });
}
