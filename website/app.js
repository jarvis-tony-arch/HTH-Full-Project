// HTH website: landing page, account (sign in), History, Watching and full
// results, using the same backend, account and result screen as the app.
import { esc, safeUrl, rupees, shopLabel, verdictColor, timeAgo, keyPoints } from './shared/core.js';
import * as api from './shared/api.js';
import { renderResult, toast } from './shared/result-view.js';

// Where people get the app and the extension: the latest GitHub release, so the
// live site always offers the newest files. Build them with
// web-shared/make_downloads.py and attach them to a new release.
const RELEASE = 'https://github.com/jarvis-tony-arch/HTH-Full-Project/releases/latest/download';
const LINKS = {
  apk: `${RELEASE}/HTH.apk`,
  extension: `${RELEASE}/HTH-extension.zip`,
};

const view = document.getElementById('view');
const icon = (n, style = '') => `<span class="ms" aria-hidden="true" style="${style}">${n}</span>`;
let demoResult = null;
let checksCache = null; // this visit's copy of the account's saved checks

// ─── Account button ────────────────────────────────────────────────────

async function renderAccount() {
  const box = document.getElementById('account');
  const user = await api.currentUser();
  if (!user) {
    box.innerHTML = '<a class="pill small" href="#/signin">Sign in</a>';
    return;
  }
  box.innerHTML = `<button class="avatar" aria-haspopup="true" aria-label="Account: ${esc(user.name)}">${esc((user.name || '?').trim()[0].toUpperCase())}</button>`;
  box.querySelector('.avatar').addEventListener('click', (e) => {
    e.stopPropagation();
    const old = document.querySelector('.menu');
    if (old) return old.remove();
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = `<p class="strong">${esc(user.name)}</p><p class="muted small" style="margin-top:-6px">${esc(user.email)}</p>
      <button class="text-btn" data-go="#/history">${icon('history')}History</button>
      <button class="text-btn" data-go="#/watching">${icon('notifications')}Watching</button>
      <button class="text-btn" data-out>${icon('logout')}Sign out</button>`;
    m.addEventListener('click', async (ev) => {
      const go = ev.target.closest('[data-go]');
      if (go) location.hash = go.dataset.go;
      if (ev.target.closest('[data-out]')) {
        await api.signOut();
        checksCache = null;
        toast('Signed out');
        location.hash = '#/';
        renderAccount();
      }
      m.remove();
    });
    document.body.appendChild(m);
  });
}
document.addEventListener('click', (e) => {
  const m = document.querySelector('.menu');
  if (m && !m.contains(e.target)) m.remove();
});

// ─── Pages ─────────────────────────────────────────────────────────────

async function loadDemo() {
  if (!demoResult) demoResult = await fetch('demo-result.json').then((r) => r.json());
  return demoResult;
}

async function home() {
  view.innerHTML = `
  <section class="hero">
    <div class="reveal">
      <p class="eyebrow">Review intelligence for Indian shoppers</p>
      <h1 class="display">Know before<br>you <em>buy.</em></h1>
      <p class="lede">Share a product from Amazon, Flipkart, Myntra or AJIO. HTH reads the reviews and gives you a clear verdict.</p>
      <div class="cta">
        <a class="pill primary" href="#/get">Get HTH <span class="dot">${icon('arrow_forward')}</span></a>
        <a class="pill" href="#/demo">${icon('play_arrow')}See a real result</a>
      </div>
      <div class="trust-line">
        <span>${icon('verified_user')}Never makes anything up</span>
        <span>${icon('lock')}Never signs in for you</span>
        <span>${icon('devices')}App, website and Chrome</span>
      </div>
    </div>
    <div class="reveal" style="animation-delay:140ms">
      <div class="phone" aria-label="A real HTH result">
        <div class="screen">
          <div class="bar">${icon('arrow_back')}<span>Should you buy it?</span></div>
          <div class="scroll"><div id="phone-result"></div></div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="how">
    <div class="section-head reveal"><p class="eyebrow">How it works</p><h2>From a shared link to a clear answer.</h2>
      <p>Every check goes round the same cycle, in about a minute. Tap a step to see it.</p></div>
    <div class="cycle reveal" id="cycle">
      <div class="cycle-wheel">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <defs><linearGradient id="cycleGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8A77"/><stop offset="1" stop-color="#FF6B57"/></linearGradient></defs>
          <circle class="track" cx="50" cy="50" r="41"/>
          <circle class="arc" cx="50" cy="50" r="41" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" transform="rotate(-90 50 50)"/>
          <g class="runner"><circle cx="50" cy="9" r="1.6"/></g>
        </svg>
        <div class="cycle-hub"><div>${LOGO_SVG}<small>Every check</small></div></div>
        ${CYCLE.map((c, i) => {
          const a = (-90 + (i * 360) / CYCLE.length) * (Math.PI / 180);
          return `<button class="cycle-node" data-step="${i}" style="left:${50 + 41 * Math.cos(a)}%;top:${50 + 41 * Math.sin(a)}%" aria-label="Step ${i + 1}: ${c.title}">${icon(c.icon)}<b>0${i + 1}</b></button>`;
        }).join('')}
      </div>
      <div>
        <div class="cycle-detail" aria-live="polite"><div class="swap" id="cycle-text"></div></div>
        <div class="cycle-bar" id="cycle-bar">${CYCLE.map(() => '<i></i>').join('')}</div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="section-head reveal"><p class="eyebrow">What you get</p><h2>Everything the reviews say, in one screen.</h2>
      <p>HTH reads hundreds of reviews across shops and turns them into plain answers, with real buyer quotes as proof.</p></div>
    <div class="features">
      ${[
        ['speed', 'A verdict in seconds', 'A score out of 100 and "Good buy", "Think twice" or "Avoid", with the reasons.'],
        ['report', 'Problems buyers report', 'Real faults like charging or heating, with how many buyers mention each.'],
        ['verified_user', 'Can you trust the reviews?', 'Copy-paste, rewarded and burst reviews flagged as signs, never as accusations.'],
        ['storefront', 'Across shops', 'Finds the same product on other shops and compares ratings and prices.'],
        ['question_answer', 'Ask about it', '"Is the battery good?" answered from the reviews themselves.'],
        ['notifications_active', 'Watch the price', 'HTH tracks prices over time and tells you when it\'s a good time to buy.'],
      ].map(([ic, t, p], i) => `<div class="glass-card feature reveal" style="animation-delay:${i * 60}ms"><div class="card-title" style="margin-bottom:10px"><div class="chip">${icon(ic)}</div></div><h3>${t}</h3><p>${p}</p></div>`).join('')}
    </div>
  </section>

  <section class="section">
    <div class="section-head reveal"><p class="eyebrow">Our promise</p><h2>Honest by design.</h2></div>
    <div class="promise">
      <div class="glass-card reveal"><div class="card-title"><div class="chip">${icon('fact_check')}</div><h3>Counts, not guesses</h3></div>
        <p style="margin:0">Every number on a result is counted from real reviews, and every sentence is either a count or a buyer's own words. HTH never invents an answer.</p></div>
      <div class="glass-card reveal" style="animation-delay:70ms"><div class="card-title"><div class="chip">${icon('lock')}</div><h3>Your device, your session</h3></div>
        <p style="margin:0">Reviews are read on your own phone or browser, exactly as the shop shows them to you. HTH never signs in, solves checks or gets around a shop's protections.</p></div>
    </div>
  </section>`;
  startCycle();
  const r = await loadDemo();
  const box = document.getElementById('phone-result');
  if (box) renderResult(box, r, { demo: true, where: 'website' });
}

// ─── The HTH cycle on the home page ────────────────────────────────────

const LOGO_SVG = '<svg viewBox="28 28 52 52" aria-hidden="true"><path d="M41 29H67A11 11 0 0 1 78 40V56A11 11 0 0 1 67 67H54L35 79L39 67H41A11 11 0 0 1 30 56V40A11 11 0 0 1 41 29Z" fill="#FFF8EC"/><path d="M41 48L50 57L67 40" fill="none" stroke="#FF6B57" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const mini = (ic, t, s, cls = '') => `<div class="mini">${icon(ic, cls === 'ok' ? 'color:var(--good)' : cls === 'warn' ? 'color:var(--caution)' : '')}<div class="grow"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ''}</div></div>`;
const CYCLE = [
  {
    icon: 'ios_share',
    title: 'Share a product',
    text: 'On your phone, tap Share in Amazon, Flipkart, Myntra or AJIO and pick HTH. In Chrome, click Check with HTH beside the product.',
    demo: () => mini('link', '<span class="typing">flipkart.com/boat-airdopes-141…</span>', '') + mini('check_circle', 'Product found', 'boAt Airdopes 141 Gen 2 · Flipkart', 'ok'),
  },
  {
    icon: 'menu_book',
    title: 'Read the reviews',
    text: 'HTH opens the review pages on your own device, just as the shop shows them to you, and reads the newest reviews plus the 1–3 star ones.',
    demo: () => mini('progress_activity', 'Reading Flipkart · <b class="count-up" data-to="74">0</b> reviews', 'Newest first, then the critical ones'),
  },
  {
    icon: 'storefront',
    title: 'Find it on other shops',
    text: 'It searches other shops for the exact same product, asks you when it isn\'t sure, and compares ratings and prices.',
    demo: () => mini('check_circle', 'Amazon · same product', '4.1★ · ₹1,099', 'ok') + mini('search_off', 'Croma · not found', 'Only exact matches count'),
  },
  {
    icon: 'verified_user',
    title: 'Check the reviews are genuine',
    text: 'Copy-paste, rewarded and burst reviews, and very short 5-star ones, are flagged as signs, never as accusations.',
    demo: () => mini('warning', '53% are very short 5-star reviews', 'Like "Good" or "Nice product"', 'warn') + mini('check_circle', 'No copy-paste reviews found', '', 'ok'),
  },
  {
    icon: 'report',
    title: 'Find the real problems',
    text: 'Complaints are grouped into real faults like charging, heating or one side not working, with how many buyers mention each.',
    demo: () => mini('error', '2% of buyers: stopped working', '4 reviews · tap to read them') + mini('error', '1% of buyers: one side stopped', '2 reviews'),
  },
  {
    icon: 'fact_check',
    title: 'Get a clear verdict',
    text: 'A score out of 100 with Good buy, Think twice or Avoid, the reasons and real buyer quotes. Then ask a question or watch the price, and the cycle starts again.',
    demo: () => `<div class="mini"><div class="mini-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="3.5"/><circle cx="18" cy="18" r="15" fill="none" stroke="#5ED39A" stroke-width="3.5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="25"/></svg><b>75</b></div>
      <div class="grow"><div class="t" style="color:var(--good);font-size:18px">Good buy</div><div class="s">Most buyers are happy, though some reviews carry little detail.</div></div></div>`,
  },
];
const STEP_MS = 3600;
let cycleTimer = null;

function startCycle() {
  const root = document.getElementById('cycle');
  if (!root) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nodes = [...root.querySelectorAll('.cycle-node')];
  const bars = [...root.querySelectorAll('.cycle-bar i')];
  const arc = root.querySelector('.arc');
  const runner = root.querySelector('.runner');
  let step = -1;
  let turns = 0;
  let paused = false;
  let visible = false;

  const show = (i) => {
    if (i < step) turns++; // keep the runner going round, not back
    step = i;
    nodes.forEach((n, k) => {
      n.classList.toggle('on', k === i);
      n.classList.toggle('done', k < i);
    });
    bars.forEach((b, k) => {
      b.className = k < i ? 'done' : k === i ? 'on' : '';
    });
    root.querySelector('.cycle-bar').style.setProperty('--step', `${STEP_MS}ms`);
    arc.setAttribute('stroke-dashoffset', String(100 - (i / CYCLE.length) * 100));
    runner.style.transform = `rotate(${(turns * CYCLE.length + i) * (360 / CYCLE.length)}deg)`;
    const c = CYCLE[i];
    const box = document.getElementById('cycle-text');
    box.classList.remove('swap');
    void box.offsetWidth; // restart the fade
    box.classList.add('swap');
    box.innerHTML = `<span class="k">Step ${i + 1} of ${CYCLE.length}</span><h3>${c.title}</h3><p>${c.text}</p><div class="demo">${c.demo()}</div>`;
    box.querySelectorAll('.count-up').forEach((el) => {
      const to = Number(el.dataset.to);
      const t0 = performance.now();
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 2400);
        el.textContent = Math.round(to * (1 - (1 - k) ** 3));
        if (k < 1 && document.body.contains(el)) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };
  const schedule = () => {
    clearTimeout(cycleTimer);
    if (still || paused || !visible) return;
    cycleTimer = setTimeout(() => {
      show((step + 1) % CYCLE.length);
      schedule();
    }, STEP_MS);
  };
  nodes.forEach((n) => n.addEventListener('click', () => {
    show(Number(n.dataset.step));
    schedule();
  }));
  root.addEventListener('pointerenter', () => {
    paused = true;
    root.querySelector('.cycle-bar').classList.add('paused');
    clearTimeout(cycleTimer);
  });
  root.addEventListener('pointerleave', () => {
    paused = false;
    root.querySelector('.cycle-bar').classList.remove('paused');
    schedule();
  });
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && step < 0) show(0);
    schedule();
  }, { threshold: 0.35 }).observe(root);
}

async function demo() {
  const r = await loadDemo();
  view.innerHTML = `<div class="page"><div class="page-head"><a class="icon-btn" href="#/" aria-label="Back">${icon('arrow_back')}</a>
    <h1 class="grow">Should you buy it?</h1></div><div id="res"></div></div>`;
  renderResult(document.getElementById('res'), r, { demo: true, where: 'website' });
}

function get() {
  const android = /android/i.test(navigator.userAgent);
  const forYou = '<span class="badge for-you">' + icon('star') + 'For this device</span>';
  view.innerHTML = `<div class="page" style="max-width:1000px">
    <div class="section-head reveal"><p class="eyebrow">Get HTH</p><h2 class="display" style="font-size:clamp(34px,5vw,52px)">On your phone and in Chrome.</h2>
      <p>Both use the same HTH account, so a check on one shows up in History on the other, and on this website.</p></div>
    <div class="get">
      <div class="glass-card dl-card reveal${android ? ' suggested' : ''}">${android ? forYou : ''}
        <div class="head"><div class="big-ic">${icon('android')}</div><div><h3>Android app</h3><div class="meta"><span>${icon('inventory_2')}<span id="apk-size">APK</span></span><span>${icon('phone_android')}Android 7 or newer</span></div></div></div>
        <p style="margin:0">Share any product from Amazon, Flipkart, Myntra or AJIO to HTH and get a verdict in about a minute.</p>
        <ol class="steps-mini"><li>Tap <b>Download the app</b> on your Android phone.</li><li>Open the downloaded file. If Android asks, allow installing from your browser.</li><li>In a shopping app, tap <b>Share</b> and pick <b>HTH</b>.</li></ol>
        <a class="pill primary" href="${esc(LINKS.apk)}" download="HTH.apk">${icon('download')}Download the app</a>
        ${android ? '' : '<p class="muted small" style="margin:0;text-align:center">On a computer? Open this page on your phone to install it there.</p>'}
      </div>
      <div class="glass-card dl-card reveal${android ? '' : ' suggested'}" style="animation-delay:70ms">${android ? '' : forYou}
        <div class="head"><div class="big-ic">${icon('extension')}</div><div><h3>Chrome extension</h3><div class="meta"><span>${icon('folder_zip')}<span id="ext-size">ZIP</span></span><span>${icon('computer')}Chrome or Edge on a computer</span></div></div></div>
        <p style="margin:0">Open a product in Chrome and click <b>Check with HTH</b>: the verdict opens in a side panel next to the page.</p>
        <ol class="steps-mini"><li>Download the zip and <b>unzip</b> it.</li><li>Open <code>chrome://extensions</code> and turn on <b>Developer mode</b>.</li><li>Click <b>Load unpacked</b> and pick the unzipped <b>HTH-extension</b> folder.</li><li>Pin HTH, open a product and click <b>Check with HTH</b>.</li></ol>
        <a class="pill${android ? '' : ' primary'}" href="${esc(LINKS.extension)}" download="HTH-extension.zip">${icon('download')}Download the extension</a>
      </div>
    </div>
    <div class="glass-card note-card reveal" style="animation-delay:140ms">${icon('info')}
      <p style="margin:0">HTH is a B.Tech project, so it isn't on the Play Store or Chrome Web Store yet. That's why Android may warn about an app from outside the Play Store, and Chrome needs Developer mode. Both are safe to remove at any time.</p></div>
  </div>`;
  // Show real file sizes (only for files on this site: GitHub doesn't allow
  // other sites to read its headers).
  for (const [id, url] of [['apk-size', LINKS.apk], ['ext-size', LINKS.extension]]) {
    if (/^https?:/.test(url)) continue;
    fetch(url, { method: 'HEAD' }).then((r) => {
      const n = Number(r.headers.get('content-length'));
      const el = document.getElementById(id);
      if (r.ok && n && el) el.textContent = `${el.textContent} · ${n >= 1e6 ? `${(n / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`}`;
    }).catch(() => {});
  }
}

function signin(mode = 'in') {
  const up = mode === 'up';
  view.innerHTML = `<div class="auth reveal"><div class="glass-card" style="padding:28px">
    <div class="card-title"><div class="chip">${icon(up ? 'person_add' : 'login')}</div><div><h3>${up ? 'Create your HTH account' : 'Sign in to HTH'}</h3>
      <p>Same account as the app: your History and Watching list everywhere.</p></div></div>
    <form novalidate>
      ${up ? '<input class="field" name="name" autocomplete="name" placeholder="Your name" maxlength="60" required>' : ''}
      <input class="field" name="email" type="email" autocomplete="email" placeholder="Email" required>
      <input class="field" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="Password" required>
      <p class="err" role="alert"></p>
      <button class="pill primary" type="submit">${up ? 'Create account' : 'Sign in'} <span class="dot">${icon('arrow_forward')}</span></button>
    </form>
    <p class="switch muted">${up ? 'Have an account?' : 'New to HTH?'} <a href="#/${up ? 'signin' : 'signup'}">${up ? 'Sign in' : 'Create an account'}</a></p>
  </div></div>`;
  const form = view.querySelector('form');
  const err = view.querySelector('.err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    err.textContent = '';
    btn.disabled = true;
    try {
      const user = up
        ? await api.signUp(form.name.value.trim(), form.email.value.trim(), form.password.value)
        : await api.signIn(form.email.value.trim(), form.password.value);
      toast(`Signed in as ${user.name}`);
      checksCache = null;
      renderAccount();
      location.hash = '#/history';
    } catch (x) {
      err.textContent = x.message;
    } finally {
      btn.disabled = false;
    }
  });
  form.querySelector('input').focus();
}

function needSignIn(what) {
  view.innerHTML = `<div class="page"><div class="empty reveal"><div class="art"><div class="chip">${icon('lock')}</div></div>
    <h2>Sign in to see your ${what}</h2><p class="muted">Use the same account as the HTH app. Checks you make on your phone or in Chrome appear here.</p>
    <a class="pill primary" href="#/signin">Sign in <span class="dot">${icon('arrow_forward')}</span></a></div></div>`;
}

function loading(title) {
  view.innerHTML = `<div class="page"><div class="page-head"><h1 class="grow">${title}</h1></div>
    <div class="list">${[0, 1, 2].map(() => '<div class="item"><div class="thumb" style="background:var(--glass-raised)"></div><div class="grow skeleton"><i style="width:80%"></i><i style="width:40%"></i></div></div>').join('')}</div></div>`;
}

async function history() {
  if (!(await api.currentUser())) return needSignIn('History');
  loading('History');
  try {
    checksCache = await api.listChecks();
  } catch (x) {
    return problem(x.message);
  }
  if (!checksCache.length) {
    view.innerHTML = `<div class="page"><div class="page-head"><h1 class="grow">History</h1></div><div class="empty reveal">
      <div class="art"><div class="chip">${icon('inventory_2')}</div></div><h2>No checks yet</h2>
      <p class="muted">Share a product to HTH on your phone, or click HTH beside a product in Chrome. Your checks will appear here.</p>
      <a class="pill" href="#/get">Get HTH</a></div></div>`;
    return;
  }
  view.innerHTML = `<div class="page"><div class="page-head"><h1 class="grow">History</h1><span class="muted small">${checksCache.length} checked</span></div>
    <div class="list">${checksCache.map((c, i) => {
      const p = (c.result && c.result.product) || {};
      const img = safeUrl(p.image);
      return `<a class="item reveal" style="animation-delay:${Math.min(i, 10) * 50}ms" href="#/check/${encodeURIComponent(c.key)}">
        <div class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('shopping_bag', 'color:var(--navy700)')}</div>
        <div class="grow"><div class="t">${esc(c.title || p.title || 'Product')}</div>
          <div class="vd" style="color:${verdictColor(c.verdict_color)}"><i style="background:${verdictColor(c.verdict_color)}"></i>${esc(c.verdict_label || '—')}</div>
          <div class="muted small">${esc([shopLabel(c.platform), timeAgo(new Date(`${c.checked_at}Z`))].filter(Boolean).join(' · '))}</div></div>
        ${icon('chevron_right', 'color:var(--label)')}</a>`;
    }).join('')}</div></div>`;
}

async function check(key) {
  if (!(await api.currentUser())) return needSignIn('History');
  if (!checksCache) {
    loading('Should you buy it?');
    try {
      checksCache = await api.listChecks();
    } catch (x) {
      return problem(x.message);
    }
  }
  const c = checksCache.find((x) => x.key === key);
  if (!c) return problem("This check isn't in your History any more.");
  view.innerHTML = `<div class="page"><div class="page-head"><a class="icon-btn" href="#/history" aria-label="Back to History">${icon('arrow_back')}</a>
    <h1 class="grow">Should you buy it?</h1><button class="icon-btn" data-watch aria-label="Watch this product">${icon('notifications')}</button></div><div id="res"></div>
    <p class="muted small" style="margin-top:16px">Checked ${esc(timeAgo(new Date(`${c.checked_at}Z`)))}. To check again with today's reviews, use the app or the Chrome extension.</p></div>`;
  renderResult(document.getElementById('res'), c.result, { demo: c.demo, where: 'website' });
  view.querySelector('[data-watch]').addEventListener('click', async () => {
    const { watchFromResult } = await import('./shared/core.js');
    const w = watchFromResult(c.result);
    if (!w) return toast("This product can't be watched");
    try {
      await api.saveWatch(w);
      toast('Watching. Your phone will tell you when the price drops.');
    } catch (x) {
      toast(x.message);
    }
  });
}

async function watching() {
  if (!(await api.currentUser())) return needSignIn('Watching list');
  loading('Watching');
  let list;
  try {
    list = await api.listWatches();
  } catch (x) {
    return problem(x.message);
  }
  if (!list.length) {
    view.innerHTML = `<div class="page"><div class="page-head"><h1 class="grow">Watching</h1></div><div class="empty reveal">
      <div class="art"><div class="chip">${icon('notifications_active')}</div></div><h2>Nothing watched yet</h2>
      <p class="muted">Tap the bell on a result to watch its price. The app checks it and tells you when it drops.</p></div></div>`;
    return;
  }
  view.innerHTML = `<div class="page"><div class="page-head"><h1 class="grow">Watching</h1><span class="muted small">${list.length} product${list.length === 1 ? '' : 's'}</span></div>
    <div class="list">${list.map((w, i) => {
      const img = safeUrl(w.image), url = safeUrl(w.url);
      return `<div class="item reveal" style="animation-delay:${Math.min(i, 10) * 50}ms">
        <div class="thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon('shopping_bag', 'color:var(--navy700)')}</div>
        <div class="grow"><div class="t">${esc(w.title || 'Product')}</div>
          <div class="muted small">${esc([shopLabel(w.platform), w.start_price != null ? `${rupees(w.start_price)} when you started` : '', `since ${timeAgo(new Date(`${w.created_at}Z`))}`].filter(Boolean).join(' · '))}</div></div>
        ${url ? `<a class="icon-btn" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Open in ${esc(shopLabel(w.platform))}">${icon('open_in_new')}</a>` : ''}
        <button class="icon-btn" data-stop="${esc(w.key)}" aria-label="Stop watching">${icon('notifications_off')}</button></div>`;
    }).join('')}</div></div>`;
  view.querySelectorAll('[data-stop]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await api.deleteWatch(b.dataset.stop);
      toast('Stopped watching');
      watching();
    } catch (x) {
      toast(x.message);
    }
  }));
}

function problem(text) {
  view.innerHTML = `<div class="page"><div class="empty reveal"><div class="art"><div class="chip">${icon('cloud_off')}</div></div>
    <h2>Something went wrong</h2><p class="muted">${esc(text)}</p><button class="pill" onclick="location.reload()">Try again</button></div></div>`;
}

// ─── Router ────────────────────────────────────────────────────────────

async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [page, arg] = h.split('/');
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (page || 'home')));
  document.querySelector('.menu')?.remove();
  clearTimeout(cycleTimer);
  window.scrollTo({ top: 0 });
  switch (page) {
    case '': return home();
    case 'demo': return demo();
    case 'get': return get();
    case 'signin': return signin('in');
    case 'signup': return signin('up');
    case 'history': return history();
    case 'watching': return watching();
    case 'check': return check(decodeURIComponent(arg || ''));
    default: return home();
  }
}

window.addEventListener('hashchange', route);
// Glass catches the light where the pointer is.
document.addEventListener('pointermove', (e) => {
  const card = e.target.closest?.('.glass-card, .item, .cycle-detail');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`);
  card.style.setProperty('--my', `${e.clientY - r.top}px`);
}, { passive: true });
renderAccount();
route();
// Wake the server early so account pages answer quickly.
api.wake();
// Unused import guard for bundlers that drop side-effect-free modules.
void keyPoints;
