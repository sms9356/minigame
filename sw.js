'use strict';
// 뿅뿅 미니게임 파티 — 앱으로 설치했을 때 인터넷이 없어도 혼자 하기를 할 수 있게 사이트 파일을 보관한다.
// 인터넷이 되면 언제나 새 파일을 먼저 받고(업데이트가 바로 보이게), 안 될 때만 보관해 둔 파일을 쓴다.
const CACHE = 'pyong-v5.6.1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'fonts/Jua-Regular.ttf', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/qrcode.js', 'js/core.js', 'js/crews.js', 'js/skinkit.js', 'js/skins.js', 'js/games.js', 'js/games2.js', 'js/games3.js', 'js/games4.js', 'js/games5.js', 'js/games6.js', 'js/kinds.js', 'js/battle.js', 'js/teamplay.js', 'js/teamdraw.js', 'js/coop.js', 'js/raceui.js', 'js/config.js', 'js/app.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pyong-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || url.pathname.endsWith('/sw.js')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const root = req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
    const key = root ? 'index.html' : req;
    const net = fetch(req).then(r => { if (r.ok && r.type === 'basic') cache.put(key, r.clone()); return r; });
    // 서버가 잠에서 깨는 중이라 느리면, 보관해 둔 화면을 먼저 보여 준다 (4초)
    const old = await cache.match(key, { ignoreSearch: root });
    if (!old) return net;
    return Promise.race([net.catch(() => old), new Promise(r => setTimeout(() => r(old), 4000))]);
  })());
});
