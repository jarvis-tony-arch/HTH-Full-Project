// HTH side panel: the app's screens next to the shop page. Home (the product
// in this tab), the waiting screen, the result, History and the account.
import { identify, checkKeyOf, shopLabel, SHAREABLE, esc, safeUrl, verdictColor, timeAgo, watchFromResult, productKeyOf } from './shared/core.js';
import * as api from './shared/api.js';
import { renderResult, toast } from './shared/result-view.js';
import { Job, MIN_REVIEWS } from './job.js';

// The account token lives in the extension's own storage.
api.useStore({
  get: async (k) => (await chrome.storage.local.get(k))[k] ?? null,
  set: async (k, v) => (v == null ? chrome.storage.local.remove(k) : chrome.storage.local.set({ [k]: v })),
});

const SHOP_HOME = {
  amazon: 'https://www.amazon.in/',
  flipkart: 'https://www.flipkart.com/',
  myntra: 'https://www.myntra.com/',
  ajio: 'https://www.ajio.com/',
};
const LOGO = '<svg viewBox="28 28 52 52" aria-hidden="true"><path d="M41 29H67A11 11 0 0 1 78 40V56A11 11 0 0 1 67 67H54L35 79L39 67H41A11 11 0 0 1 30 56V40A11 11 0 0 1 41 29Z" fill="#FFF8EC"/><path d="M41 48L50 57L67 40" fill="none" stroke="#FF6B57" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const icon = (n, style = '') => `<span class="ms" aria-hidden="true"${style ? ` style="${style}"` : ''}>${n}</span>`;
const $ = (id) => document.getElementById(id);
const view = $('view');

let screen = 'home';
let job = null; // the check in progress (or just finished)
let shown = null; // { key, result, demo } on the result screen
let backTo = 'home';
let watched = new Set(); // product keys on the account's watch list

// ─── Local history (works without an account) ─────────────────────────

const HISTORY = 'hth_history';
async function localHistory() {
  return (await chrome.storage.local.get(HISTORY))[HISTORY] || [];
}
async function remember(key, result) {
  const p = result.product || {};
  const v = result.verdict || {};
  const entry = {
    key,
    title: p.title || 'Product',
    platform: p.platform || key.split('_')[0],
    image: p.image || '',
    verdict_label: v.label || '',
    verdict_color: v.color || '',
    checked_at: new Date().toISOString(),
    result,
  };
  const list = (await localHistory()).filter((e) => e.key !== key);
  list.unshift(entry);
  try {
    await chrome.storage.local.set({ [HISTORY]: list.slice(0, 20) });
  } catch {
    await chrome.storage.local.set({ [HISTORY]: list.slice(0, 5) }); // storage nearly full
  }
  // Signed in: the same check shows up in the app and on the website.
  if (await api.currentUser()) api.saveCheck(key, result).catch(() => {});
}

// ─── Top bar ───────────────────────────────────────────────────────────

function setBar({ title = '', back = false, watch = false } = {}) {
  $('back').hidden = !back;
  $('home').hidden = back;
  $('title').hidden = !title;
  $('title').textContent = title;
  $('watch').hidden = !watch;
  $('history').classList.toggle('on', screen === 'history');
  $('account').classList.toggle('on', screen === 'account');
  if (watch && shown) {
    const k = productKeyOf((shown.result.product || {}).url || '');
    const on = k && watched.has(k);
    $('watch').innerHTML = icon(on ? 'notifications_active' : 'notifications');
    $('watch').classList.toggle('on', !!on);
    $('watch').setAttribute('aria-label', on ? 'Stop watching' : 'Watch this product');
  }
}
$('back').addEventListener('click', () => go(backTo));
$('home').addEventListener('click', (e) => {
  e.preventDefault();
  go('home');
});
$('history').addEventListener('click', () => go(screen === 'history' ? 'home' : 'history'));
$('account').addEventListener('click', () => go(screen === 'account' ? 'home' : 'account'));
$('watch').addEventListener('click', toggleWatch);

function go(where) {
  screen = where;
  window.scrollTo({ top: 0 });
  if (where === 'home') return home();
  if (where === 'wait') return waitScreen();
  if (where === 'result') return resultScreen();
  if (where === 'history') return historyScreen();
  if (where === 'account') return accountScreen();
}

// ─── Home: the product in this tab ─────────────────────────────────────

async function activeTab() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t;
}
const cleanTitle = (t) =>
  String(t || '')
    .replace(/\s*[:|]\s*(amazon\.in|flipkart\.com|myntra|ajio)\b.*$/i, '')
    .replace(/\s+-\s+buy\b.*$/i, '')
    .replace(/^(buy|amazon\.in\s*:)\s+/i, '')
    .trim();

/** Not signed in: how many free checks are left. */
async function freeNote() {
  if (await api.currentUser()) return;
  const left = await api.freeChecksLeft();
  const el = $('free');
  if (!el || screen !== 'home') return;
  el.innerHTML = left > 0
    ? `${left} of ${api.FREE_CHECKS} free checks left. <a href="#" id="free-in">Sign in</a> for unlimited checks.`
    : `You've used your free checks. <a href="#" id="free-in">Sign in</a> to keep checking.`;
  el.hidden = false;
  $('free-in').addEventListener('click', (e) => (e.preventDefault(), go('account')));
}

async function home() {
  setBar();
  const tab = await activeTab();
  if (screen !== 'home') return;
  const link = tab && tab.url ? identify(tab.url) : null;
  const running = job && (job.stage === 'reading' || job.stage === 'analysing');
  const banner = running
    ? `<button class="last reveal" id="progress" style="width:100%;cursor:pointer;color:inherit;font:inherit;text-align:left">
        ${icon('progress_activity', 'color:var(--coral400)')}<span class="grow">Checking ${esc(shopLabel(job.link.platform))} product · ${job.total} reviews read</span>${icon('chevron_right')}</button>`
    : '';
  if (!link || !SHAREABLE.includes(link.platform)) {
    view.innerHTML = `<div class="stack">${banner}<div class="hero-mini reveal">
      <div class="empty" style="padding:0"><div class="art"><div class="chip">${icon('storefront')}</div></div></div>
      <h2>Open a product<br>to check it</h2>
      <p class="muted">Go to a product on Amazon, Flipkart, Myntra or AJIO. HTH reads its reviews right here in your browser and gives you a clear verdict.</p>
      <div class="shops">${Object.keys(SHOP_HOME).map((p) => `<a class="pill small" href="${SHOP_HOME[p]}" data-open="${SHOP_HOME[p]}">${esc(shopLabel(p))}</a>`).join('')}</div>
    </div></div>`;
    view.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.update(tab.id, { url: a.dataset.open });
    }));
  } else {
    const key = checkKeyOf(link);
    const past = (await localHistory()).find((e) => e.key === key);
    const sameJob = job && checkKeyOf(job.link) === key;
    view.innerHTML = `<div class="stack">${banner}<div class="glass-card here reveal">
      <p class="eyebrow" style="margin:0">On ${esc(shopLabel(link.platform))}</p>
      <div class="row"><div class="shot">${past && safeUrl(past.image) ? `<img src="${esc(safeUrl(past.image))}" alt="" referrerpolicy="no-referrer">` : icon('shopping_bag')}</div>
        <div class="t">${esc(cleanTitle(tab.title) || 'This product')}</div></div>
      ${past ? `<div class="last"><i style="width:10px;height:10px;border-radius:50%;background:${verdictColor(past.verdict_color)}"></i>
        <span class="grow"><span class="vd" style="color:${verdictColor(past.verdict_color)}">${esc(past.verdict_label || 'Checked')}</span>
        <span class="muted small"> · checked ${esc(timeAgo(new Date(past.checked_at)))}</span></span>
        <button class="text-btn" id="see">See result</button></div>` : ''}
      ${sameJob && running ? '' : `<button class="pill primary" id="check">${past ? 'Check again' : 'Should I buy it?'} <span class="dot">${icon('arrow_forward')}</span></button>`}
      <p class="hint">HTH opens the shop's review pages in background tabs, reads them, then closes them. It never signs in or solves checks for you.</p>
      <p class="hint" id="free" hidden></p>
    </div></div>`;
    $('check')?.addEventListener('click', () => startCheck(link));
    freeNote();
    $('see')?.addEventListener('click', () => {
      shown = { key, result: past.result };
      backTo = 'home';
      go('result');
    });
  }
  $('progress')?.addEventListener('click', () => go('wait'));
}

chrome.tabs.onActivated.addListener(() => screen === 'home' && home());
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (screen === 'home' && tab.active && (info.url || info.title)) home();
});

// ─── A check ───────────────────────────────────────────────────────────

let snippetTimer = null;
let frame = 0;

async function startCheck(link) {
  if (job && checkKeyOf(job.link) === checkKeyOf(link) && (job.stage === 'reading' || job.stage === 'analysing')) {
    return go('wait');
  }
  job?.dispose();
  const win = await chrome.windows.getCurrent();
  const j = new Job(link, win.id, () => {
    if (screen === 'wait' && !frame) frame = requestAnimationFrame(() => ((frame = 0), updateWait()));
  });
  job = j;
  go('wait');
  await j.start();
  if (j !== job || j.disposed) return;
  if (j.stage === 'done') {
    await remember(checkKeyOf(link), j.analysis);
    shown = { key: checkKeyOf(link), result: j.analysis };
    backTo = 'home';
    if (screen === 'wait') go('result');
    else if (screen !== 'result') toast('Your result is ready. Tap History to see it.');
  } else if (screen === 'wait') updateWait();
}

function progressOf(j) {
  if (j.stage === 'analysing') return [0.86, "Checking what buyers say and if it's genuine…"];
  if (j.stage === 'done') return [1, 'Done'];
  if (j.stage === 'failed') return [0, ''];
  const reading = j.sources.filter((s) => s.state === 'reading' || s.state === 'waiting');
  if (reading.length) {
    const s = reading[0];
    const n = s.reviews.length;
    return [0.06 + 0.54 * Math.min(j.total / 90, 1), `Reading ${shopLabel(s.platform)} · ${n} review${n === 1 ? '' : 's'} so far`];
  }
  const searching = Object.entries(j.shopSearch).filter(([, v]) => v === 'searching').map(([k]) => shopLabel(k));
  if (searching.length) return [0.64, `Looking for it on ${searching[0]}…`];
  if (!j.sources.length) return [0.04, 'Opening the product…'];
  return [0.7, 'Comparing with other shops…'];
}

/** Shop badges: the app's orbit, laid out in a row for a narrow panel. */
function badges(j) {
  const out = [];
  const compared = j.matches.length > 0 || !!j.matchSummary;
  for (const s of j.sources) {
    const n = s.reviews.length;
    if (s.state === 'reading' || s.state === 'waiting' || s.state === 'needsUser') out.push(['reading', 'progress_activity', `${shopLabel(s.platform)} · ${n}`]);
    else if (n || s.meta) out.push(['done', 'check_circle', `${shopLabel(s.platform)} · ${n}`]);
    else out.push(['gone', 'block', `${shopLabel(s.platform)}`]);
  }
  for (const [p, st] of Object.entries(j.shopSearch)) {
    if (j.sources.some((s) => s.platform === p)) continue;
    const asking = j.questions.some((m) => m.listing.platform === p);
    const confirmed = j.matches.some((m) => m.listing.platform === p && (m.decision === 'match' || m.userSaysSame === true));
    if (st === 'searching' || (st === 'found' && !compared) || asking) out.push(['reading', 'progress_activity', `Looking on ${shopLabel(p)}`]);
    else if (confirmed) out.push(['done', 'check_circle', `${shopLabel(p)} · same product`]);
    else if (st === 'found' || st === 'notFound') out.push(['gone', 'search_off', `${shopLabel(p)} · not found`]);
    else out.push(['gone', 'cloud_off', `${shopLabel(p)} · couldn't check`]);
  }
  return out.map(([c, ic, t]) => `<span class="badge2 ${c}">${icon(ic)}${esc(t)}</span>`).join('');
}

function waitScreen() {
  setBar({ title: 'Checking reviews', back: true });
  backTo = 'home';
  if (!job) return go('home');
  view.innerHTML = `<div class="wait">
    <div class="ring" role="img" aria-label="Checking reviews">
      <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="44"/><circle class="arc" cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg>
      <div class="face empty" id="face">${LOGO}</div>
    </div>
    <div class="status" id="status" aria-live="polite"></div>
    <div class="count" id="count"></div>
    <div class="badges" id="badges"></div>
    <div id="handoff" style="width:100%"></div>
    <div id="questions" style="width:100%;display:grid;gap:12px"></div>
    <div class="glass-card snippet" id="snippet" hidden></div>
    <div id="failed" style="width:100%"></div>
  </div>`;
  lastQuestions = '';
  lastHandoff = '';
  clearInterval(snippetTimer);
  snippetTimer = setInterval(showSnippet, 4500);
  updateWait();
  showSnippet();
}

let lastQuestions = '';
let lastHandoff = '';
let lastImage = '';

function updateWait() {
  if (screen !== 'wait' || !job) return;
  const j = job;
  const [p, status] = progressOf(j);
  view.querySelector('.arc')?.setAttribute('stroke-dashoffset', String(100 - p * 100));
  $('status').textContent = status;
  $('count').textContent = j.stage === 'reading' && j.total
    ? j.total < MIN_REVIEWS && j.sources.every((s) => s.state !== 'reading')
      ? `Only ${j.total} reviews so far. The result will say if that is too few to judge.`
      : `${j.total} reviews read`
    : '';
  $('badges').innerHTML = badges(j);
  const img = safeUrl(j.main?.meta?.image || '');
  if (img && img !== lastImage) {
    lastImage = img;
    const face = $('face');
    face.classList.remove('empty');
    face.innerHTML = `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">`;
  }

  // A shop's "are you a person?" check: only the user can do it.
  const h = j.handoffs[0];
  const hk = h ? h.source.platform : '';
  if (hk !== lastHandoff) {
    lastHandoff = hk;
    $('handoff').innerHTML = h
      ? `<div class="glass-card handoff reveal"><div class="card-title"><div class="chip">${icon('front_hand')}</div>
          <div><h3>${esc(shopLabel(h.source.platform))} wants a quick check</h3><p class="muted small" style="margin:2px 0 0">We opened it in a tab. Finish it there and HTH carries on by itself.</p></div></div>
          <div style="display:flex;gap:8px"><button class="pill small primary" id="showTab">Show the tab</button><button class="pill small" id="skipCheck">Skip</button></div></div>`
      : '';
    $('showTab')?.addEventListener('click', () => h.reader.reveal());
    $('skipCheck')?.addEventListener('click', () => h.skip());
  }

  // "Is this the same product?"
  const qs = j.stage === 'reading' ? j.questions : [];
  const qk = qs.map((m) => m.listing.url).join('|');
  if (qk !== lastQuestions) {
    lastQuestions = qk;
    $('questions').innerHTML = qs.map((m, i) => {
      const l = m.listing;
      const im = safeUrl(l.image);
      return `<div class="glass-card ask-same reveal"><p class="eyebrow" style="margin:0 0 10px">Is this the same product?</p>
        <div style="display:flex;gap:12px;align-items:center"><div class="shot" style="width:56px;height:56px;border-radius:12px;background:#fff;display:grid;place-items:center;overflow:hidden;flex:none">
          ${im ? `<img src="${esc(im)}" alt="" style="max-width:88%;max-height:88%" referrerpolicy="no-referrer">` : icon('shopping_bag', 'color:var(--navy700)')}</div>
          <div class="grow"><div class="strong" style="font-size:14px;line-height:1.35">${esc(l.title)}</div><div class="muted small">${esc(shopLabel(l.platform))}${l.price != null ? ` · ₹${esc(Math.round(l.price).toLocaleString('en-IN'))}` : ''}</div></div></div>
        <div class="opts"><button class="pill small primary" data-q="${i}" data-same="1">Yes, same</button><button class="pill small" data-q="${i}" data-same="0">No</button></div></div>`;
    }).join('');
    $('questions').querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
      job.answer(qs[Number(b.dataset.q)], b.dataset.same === '1');
    }));
  }

  if (j.stage === 'failed' && j.needsSignIn) {
    clearInterval(snippetTimer);
    $('snippet').hidden = true;
    $('failed').innerHTML = `<div class="empty reveal" style="padding:12px 0"><h2>You've used your ${api.FREE_CHECKS} free checks</h2>
      <p class="muted">Sign in or create a free account to keep checking products. The products you've already checked will be saved to your account.</p>
      <button class="pill primary" id="signin">Sign in or create account <span class="dot">${icon('arrow_forward')}</span></button></div>`;
    $('signin').addEventListener('click', () => go('account'));
  } else if (j.stage === 'failed') {
    clearInterval(snippetTimer);
    $('snippet').hidden = true;
    $('failed').innerHTML = `<div class="empty reveal" style="padding:12px 0"><h2>Something went wrong.</h2><p class="muted">${esc(j.problem || '')}</p>
      <button class="pill primary" id="retry">Try again</button></div>`;
    $('retry').addEventListener('click', () => (j.canRetry ? j.retryAnalysis() : (job = null, startCheck(j.link))));
  } else $('failed').innerHTML = '';
}

/** Real review snippets while waiting, like the app. */
function showSnippet() {
  if (screen !== 'wait' || !job) return clearInterval(snippetTimer);
  const all = job.sources.flatMap((s) => s.reviews.map((r) => ({ ...r, platform: s.platform })));
  const good = all.filter((r) => r.text.trim().length >= 25 && r.text.trim().length <= 160 && r.sample !== 'critical').slice(-12);
  const box = $('snippet');
  if (!good.length || job.stage === 'failed') return void (box.hidden = true);
  const r = good[Math.floor(Math.random() * good.length)];
  box.hidden = false;
  box.innerHTML = `<div class="fade"><p>“${esc(r.text.trim())}”</p><div class="who">${r.rating ? `${esc(r.rating)}★ · ` : ''}a buyer on ${esc(shopLabel(r.platform))}</div></div>`;
}

// ─── Result ────────────────────────────────────────────────────────────

function resultScreen() {
  if (!shown) return go('home');
  setBar({ title: 'Should you buy it?', back: true, watch: !!watchFromResult(shown.result) });
  view.innerHTML = '<div id="res"></div>';
  renderResult($('res'), shown.result, {
    demo: shown.demo,
    where: 'extension',
    onAction: (name, data) => {
      if (name !== 'signin-more') return;
      const p = data.shop || (shown.result.product || {}).platform;
      chrome.tabs.create({ url: SHOP_HOME[p] || SHOP_HOME.amazon, active: true });
      toast(`Sign in on ${shopLabel(p)}, then check again for more reviews`);
    },
  });
}

async function toggleWatch() {
  if (!shown) return;
  if (!(await api.currentUser())) {
    toast('Sign in to watch prices');
    return go('account');
  }
  const w = watchFromResult(shown.result);
  if (!w) return toast("This product can't be watched");
  try {
    if (watched.has(w.key)) {
      await api.deleteWatch(w.key);
      watched.delete(w.key);
      toast('Stopped watching');
    } else {
      await api.saveWatch(w);
      watched.add(w.key);
      toast('Watching. The HTH app tells you when the price drops.');
    }
  } catch (x) {
    toast(x.message);
  }
  setBar({ title: 'Should you buy it?', back: true, watch: true });
}

async function loadWatched() {
  if (!(await api.currentUser())) return (watched = new Set());
  try {
    watched = new Set((await api.listWatches()).map((w) => w.key));
  } catch {
    /* offline: keep what we had */
  }
}

// ─── History ───────────────────────────────────────────────────────────

async function historyScreen() {
  setBar({ title: 'History', back: true });
  backTo = 'home';
  const local = await localHistory();
  let rows = local;
  const user = await api.currentUser();
  const draw = (list, note) => {
    if (screen !== 'history') return;
    if (!list.length) {
      view.innerHTML = `<div class="empty reveal"><div class="art"><div class="chip">${icon('inventory_2')}</div></div><h2>No checks yet</h2>
        <p class="muted">Open a product and tap "Should I buy it?". ${user ? 'Checks from the app show up here too.' : 'Sign in to see checks from the HTH app too.'}</p></div>`;
      return;
    }
    view.innerHTML = `${note}<div class="list">${list.map((c, i) => {
      const img = safeUrl(c.image || (c.result && c.result.product && c.result.product.image));
      const at = c.checked_at && !/Z|[+-]\d\d:\d\d$/.test(c.checked_at) ? `${c.checked_at}Z` : c.checked_at;
      return `<button class="item reveal" style="animation-delay:${Math.min(i, 10) * 40}ms;width:100%;text-align:left;cursor:pointer;font:inherit" data-i="${i}">
        <div class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('shopping_bag', 'color:var(--navy700)')}</div>
        <div class="grow"><div class="t">${esc(c.title || 'Product')}</div>
          <div class="vd" style="color:${verdictColor(c.verdict_color)}"><i style="background:${verdictColor(c.verdict_color)}"></i>${esc(c.verdict_label || '—')}</div>
          <div class="muted small">${esc([shopLabel(c.platform), at ? timeAgo(new Date(at)) : ''].filter(Boolean).join(' · '))}</div></div></button>`;
    }).join('')}</div>`;
    view.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
      const c = list[Number(b.dataset.i)];
      shown = { key: c.key, result: c.result, demo: c.demo };
      backTo = 'history';
      go('result');
    }));
  };
  draw(rows, user ? '' : `<p class="muted small" style="margin:0 0 12px">Saved on this browser. <a href="#" id="toAcc">Sign in</a> to keep them with your HTH account.</p>`);
  $('toAcc')?.addEventListener('click', (e) => (e.preventDefault(), go('account')));
  if (!user) return;
  try {
    const remote = await api.listChecks();
    const byKey = new Map();
    for (const c of [...remote, ...local]) {
      const t = (x) => new Date(/Z|[+-]\d\d:\d\d$/.test(x.checked_at) ? x.checked_at : `${x.checked_at}Z`).getTime();
      const old = byKey.get(c.key);
      if (!old || t(c) > t(old)) byKey.set(c.key, c);
    }
    rows = [...byKey.values()].sort((a, b) => String(b.checked_at).localeCompare(String(a.checked_at)));
    draw(rows, '');
  } catch {
    /* keep the local list */
  }
}

// ─── Account ───────────────────────────────────────────────────────────

async function accountScreen(mode = 'in') {
  setBar({ title: 'Account', back: true });
  backTo = 'home';
  const user = await api.currentUser();
  if (user) {
    view.innerHTML = `<div class="stack"><div class="glass-card reveal"><div class="card-title" style="margin:0">
        <div class="chip" style="background:var(--cream50);color:var(--navy950);font-weight:800">${esc((user.name || '?').trim()[0].toUpperCase())}</div>
        <div class="grow"><h3>${esc(user.name)}</h3><p class="muted small" style="margin:0">${esc(user.email)}</p></div>
        <button class="text-btn" id="out">${icon('logout')}Sign out</button></div></div>
      <p class="section-title">Watching</p><div id="watching"><div class="item"><div class="grow skeleton"><i style="width:70%"></i></div></div></div>
      <p class="hint">Your History and Watching list are the same in the HTH app, on the website and here.</p></div>`;
    $('out').addEventListener('click', async () => {
      await api.signOut();
      watched = new Set();
      toast('Signed out');
      accountScreen();
    });
    try {
      const list = await api.listWatches();
      watched = new Set(list.map((w) => w.key));
      if (screen !== 'account') return;
      $('watching').innerHTML = list.length
        ? `<div class="list">${list.map((w) => {
            const img = safeUrl(w.image), url = safeUrl(w.url);
            return `<div class="item"><div class="thumb">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : icon('shopping_bag', 'color:var(--navy700)')}</div>
              <div class="grow"><div class="t">${esc(w.title || 'Product')}</div><div class="muted small">${esc(shopLabel(w.platform))}</div></div>
              ${url ? `<button class="icon-btn" data-open="${esc(url)}" aria-label="Open">${icon('open_in_new')}</button>` : ''}
              <button class="icon-btn" data-stop="${esc(w.key)}" aria-label="Stop watching">${icon('notifications_off')}</button></div>`;
          }).join('')}</div>`
        : '<p class="muted">Nothing watched yet. Tap the bell on a result to watch its price.</p>';
      $('watching').querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => chrome.tabs.create({ url: b.dataset.open })));
      $('watching').querySelectorAll('[data-stop]').forEach((b) => b.addEventListener('click', async () => {
        try {
          await api.deleteWatch(b.dataset.stop);
          toast('Stopped watching');
          accountScreen();
        } catch (x) {
          toast(x.message);
        }
      }));
    } catch (x) {
      if (screen === 'account') $('watching').innerHTML = `<p class="muted">${esc(x.message)}</p>`;
    }
    return;
  }
  const up = mode === 'up';
  view.innerHTML = `<div class="auth reveal"><div class="glass-card" style="padding:20px">
    <div class="card-title"><div class="chip">${icon(up ? 'person_add' : 'login')}</div><div><h3>${up ? 'Create your HTH account' : 'Sign in to HTH'}</h3>
      <p class="muted small" style="margin:2px 0 0">Same account as the app: your History and Watching list everywhere.</p></div></div>
    <form novalidate>
      ${up ? '<input class="field" name="name" autocomplete="name" placeholder="Your name" maxlength="60" required>' : ''}
      <input class="field" name="email" type="email" autocomplete="email" placeholder="Email" required>
      <input class="field" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="Password" required>
      <p class="err" role="alert"></p>
      <button class="pill primary" type="submit" style="justify-content:center">${up ? 'Create account' : 'Sign in'} <span class="dot">${icon('arrow_forward')}</span></button>
    </form>
    <p class="switch muted">${up ? 'Have an account?' : 'New to HTH?'} <a href="#" id="switch">${up ? 'Sign in' : 'Create an account'}</a></p>
  </div></div>`;
  $('switch').addEventListener('click', (e) => (e.preventDefault(), accountScreen(up ? 'in' : 'up')));
  const form = view.querySelector('form');
  const err = view.querySelector('.err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    err.textContent = '';
    btn.disabled = true;
    try {
      const u = up
        ? await api.signUp(form.name.value.trim(), form.email.value.trim(), form.password.value)
        : await api.signIn(form.email.value.trim(), form.password.value);
      toast(`Signed in as ${u.name}`);
      // Checks made on this browser before signing in join the account.
      for (const c of (await localHistory()).slice(0, 10)) api.saveCheck(c.key, c.result, new Date(c.checked_at)).catch(() => {});
      loadWatched();
      // A check that stopped for sign-in carries on with the same product.
      if (job?.needsSignIn) {
        const j = job;
        if (j.canRetry) {
          go('wait');
          await j.retryAnalysis();
          if (j === job && j.stage === 'done') {
            await remember(checkKeyOf(j.link), j.analysis);
            shown = { key: checkKeyOf(j.link), result: j.analysis };
            backTo = 'home';
            if (screen === 'wait') go('result');
          }
        } else {
          job = null;
          startCheck(j.link);
        }
        return;
      }
      accountScreen();
    } catch (x) {
      err.textContent = x.message;
    } finally {
      btn.disabled = false;
    }
  });
}

// ─── Start ─────────────────────────────────────────────────────────────

/** "Check with HTH" on a product page opens the panel with that product. */
async function takePending(p) {
  if (!p || Date.now() - p.at > 60000) return false;
  await chrome.storage.session.remove('hth_pending');
  const link = identify(p.url);
  if (!link || !SHAREABLE.includes(link.platform)) return false;
  startCheck(link);
  return true;
}
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'hth-start') takePending(msg);
});

chrome.runtime.connect({ name: 'hth-panel' }); // lets the service worker tidy up when the panel closes
api.wake();
loadWatched();
const { hth_pending: pending } = await chrome.storage.session.get('hth_pending');
if (!(await takePending(pending))) go('home');
