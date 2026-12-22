/**
 * 회선 매니저 PWA Service Worker (Network First)
 * - 온라인: 항상 최신 파일(index.html 등)을 서버에서 받아오고 캐시를 자동 갱신
 * - 오프라인: 마지막으로 저장된 캐시에서 화면을 표시
 * - Apps Script(/exec) 등 외부 API 요청은 가로채지 않음
 */

const CACHE_NAME = 'line-manager-runtime-v1';
const CORE_ASSETS = ['./', './index.html', './manifest.json'];

// 설치 시 즉시 활성화 대기 해제 + 기본 파일 캐시
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
});

// 활성화 시 이전 버전 캐시 정리 + 열려 있는 탭에 즉시 적용
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 네트워크 우선(Network First) 요청 처리
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // GET 요청이 아니거나 외부 도메인(Google Apps Script API 등)은 그대로 통과
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        // 정상 응답이면 캐시를 최신본으로 교체
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => {
        // 오프라인/네트워크 오류 시에만 캐시 사용
        return caches.match(req).then((cached) => cached || caches.match('./index.html'));
      })
  );
});
