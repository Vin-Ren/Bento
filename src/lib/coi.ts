// Cross-origin isolation bootstrap (browser-only).
//
// ffmpeg.wasm-mt needs SharedArrayBuffer → the document must be cross-origin
// isolated. Our service worker injects COOP/COEP on navigations, but on the
// FIRST visit the SW isn't controlling yet, so the document loaded without those
// headers and `crossOriginIsolated` is false. Once the SW takes control, one
// reload re-fetches the document through it and isolation switches on.
//
// Guarded by a session flag so we never loop. If the SW never lands (e.g. SW
// unsupported), we simply stay non-isolated and the ffmpeg loader falls back to
// the single-thread core.
const RELOAD_FLAG = 'coi-reloaded';

export function bootstrapCOI() {
  if (typeof window === 'undefined') return;
  if (window.crossOriginIsolated) return; // already isolated — nothing to do
  if (!('serviceWorker' in navigator)) return;
  if (sessionStorage.getItem(RELOAD_FLAG)) return; // already tried this session

  const reloadOnce = () => {
    if (sessionStorage.getItem(RELOAD_FLAG)) return;
    sessionStorage.setItem(RELOAD_FLAG, '1');
    window.location.reload();
  };

  if (navigator.serviceWorker.controller) {
    reloadOnce();
  } else {
    // Wait for the freshly-installed SW to claim this page, then reload.
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
  }
}
