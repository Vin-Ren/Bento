import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // Pure static output — no server, no SPA fallback (we prerender real routes).
    adapter: adapter({
      pages: 'build',
      assets: 'build',
      fallback: undefined,
      precompress: false,
      strict: true
    }),
    // Don't auto-register the service worker. In dev SvelteKit serves it via
    // `/@fs/.../service-worker.ts`, which can trip Vite's fs allow list, and it isn't
    // needed there: dev gets cross-origin isolation from Vite server headers (see
    // vite.config.ts). We register it manually in production only (see +layout.svelte).
    serviceWorker: {
      register: false
    }
  }
};

export default config;
