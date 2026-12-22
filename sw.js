/* Howzat service worker v58 — bulletproof offline shell for Cloudflare Pages.
   Fixes: (1) redirected /index.html responses can't be served to navigations,
   (2) first-visit offline (shell cached at install, never depends on 2nd load),
   (3) slow/"lie-fi" networks (network-first with short timeout),
   (4) audio Range requests (Safari) served from cache, (5) ignores ?source=pwa etc. */
const V = 'howzat-ultra-v58-offline';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'privacy.html',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg',
  'fonts/manrope.woff2', 'fonts/bricolage.woff2'];
const AUDIO = ['four', 'six', 'wicket', 'duck', 'runout', 'noball', 'freehit', 'wide', 'win']
  .flatMap(k => ['hi', 'en'].map(l => 'audio/' + l + '/' + k + '.mp3'));
const NAV_TIMEOUT = 3500;

/* A response that went through a redirect (Cloudflare: /index.html -> /) is rejected by the
   browser for navigations. Re-wrap the body into a clean, non-redirected Response. */
async function clean(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().blob();
  const h = new Headers(res.headers);
  return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
}
async function fetchFresh(url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (!res.ok) throw new Error('bad ' + res.status);
  return clean(res);
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(V);
    // Shell is critical: store the SAME clean document under both keys.
    try {
      const doc = await fetchFresh('./');
      await c.put(new Request(new URL('./', self.registration.scope).href), doc.clone());
      await c.put(new Request(new URL('index.html', self.registration.scope).href), doc);
    } catch (_) {
      try { const doc = await fetchFresh('index.html'); await c.put(new Request(new URL('index.html', self.registration.scope).href), doc); } catch (__) {}
    }
    await Promise.all(SHELL.filter(u => u !== './' && u !== 'index.html').map(u => fetchFresh(u).then(r => c.put(u, r)).catch(() => {})));
    // Audio is non-critical: cache in background without blocking activation.
    Promise.all(AUDIO.map(u => fetchFresh(u).then(r => c.put(u, r)).catch(() => {})));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.disable(); } catch (_) {} }
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k.startsWith('howzat') && k !== V).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

async function shellFromCache() {
  const c = await caches.open(V);
  return (await c.match(new URL('index.html', self.registration.scope).href, { ignoreSearch: true }))
    || (await c.match(new URL('./', self.registration.scope).href, { ignoreSearch: true }))
    || (await caches.match('index.html', { ignoreSearch: true }));
}

function navigate(e) {
  const r = e.request;
  return (async () => {
    const net = (async () => {
      const res = await fetch(r);
      if (res && res.ok && res.type !== 'opaqueredirect') {
        const cp = await clean(res.clone());
        const c = await caches.open(V);
        c.put(new URL('index.html', self.registration.scope).href, cp.clone());
        c.put(new URL('./', self.registration.scope).href, cp);
      }
      return clean(res);
    })();
    const timeout = new Promise(res => setTimeout(() => res(null), NAV_TIMEOUT));
    try {
      const first = await Promise.race([net.catch(() => null), timeout]);
      if (first && (first.ok || first.status < 500)) return first;
    } catch (_) {}
    const hit = await shellFromCache();
    if (hit) return hit;
    try { return await net; } catch (_) {}
    return new Response('<!doctype html><meta name=viewport content="width=device-width"><body style="font:16px system-ui;background:#080C18;color:#fff;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h2>Howzat is offline</h2><p>Open once with internet, then it works offline.</p></div>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  })();
}

async function rangeResponse(req, res) {
  const rng = req.headers.get('range');
  if (!rng || !res || res.status !== 200) return res;
  const buf = await res.clone().arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(rng);
  if (!m) return res;
  const size = buf.byteLength;
  let s = m[1] === '' ? size - parseInt(m[2], 10) : parseInt(m[1], 10);
  let en = m[1] !== '' && m[2] !== '' ? parseInt(m[2], 10) : size - 1;
  if (isNaN(s) || s < 0) s = 0; if (en >= size) en = size - 1;
  return new Response(buf.slice(s, en + 1), { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': 'bytes ' + s + '-' + en + '/' + size, 'Content-Length': String(en - s + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') { e.respondWith(navigate(e)); return; }
  if (u.pathname.endsWith('/sw.js')) return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    const hit = await c.match(r, { ignoreSearch: true });
    const upd = fetch(r.url, { cache: 'no-cache' }).then(async res => {
      if (res && res.ok && res.status === 200) c.put(u.origin + u.pathname, (await clean(res)).clone()).catch(() => {});
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(upd); return rangeResponse(r, hit); }
    const res = await upd;
    if (res) return rangeResponse(r, res);
    return new Response('', { status: 504, statusText: 'Offline' });
  })());
});
