/* 하루기록 서비스워커 — network-first (항상 최신 우선, 오프라인이면 캐시). VERSION 은 app.js 의 BUILD 와 같게 유지 */
const VERSION = 'v2026.12.10f';
const CACHE = 'daylog-' + VERSION;
const ASSETS = ['./', 'index.html', 'style.css', 'db.js', 'sync.js', 'push.js', 'core.js', 'sheets.js', 'app.js', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('daylog-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'version') e.source && e.source.postMessage({ version: VERSION }); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firebase SDK·API 는 건드리지 않음
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});

/* 웹 푸시: 서버(정각 발송기)가 보낸 {title, body, url} 을 알림으로 표시. 같은 tag 라 새 알림이 이전 것을 대체 */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || '하루기록', {
    body: d.body || '', tag: 'daylog-hour', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png',
    data: { url: d.url || './#check' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#check', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) return c.focus().then(w => { if (w && 'navigate' in w) return w.navigate(url); });
    return self.clients.openWindow(url);
  }));
});

/* 푸시 구독이 브라우저에 의해 바뀌거나 만료되면(pushsubscriptionchange) 가능한 범위에서 다시 구독하고, 열려 있는 앱에 알림.
   서비스워커는 로그인 정보가 없어 서버 기록을 직접 못 고치므로, 앱이 다음에 열릴 때(또는 지금 열려 있으면 바로) 새 구독을 pushsub 에 반영함 */
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    try {
      const old = e.oldSubscription, key = old && old.options && old.options.applicationServerKey;
      if (!e.newSubscription && key) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch (err) { }
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    cs.forEach(c => c.postMessage({ type: 'pushsubchange' }));
  })());
});
