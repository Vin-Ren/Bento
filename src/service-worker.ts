/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

// Bento PWA service worker - precache the app shell, runtime-cache the rest.
import { build, files, prerendered, version } from '$service-worker';

declare const self: ServiceWorkerGlobalScope;

const CACHE = `bento-${version}`;

// Heavy vendored engines (GS/Tesseract wasm + lang) - cached on first use, not precached.
const HEAVY = /\/(gs|tesseract)\/|\.(wasm|gz)$/;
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

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);

      // Precached assets are immutable → cache-first.
      if (PRECACHED.has(url.pathname)) {
        const hit = await cache.match(url.pathname);
        if (hit) return hit;
      }

      try {
        const response = await fetch(request);
        // Runtime-cache same-origin GETs (incl. the lazily-fetched wasm/lang).
        if (response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await cache.match('/');
          if (shell) return shell;
        }
        throw new Error('offline and not cached');
      }
    })()
  );
});
