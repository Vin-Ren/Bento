/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

// Bento PWA service worker - precache the app shell, runtime-cache the rest.
import { build, files, prerendered, version } from '$service-worker';

declare const self: ServiceWorkerGlobalScope;

const CACHE = `bento-${version}`;

// Heavy vendored engines (GS/Tesseract/FFmpeg wasm + lang) - cached on first use, not precached.
const HEAVY = /\/(gs|tesseract|ffmpeg)\/|\.(wasm|gz)$/;

// Cross-origin isolation: ffmpeg.wasm-mt needs SharedArrayBuffer, which requires
// COOP/COEP on the top-level document. A static host can't set headers, so we
// inject them here when serving navigations. credentialless keeps cross-origin
// no-cors subresources (feedback API, OCR langdata) working without CORP.
function withCOI(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
const PRECACHE = [...build, ...prerendered, ...files.filter((f) => !HEAVY.test(f))];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

const PRECACHED = new Set(PRECACHE);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Cross-origin (e.g. tessdata CDN for non-English OCR) goes straight to network.
  if (url.origin !== self.location.origin) return;

  const isNav = request.mode === 'navigate';

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);

      // Precached assets are immutable → cache-first.
      if (PRECACHED.has(url.pathname)) {
        const hit = await cache.match(url.pathname);
        if (hit) return isNav ? withCOI(hit) : hit;
      }

      try {
        const response = await fetch(request);
        // Runtime-cache same-origin GETs (incl. the lazily-fetched wasm/lang).
        if (response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return isNav ? withCOI(response) : response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return isNav ? withCOI(cached) : cached;
        if (isNav) {
          const shell = await cache.match('/');
          if (shell) return withCOI(shell);
        }
        throw new Error('offline and not cached');
      }
    })()
  );
});
