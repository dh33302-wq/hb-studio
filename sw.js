// HB Studio 앱 껍데기 저장: 저장본으로 바로 열고, 뒤에서 새 버전을 받음(?v= 로 서버 캐시 우회). 적용은 index.html 의 checkUpd
// HB Studio BUILD 16 — 설치 앱과 일반 주소는 같은 최신 화면을 사용한다. 자료(드라이브)는 여기서 건드리지 않는다(자료 저장은 화면이 hbs-data 에).
const C = 'hbs-shell-v1', BASE = new URL('./', self.location).pathname;
const FILES = ['manifest.webmanifest', 'hbs-192.png', 'hbs-512.png', 'hbs-maskable-512.png'];
const FRESH = /(manifest\.webmanifest|\.png)$/;
const version = async response => response?.ok
  ? Number((await response.clone().text()).match(/const BUILD=(\d+)/)?.[1]) || 0 : 0;
let shellWrite = Promise.resolve();

async function latestShell(cache, origin) {
  const response = await fetch(new URL(BASE + 'index.html?v=' + Date.now(), origin),
    { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  const build = await version(response);
  const update = shellWrite.catch(() => {}).then(async () => {
    const saved = await cache.match('./');
    const savedBuild = await version(saved);
    if (build && build >= savedBuild) {
      await cache.put('./', response.clone());
      return response;
    }
    return saved || response;
  });
  shellWrite = update;
  return update;
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(cache => Promise.allSettled([
    cache.addAll(FILES), latestShell(cache, location.origin)
  ])));
});
// 같은 주소(github.io)의 다른 앱 캐시는 지우지 않는다: 이 앱 껍데기(hbs-shell-로 시작)만 정리한다
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hbs-shell-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 앱 껍데기(index.html·manifest·아이콘)만 다룬다. 나머지(드라이브 REST 등)는 건드리지 않고 브라우저에 맡긴다
  if (u.pathname !== BASE && u.pathname !== BASE + 'index.html' && !FILES.some(f => u.pathname === BASE + f)) return;
  if (u.pathname === BASE || u.pathname === BASE + 'index.html') {
    const cache = caches.open(C);
    const net = cache.then(c => latestShell(c, u.origin)).catch(() => null);
    e.waitUntil(net);
    e.respondWith(cache.then(async c => {
      const saved = await c.match('./');
      if (u.searchParams.has('chk')) return (await net) || saved || Response.error();
      // 저장본이 있으면 바로 연다(뒤에서 새 판을 받아 두고, 적용은 화면의 checkUpd 가 손 뗀 때 한다)
      return saved || (await net) || Response.error();
    }));
    return;
  }
  e.respondWith(caches.open(C).then(async c => {
    const key = u.pathname === BASE ? './' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(u.pathname + '?v=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(r => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => hit);
    return FRESH.test(u.pathname) ? net.then(r => r || hit) : (hit || net);
  }));
});
