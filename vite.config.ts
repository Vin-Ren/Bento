import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

// Make the dev/preview document cross-origin isolated (ffmpeg.wasm-mt needs
// SharedArrayBuffer). In production the service worker stamps these headers; in
// dev/preview there's no SW (see svelte.config.js), so we set them here via a
// front-of-chain middleware. NOTE: Vite's `server.headers` option does NOT cover
// SvelteKit's SSR HTML response (the top-level document, which is what must carry
// COOP/COEP), so a middleware is required rather than the config option.
// credentialless mirrors the SW so cross-origin no-cors subresources (feedback API,
// OCR langdata) still load.
function crossOriginIsolation(): Plugin {
  const setHeaders = (
    _req: unknown,
    res: { setHeader(k: string, v: string): void },
    next: () => void
  ) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    next();
  };
  return {
    name: 'bento-cross-origin-isolation',
    configureServer(server) {
      server.middlewares.use(setHeaders);
    },
    configurePreviewServer(server) {
      server.middlewares.use(setHeaders);
    }
  };
}

export default defineConfig({
  plugins: [crossOriginIsolation(), sveltekit()],
  // ffmpeg.wasm spawns a module worker via `new Worker(new URL(...))`; esbuild's
  // dep pre-bundling mangles that URL, so keep these out of optimizeDeps.
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util']
  },
  test: {
    include: ['tests/**/*.{test,spec}.{js,ts}', 'src/**/*.{test,spec}.{js,ts}']
  }
});
