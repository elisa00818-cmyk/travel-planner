// 여행 동선 도우미 서비스 워커(설치용 최소 구성)
// 입력: 페이지 요청 / 처리: 네트워크 그대로 쓰고, 끊겼을 때만 마지막으로 받은 첫 화면을 보여 줌 / 출력: 응답
const CACHE = 'tp-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && (u.pathname === '/' || u.pathname.startsWith('/vendor/') || u.pathname === '/kr-sgg.json')) {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(u.pathname === '/' ? '/' : e.request, copy));
    }
    return r;
  }).catch(() => caches.match(u.pathname === '/' ? '/' : e.request)));
});
