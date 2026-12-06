// Adds a small "Check with HTH" button on product pages. It only adds the
// button; it never reads or changes the page. Reading happens later, in
// background tabs the side panel opens, the same way the app does it.
(() => {
  if (window.__hthButton) return;
  window.__hthButton = true;

  const isProduct = (href) => {
    let u;
    try {
      u = new URL(href);
    } catch {
      return false;
    }
    const p = u.pathname;
    switch (u.hostname.replace(/^www\./, '')) {
      case 'amazon.in':
        return /\/(dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}/i.test(p);
      case 'flipkart.com':
        return /\/p\/itm[a-z0-9]+/i.test(p) || (/\/p\//.test(p) && u.searchParams.has('pid'));
      case 'myntra.com':
        return /\/\d{6,10}\/buy\/?$/.test(p);
      case 'ajio.com':
        return /\/p\/[a-z0-9_-]+/i.test(p);
      default:
        return false;
    }
  };

  let host = null;
  const show = () => {
    if (host) return;
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:20px;bottom:24px;z-index:2147483646;';
    // Shadow DOM so the shop's styles and ours never mix.
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      button{all:unset;cursor:pointer;display:flex;align-items:center;gap:10px;padding:10px 18px 10px 10px;border-radius:999px;
        background:linear-gradient(135deg,#26325F,#121B45);color:#FFF8EC;font:700 14px/1 "Plus Jakarta Sans",system-ui,sans-serif;
        border:1px solid rgba(255,255,255,.16);box-shadow:0 12px 32px rgba(11,18,48,.45),0 0 0 6px rgba(255,107,87,.12);
        transition:transform 160ms cubic-bezier(.22,1,.36,1),box-shadow 160ms;letter-spacing:-.01em}
      button:hover{transform:translateY(-2px);box-shadow:0 16px 36px rgba(11,18,48,.5),0 0 0 8px rgba(255,107,87,.16)}
      button:active{transform:scale(.97)}
      .b{width:30px;height:30px;border-radius:50%;background:#FFF8EC;display:grid;place-items:center}
      svg{width:22px;height:22px}
      .x{all:unset;cursor:pointer;position:absolute;top:-8px;right:-6px;width:20px;height:20px;border-radius:50%;background:#121B45;
        color:#E9DEC8;font:700 12px/20px system-ui;text-align:center;border:1px solid rgba(255,255,255,.2)}
    </style>
    <button class="go" title="Read the reviews and get a verdict">
      <span class="b"><svg viewBox="28 28 52 52" aria-hidden="true"><path d="M41 29H67A11 11 0 0 1 78 40V56A11 11 0 0 1 67 67H54L35 79L39 67H41A11 11 0 0 1 30 56V40A11 11 0 0 1 41 29Z" fill="#121B45"/><path d="M41 48L50 57L67 40" fill="none" stroke="#FF6B57" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
      Check with HTH
    </button>
    <button class="x" aria-label="Hide">×</button>`;
    root.querySelector('.go').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'hth-check', url: location.href }).catch(() => {});
    });
    root.querySelector('.x').addEventListener('click', () => {
      host.remove();
      host = null;
      hidden = location.href;
    });
    document.documentElement.appendChild(host);
  };
  const hide = () => {
    host?.remove();
    host = null;
  };

  // Shops change pages without reloading, so check the address now and then.
  let last = '';
  let hidden = '';
  const check = () => {
    if (location.href === last) return;
    last = location.href;
    if (isProduct(last) && hidden !== last) show();
    else hide();
  };
  check();
  setInterval(check, 1000);
})();
