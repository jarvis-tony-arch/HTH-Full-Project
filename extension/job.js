// One product check, start to finish. A straight port of the app's
// AnalysisJob + SourceCollector (mobile/lib/features/reviews/), so the
// extension reads the same pages, in the same order, with the same limits:
//  1. read reviews on the shop the user is on
//  2. find the same product on other shops (in the browser) + match (server)
//  3. read reviews on confirmed matches   4. YouTube opinions (server)
//  5. analyse (server)
import { Source, canonical, fillUrl, identify, looksLikeMissingPage, searchQuery, shopsFor, searchUrl, shopLabel } from './shared/core.js';
import * as api from './shared/api.js';
import { TabReader } from './reader.js';

export const MIN_REVIEWS = 15;
const DEADLINE = 120000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Server copy of the page selectors if it's newer, else the bundled one. */
let cfgCache = null;
export async function loadSelectors() {
  if (cfgCache) return cfgCache;
  const local = await fetch(chrome.runtime.getURL('review_selectors.json')).then((r) => r.json());
  const remote = await api.reviewSelectors();
  cfgCache = remote && (remote.version || 0) >= (local.version || 0) ? remote : local;
  return cfgCache;
}

/** Shop sign-in/check pages: the extension never types, clicks or solves them. */
class Handoff {
  constructor(source, reader, reason) {
    this.source = source;
    this.reader = reader;
    this.reason = reason;
    this.settled = false;
    this.result = new Promise((res) => (this._res = res));
  }
  skip() {
    if (!this.settled) (this.settled = true), this._res(false);
  }
  resolved() {
    if (!this.settled) (this.settled = true), this._res(true);
  }
}

/** Reads one listing's reviews in a background tab. (SourceCollector) */
class Collector {
  constructor({ source, reader, newReader, cfg, onProgress, onNeedsUser, target = 150, budget = 40000, interactive = true, parallel = 3 }) {
    Object.assign(this, { source, reader, newReader, cfg, onProgress, onNeedsUser, target, budget, interactive, parallel });
    this.extra = []; // more tabs, so several review pages load at once
    this.asking = null; // a check page the user is looking at
    this.stopped = false;
    this.cutShort = null;
    this.spent = 0; // ms of our own reading time (time on a check page doesn't count)
    this.since = null;
  }
  stop() {
    this.stopped = true;
  }
  _startClock() {
    if (this.since == null) this.since = Date.now();
  }
  _stopClock() {
    if (this.since != null) (this.spent += Date.now() - this.since), (this.since = null);
  }
  elapsed() {
    return this.spent + (this.since == null ? 0 : Date.now() - this.since);
  }
  _resetClock() {
    this.spent = 0;
    this.since = Date.now();
  }
  get outOfTime() {
    return this.elapsed() > this.budget;
  }
  get enough() {
    return this.source.reviews.length >= this.target;
  }

  async run() {
    this._startClock();
    this.source.state = 'reading';
    this.onProgress();
    try {
      if (this.cfg.mode === 'page_api') await this._pageApiMode();
      else if (this.cfg.mode === 'scroll') await this._scrollMode();
      else await this._pagesMode();
      if (this.source.state !== 'skipped') {
        this.source.state = !this.source.reviews.length && !this.source.meta ? 'failed' : 'done';
      }
      if ((this.cutShort ?? this.outOfTime) && !this.source.note) this.source.note = 'Stopped early to keep things quick';
    } catch {
      this.source.state = this.source.reviews.length ? 'done' : 'failed';
    } finally {
      this._stopClock();
      this.extra.forEach((r) => r.dispose());
      this.extra = [];
      this.onProgress();
    }
  }

  /** The tabs to read review pages in: this source's tab plus a few more. */
  _readers() {
    while (this.newReader && this.extra.length < this.parallel - 1) this.extra.push(this.newReader());
    return [this.reader, ...this.extra];
  }

  /**
   * null when the user chose to skip. Never scrolls: Chrome doesn't draw
   * background tabs, so scrolling can't load more reviews there, and the
   * page's own timers run only about once a second, which made the app's
   * scroll-first read take 15 s per page instead of 2.
   */
  async _extract(meta = false, reader = this.reader) {
    let r = await reader.call('extract', this.cfg, { meta, scroll: false }, 8000);
    if (r == null && !this.stopped) {
      await sleep(2000);
      r = await reader.call('extract', this.cfg, { meta }, 8000);
    }
    if (r && r.blocked != null) {
      if (!(await this._askUser(String(r.blocked), reader))) return null;
      r = await reader.call('extract', this.cfg, { meta }, 8000);
    }
    if (r && r.error) return null;
    return r;
  }

  /** One check page at a time: pages that hit it together share the answer. */
  _askUser(reason, reader = this.reader) {
    if (this.source.state === 'skipped') return Promise.resolve(false);
    this.asking ??= this._askUserNow(reason, reader).finally(() => (this.asking = null));
    return this.asking;
  }

  async _askUserNow(reason, reader) {
    const signIn = reason.includes('signin') || reason.includes('login');
    const label = shopLabel(this.source.platform);
    if (!this.interactive || signIn) {
      this.source.state = 'skipped';
      if (signIn) this.source.signInWouldHelp = true;
      this.source.note = signIn
        ? `${label} shows more reviews to signed-in users, so only the first ones were read`
        : `${label} showed a check page, so only some reviews were read`;
      this.onProgress();
      return false;
    }
    this._stopClock();
    const h = new Handoff(this.source, reader, reason);
    this.source.state = 'needsUser';
    this.onNeedsUser(h);
    this.onProgress();
    const watcher = setInterval(async () => {
      const p = await reader.call('probe', this.cfg, {}, 4000);
      if (p && p.blocked == null && p.ready === 'complete') h.resolved();
    }, 1500);
    const ok = await Promise.race([h.result, sleep(300000).then(() => false)]);
    clearInterval(watcher);
    if (!ok) {
      this.source.state = 'skipped';
      this.source.note = 'Check skipped, so only some reviews were read';
    } else {
      this.source.state = 'reading';
      await sleep(1200);
    }
    this.onProgress();
    this._startClock();
    return ok;
  }

  _take(r, sample = '') {
    if (!r) return 0;
    const n = this.source.addAll(r.reviews || [], sample);
    if (r.meta && typeof r.meta === 'object') this.source.mergeMeta(r.meta);
    this.onProgress();
    return n;
  }

  get missingPage() {
    return !this.source.reviews.length && looksLikeMissingPage(this.source.meta?.title || '');
  }

  async _pagesMode() {
    const { cfg, source } = this;
    await this.reader.load(fillUrl(cfg.product_url, source.link));
    let first = await this._extract(true);
    if (first == null) return;
    for (let tries = 0; tries < 2; tries++) {
      const m = first.meta;
      if (m && m.title && m.price != null) break;
      await sleep(1500);
      const again = await this._extract(true);
      if (again == null) break;
      first = again;
    }
    this._take(first);
    if (this.missingPage) return;
    this._resetClock();

    const maxPages = cfg.max_pages ?? 8;
    if (!(await this._readPages(cfg.reviews_url, maxPages, '', () => this.enough || this.outOfTime))) return;
    this.cutShort = this.outOfTime && !this.enough;

    const crit = cfg.critical;
    if (crit && typeof crit === 'object' && !this.stopped) {
      const until = this.elapsed() + (crit.seconds ?? 20) * 1000;
      await this._readPages(crit.reviews_url, crit.max_pages ?? 3, 'critical', () => this.elapsed() > until);
    }
  }

  /** One review page in one tab, re-read until it stops growing. */
  async _readPage(reader, url, withMeta) {
    await reader.load(url);
    let r = await this._extract(withMeta, reader);
    // Pages keep drawing reviews after "finished": re-read until stable.
    for (let tries = 0; tries < 4 && r && r.blocked == null; tries++) {
      const before = (r.reviews || []).length;
      await sleep(before === 0 ? 1800 : 1200);
      const again = await this._extract(withMeta, reader);
      if (again == null) break;
      const after = (again.reviews || []).length;
      if (after >= before) r = again;
      if (after === before && before > 0) break;
    }
    return r;
  }

  /**
   * Reads review pages 1..maxPages, a few at a time in separate tabs (a
   * laptop copes easily, unlike a phone). Results are taken in page order,
   * with the app's rule: two empty pages in a row means there are no more.
   */
  async _readPages(template, maxPages, sample, until) {
    let emptyInARow = 0;
    for (let page = 1; page <= maxPages && !this.stopped && !until(); ) {
      const readers = this._readers();
      const batch = [];
      for (let i = 0; i < readers.length && page <= maxPages; i++, page++) {
        batch.push(this._readPage(readers[i], fillUrl(template, this.source.link, page), page === 1 && !sample));
      }
      for (const r of await Promise.all(batch)) {
        if (r == null) {
          if (this.stopped || this.source.state === 'skipped') return false;
          if (++emptyInARow >= 2) return true;
          continue;
        }
        if (this._take(r, sample) === 0) {
          if (++emptyInARow >= 2) return true;
        } else emptyInARow = 0;
      }
    }
    return true;
  }

  async _pageApiMode() {
    const { cfg, source } = this;
    await this.reader.load(fillUrl(cfg.reviews_url, source.link));
    const first = await this._extract(true);
    if (first == null) return;
    this._take({ meta: first.meta });
    if (this.missingPage) return;
    const maxPages = cfg.max_pages ?? 10;
    let empty = 0;
    for (let page = 1; page <= maxPages && !this.stopped && !this.enough && !this.outOfTime; page++) {
      let r = await this.reader.call('api', cfg, { id: source.link.productId, page });
      if (r && r.blocked != null) {
        if (!(await this._askUser(String(r.blocked)))) return;
        r = await this.reader.call('api', cfg, { id: source.link.productId, page });
      }
      if (this._take(r) === 0) {
        if (++empty >= 2) break;
      } else empty = 0;
    }
  }

  async _scrollMode() {
    const { cfg, source } = this;
    await this.reader.load(fillUrl(cfg.reviews_url, source.link));
    const first = await this._extract(true);
    if (first == null) return;
    this._take(first);
    if (this.missingPage) return;
    if (cfg.sort_click_text) {
      const s = await this.reader.call('sort', cfg);
      if (s && s.clicked) this._take(await this._extract());
    }
    const maxScrolls = cfg.max_scrolls ?? 10;
    let still = 0;
    for (let i = 0; i < maxScrolls && !this.stopped && !this.enough && !this.outOfTime; i++) {
      await this.reader.call('scroll', cfg, {}, 8000);
      const r = await this._extract();
      if (r == null) return;
      if (this._take(r) === 0) {
        if (++still >= 2) break;
      } else still = 0;
    }
  }
}

/** Search one shop for the product, in a background tab. (searchShop) */
async function searchShop(reader, platform, scfg, query) {
  await reader.load(searchUrl(scfg, query));
  const r = await reader.call('search', scfg);
  if (!r || r.blocked != null) return [];
  return (r.results || [])
    .filter((e) => e && typeof e === 'object')
    .map((e) => ({
      platform,
      title: e.title || '',
      brand: e.brand || '',
      url: e.url || '',
      image: e.image || '',
      price: e.price ?? null,
      rating: e.rating ?? null,
      rating_count: e.rating_count ?? null,
      sponsored: !!e.sponsored,
    }))
    .filter((l) => l.title && l.url.startsWith('http'))
    .slice(0, 8);
}

export class Job {
  /** [link] from identify(); [windowId] where the reading tabs open. */
  constructor(link, windowId, onChange, { readerFactory = null, cfg = null } = {}) {
    this.link = link;
    this.windowId = windowId;
    this.onChange = onChange;
    // Tests pass a fake reader and the selectors; the extension uses tabs.
    this.newReader = readerFactory || (() => new TabReader(windowId));
    this.cfg = cfg;
    this.stage = 'reading'; // reading | analysing | done | failed
    this.problem = null;
    this.sources = [];
    this.readers = new Map();
    this.searchReaders = new Set();
    this.handoffs = [];
    this.collectors = [];
    this.shopSearch = {}; // platform -> searching | found | notFound | failed
    this.matches = [];
    this.matchSummary = '';
    this.query = '';
    this.opinions = null;
    this.analysis = null;
    this.disposed = false;
    this.futures = [];
    this.startedAt = 0;
    this.pausedFor = 0;
    this.needsSignIn = false; // free checks used up
  }

  /** Same key as the server's free-check count: "platform:id". */
  get productKey() {
    return `${this.link.platform}:${this.link.productId}`;
  }

  get main() {
    return this.sources[0] || null;
  }
  get total() {
    return this.sources.reduce((n, s) => n + s.reviews.length, 0);
  }
  get questions() {
    return this.matches.filter((m) => m.decision === 'possible' && m.userSaysSame == null);
  }
  get pastDeadline() {
    return Date.now() - this.startedAt - this.pausedFor > DEADLINE;
  }
  changed() {
    if (!this.disposed) this.onChange(this);
  }

  async start() {
    if (!(await api.mayCheck(this.productKey))) {
      // Ask before opening any review pages, not after a minute of reading.
      this.needsSignIn = true;
      this.stage = 'failed';
      this.canRetry = false;
      this.changed();
      return;
    }
    api.wake();
    this.cfg ??= await loadSelectors();
    this.startedAt = Date.now();
    let pauseStart = null;
    this.watchdog = setInterval(() => {
      // ~2 minutes of our own time; time on a check page the user is
      // looking at doesn't count.
      if (this.handoffs.length) pauseStart ??= Date.now();
      else if (pauseStart != null) (this.pausedFor += Date.now() - pauseStart), (pauseStart = null);
      if (this.pastDeadline) this.collectors.forEach((c) => c.stop());
    }, 2000);

    const mainSrc = new Source(this.link);
    const mainDone = this._collect(mainSrc, 50000, true);
    while (!this.disposed && !(mainSrc.meta?.title) && !['done', 'failed', 'skipped'].includes(mainSrc.state)) {
      await sleep(300);
    }
    const meta = mainSrc.meta;
    if (meta && looksLikeMissingPage(meta.title) && !mainSrc.reviews.length) {
      this.collectors.forEach((c) => c.stop());
      this.handoffs.slice().forEach((h) => h.skip());
      clearInterval(this.watchdog);
      await mainDone;
      if (this.disposed) return;
      this._closeReaders();
      this.problem = `This product page couldn't be found on ${shopLabel(this.link.platform)}`;
      this.stage = 'failed';
      return this.changed();
    }
    let opinionsDone = null;
    let elsewhere = null;
    if (meta && meta.title) {
      this.query = searchQuery(meta);
      elsewhere = this._findElsewhere(meta);
      opinionsDone = api.independentOpinions(this.query).then((o) => {
        this.opinions = o;
        this.changed();
      });
    }
    await mainDone;
    if (elsewhere) await elsewhere;
    while (this.futures.length) {
      const f = this.futures.splice(0);
      await Promise.all(f);
    }
    if (opinionsDone) await Promise.race([opinionsDone, sleep(20000)]);
    clearInterval(this.watchdog);
    if (this.disposed) return;
    this._closeReaders();
    await this.analyse();
  }

  _collect(s, budget = 25000, interactive = false) {
    const pc = this.cfg.platforms?.[s.platform];
    this.sources.push(s);
    if (!pc) {
      s.state = 'failed';
      this.changed();
      return Promise.resolve();
    }
    const reader = this.newReader();
    this.readers.set(s, reader);
    const c = new Collector({
      source: s,
      reader,
      newReader: this.newReader,
      cfg: pc,
      budget,
      interactive,
      parallel: interactive ? 3 : 2,
      onProgress: () => this.changed(),
      onNeedsUser: (h) => {
        this.handoffs.push(h);
        h.reader.reveal();
        h.result.finally(() => {
          this.handoffs = this.handoffs.filter((x) => x !== h);
          this.changed();
        });
        this.changed();
      },
    });
    this.collectors.push(c);
    this.changed();
    return c.run();
  }

  async _findElsewhere(meta) {
    const cfg = this.cfg;
    const shops = shopsFor(meta, cfg).filter((p) => p !== meta.platform && cfg.search?.[p] && cfg.search[p].enabled !== false);
    shops.forEach((s) => (this.shopSearch[s] = 'searching'));
    this.changed();
    const found = [];
    for (const p of shops) {
      if (this.disposed || this.pastDeadline) {
        this.shopSearch[p] = 'failed';
        continue;
      }
      found.push(await this._searchOne(p));
    }
    await this._matchAndRead(meta, found.flat());
  }

  async _searchOne(p) {
    const reader = this.newReader();
    this.searchReaders.add(reader);
    this.changed();
    try {
      const list = await Promise.race([
        searchShop(reader, p, this.cfg.search[p], this.query),
        sleep(25000).then(() => {
          throw new Error('timeout');
        }),
      ]);
      this.shopSearch[p] = list.length ? 'found' : 'notFound';
      return list;
    } catch {
      this.shopSearch[p] = 'failed';
      return [];
    } finally {
      this.searchReaders.delete(reader);
      reader.dispose();
      this.changed();
    }
  }

  async _matchAndRead(meta, candidates) {
    if (this.disposed) return;
    const product = {
      platform: meta.platform,
      title: meta.title,
      brand: meta.brand,
      model: meta.model,
      url: meta.url,
      price: meta.price,
      rating: meta.rating,
    };
    const res = candidates.length ? await api.matchProducts(product, candidates) : null;
    if (!res) {
      this.matchSummary = candidates.length ? "Couldn't check other shops right now" : "Couldn't find this exact product elsewhere";
      return this.changed();
    }
    this.matches = (res.results || []).map((e) => ({
      decision: e.decision,
      confidence: Number(e.confidence) || 0,
      reasons: e.reasons || [],
      listing: e.candidate,
      userSaysSame: null,
    }));
    this.matchSummary = res.summary || '';
    this.matches.filter((m) => m.decision === 'match').forEach((m) => this._readMatch(m));
    this.changed();
  }

  _readMatch(m) {
    if (this.pastDeadline) return;
    const l = identify(m.listing.url);
    if (!l || !this.cfg.platforms?.[l.platform]) return;
    if (this.sources.some((s) => s.link.platform === l.platform && s.link.productId === l.productId)) return;
    this.futures.push(this._collect(new Source(l)));
  }

  /** User answered "Is this the same product?". */
  answer(m, same) {
    m.userSaysSame = same;
    if (same && this.stage === 'reading') this._readMatch(m);
    this.changed();
  }

  requestBody() {
    const confirmed = (m) => m.decision === 'match' || m.userSaysSame === true;
    return {
      product: this.main?.meta || { platform: this.link.platform, url: canonical(this.link) },
      sources: this.sources.map((s) => ({
        platform: s.platform,
        url: canonical(s.link),
        meta: s.meta,
        note: s.note,
        reviews: s.reviews,
      })),
      listings: this.matches.filter(confirmed).map((m) => ({ ...m.listing, confidence: m.confidence, reasons: m.reasons })),
      opinions: this.opinions,
      collected_at: new Date().toISOString(),
    };
  }

  async analyse() {
    this.stage = 'analysing';
    this.changed();
    const res = await api.analyzeReviews(this.requestBody());
    if (this.disposed) return;
    if (res === api.SIGNIN_REQUIRED) {
      this.needsSignIn = true;
      this.stage = 'failed';
      this.canRetry = true; // the reviews are read; sign in, then just analyse them
      await api.freeChecksUsedUp();
    } else if (!res) {
      this.problem = `We read ${this.total} reviews but couldn't reach our server to analyse them. Please check your internet and try again.`;
      this.stage = 'failed';
      this.canRetry = true;
    } else {
      await api.noteResult(this.productKey, res);
      const needSignIn = [...new Set(this.sources.filter((s) => s.signInWouldHelp).map((s) => s.platform))];
      this.analysis = needSignIn.length ? { ...res, signin_needed: needSignIn } : res;
      this.stage = 'done';
    }
    this.changed();
  }

  async retryAnalysis() {
    this.problem = null;
    this.needsSignIn = false;
    this.canRetry = false;
    await this.analyse();
  }

  _closeReaders() {
    for (const r of [...this.readers.values(), ...this.searchReaders]) r.dispose();
    this.readers.clear();
    this.searchReaders.clear();
    this.changed();
  }

  dispose() {
    this.disposed = true;
    clearInterval(this.watchdog);
    this.collectors.forEach((c) => c.stop());
    this.handoffs.slice().forEach((h) => h.skip());
    for (const r of [...this.readers.values(), ...this.searchReaders]) r.dispose();
  }
}
