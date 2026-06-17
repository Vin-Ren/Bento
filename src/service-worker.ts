/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

// Bento PWA service worker - precache the app shell, runtime-cache the rest.
import { build, files, prerendered, version } from '$service-worker';

declare const self: ServiceWorkerGlobalScope;

const CACHE = `bento-${version}`;

// Heavy vendored engines (GS/Tesseract/FFmpeg wasm + lang) - cached on first use, not precached.
const HEAVY = /\/(gs|tesseract|ffmpeg)\/|\.(wasm|gz)$/;

// Cross-origin isolation: ffmpeg.wasm needs SharedArrayBuffer, which requires
// COOP/COEP on the top-level document. A static host can't set headers, so we
// inject them here. credentialless keeps cross-origin no-cors subresources
// (feedback API, OCR langdata) working without CORP.
//
// Once the document is COEP-isolated, every same-origin subresource it embeds
// must clear the COEP checks — and a *dedicated worker* (ffmpeg's own Web Worker)
// is the strict case: its script response needs both a Cross-Origin-Resource-
// Policy header AND a Cross-Origin-Embedder-Policy that is at least as strong as
// the owner document's. With no COEP header the worker defaults to unsafe-none,
// fails the inheritance check, and the fetch is blocked (ERR_BLOCKED_BY_RESPONSE).
// @ffmpeg/ffmpeg registers no worker.onerror, so that block makes load() hang
// forever. So we stamp CORP + COEP on *every* same-origin response, plus COOP on
// navigations to actually open the isolated context.
function harden(response: Response, isNav: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
  if (isNav) {
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
const PRECACHE = [...build, ...prerendered, ...files.filter((f) => !HEAVY.test(f))];

self.addEventListener('install', (event) => {
  // No skipWaiting() — we let the open tab finish with its cached chunks.
  // The layout detects the waiting SW and prompts the user to reload.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

// The layout posts SKIP_WAITING when the user confirms the reload.
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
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
        if (hit) return harden(hit, isNav);
      }

      try {
        const response = await fetch(request);
        // Runtime-cache same-origin GETs (incl. the lazily-fetched wasm/lang).
        if (response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return harden(response, isNav);
      } catch {
        const cached = await cache.match(request);
        if (cached) return harden(cached, isNav);
        if (isNav) {
          const shell = await cache.match('/');
          if (shell) return harden(shell, isNav);
        }
        throw new Error('offline and not cached');
      }
    })()
  );
});
