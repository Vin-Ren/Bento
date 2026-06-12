import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [sveltekit()],
  // ffmpeg.wasm spawns a module worker via `new Worker(new URL(...))`; esbuild's
  // dep pre-bundling mangles that URL, so keep these out of optimizeDeps.
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util']
  },
  test: {
    include: ['tests/**/*.{test,spec}.{js,ts}', 'src/**/*.{test,spec}.{js,ts}']
  }
});
