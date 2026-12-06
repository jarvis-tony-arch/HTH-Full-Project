// The extension's page reader: the Chrome version of the app's PageReader.
// Each reader is one background tab in the user's own browser, kept in a
// collapsed "HTH reading" tab group. Pages load exactly as the shop shows
// them to the user; the app's extract.js reads what's on screen.

let groupId = null;
let nextId = 1;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Reading tabs are noted in session storage so the service worker can close
// them if the side panel is closed in the middle of a check.
const OPEN = 'hth_reading_tabs';
let noting = Promise.resolve();
function note(tabId, open) {
  // One update at a time, so readers starting together don't lose each other's tabs.
  noting = noting.then(async () => {
    try {
      const ids = new Set((await chrome.storage.session.get(OPEN))[OPEN] || []);
      if (open) ids.add(tabId);
      else ids.delete(tabId);
      await chrome.storage.session.set({ [OPEN]: [...ids] });
    } catch {
      /* best effort */
    }
  });
}

async function addToGroup(tabId, windowId) {
  try {
    if (groupId != null) {
      try {
        await chrome.tabGroups.get(groupId);
        await chrome.tabs.group({ groupId, tabIds: [tabId] });
        return;
      } catch {
        groupId = null; // the group was closed
      }
    }
    groupId = await chrome.tabs.group({ tabIds: [tabId], createProperties: { windowId } });
    await chrome.tabGroups.update(groupId, { title: 'HTH reading', color: 'orange', collapsed: true });
  } catch {
    /* tab groups are optional */
  }
}

export class TabReader {
  constructor(windowId) {
    this.windowId = windowId;
    this.tabId = null;
    this.disposed = false;
  }

  async _ensureTab() {
    if (this.tabId != null) {
      try {
        await chrome.tabs.get(this.tabId);
        return true;
      } catch {
        this.tabId = null; // the user closed it
      }
    }
    if (this.disposed) return false;
    const t = await chrome.tabs.create({ url: 'about:blank', active: false, windowId: this.windowId });
    this.tabId = t.id;
    note(t.id, true);
    await addToGroup(t.id, this.windowId);
    return true;
  }

  /** Opens a page and waits for it to finish (or [timeout] ms). */
  async load(url, timeout = 15000) {
    if (this.disposed || !(await this._ensureTab())) return false;
    const tabId = this.tabId;
    const done = new Promise((resolve) => {
      let sawLoading = false;
      const timer = setTimeout(() => finish(false), timeout);
      function finish(ok) {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpd);
        chrome.tabs.onRemoved.removeListener(onRem);
        resolve(ok);
      }
      function onUpd(id, info) {
        if (id !== tabId) return;
        if (info.status === 'loading') sawLoading = true;
        if (info.status === 'complete' && sawLoading) finish(true);
      }
      function onRem(id) {
        if (id === tabId) finish(false);
      }
      chrome.tabs.onUpdated.addListener(onUpd);
      chrome.tabs.onRemoved.addListener(onRem);
    });
    try {
      await chrome.tabs.update(tabId, { url });
    } catch {
      return false;
    }
    const ok = await done;
    if (ok) await sleep(1500); // same settle time as the app
    return ok;
  }

  async currentUrl() {
    try {
      return (await chrome.tabs.get(this.tabId)).url || '';
    } catch {
      return '';
    }
  }

  /** Runs one extract.js action in the page and returns its result. */
  async call(action, cfg, opts = {}, timeout = 25000) {
    if (this.disposed || this.tabId == null) return null;
    const id = nextId++;
    const target = { tabId: this.tabId };
    const run = (async () => {
      await chrome.scripting.executeScript({ target, files: ['extract.js'] });
      const [res] = await chrome.scripting.executeScript({
        target,
        func: (i, a, c, o) => window.__hth.run(i, a, c, o),
        args: [id, action, cfg, opts],
      });
      const msg = JSON.parse(res.result);
      return msg && msg.result ? msg.result : null;
    })().catch(() => null);
    return Promise.race([run, sleep(timeout).then(() => null)]);
  }

  /** Shows this tab to the user (for an "are you a person?" check). */
  async reveal() {
    if (this.tabId == null) return;
    try {
      const t = await chrome.tabs.get(this.tabId);
      if (t.groupId !== -1) await chrome.tabs.ungroup(this.tabId);
      await chrome.tabs.update(this.tabId, { active: true });
    } catch {
      /* closed */
    }
  }

  dispose() {
    this.disposed = true;
    if (this.tabId != null) {
      chrome.tabs.remove(this.tabId).catch(() => {});
      note(this.tabId, false);
    }
    this.tabId = null;
  }
}
