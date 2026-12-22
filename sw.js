/**
 * 회선 매니저 v5 - Service Worker (sw.js)
 * - GitHub Pages 상대 경로(./) 전용
 * - Apps Script 등 외부 도메인·POST 요청은 캐시하지 않고 그대로 통과
 * - index.html 수정 후 반영이 안 될 때는 CACHE_NAME 숫자를 올려주세요 (예: v5-2)
 */

const CACHE_NAME = 'line-manager-shell-v5-1';
const CORE_ASSETS = ['./', './index.html', './manifest.json'];
const ICON_ASSETS = ['./icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      // 아이콘 파일 중 하나가 누락돼도 서비스 워커 설치 자체가 깨지지 않도록 개별 처리
      await Promise.allSettled(
        ICON_ASSETS.map(async (url) => {
          const res = await fetch(url, { cache: 'no-cache' });
          if (res.ok) await cache.put(url, res);
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('line-manager-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Apps Script API(script.google.com 등) 포함 모든 외부 요청은 캐시 우회
  if (url.origin !== self.location.origin) return;

  // HTML 화면 요청: 네트워크 우선 (업데이트 즉시 반영, 오프라인일 때만 캐시 사용)
  const isPage =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html');

  if (isPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 아이콘·manifest 등 정적 파일: 캐시 즉시 응답 + 백그라운드 갱신
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }
      return networkFetch.then((res) => res || new Response('', { status: 503 }));
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
