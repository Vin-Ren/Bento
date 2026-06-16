// See https://svelte.dev/docs/kit/types#app.d.ts

declare global {
  // Build-time constant injected by vite.config.ts define - the @ffmpeg/core-mt
  // package version, used to version the MT-broken localStorage flag.
  const __FFMPEG_MT_VERSION__: string;

  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
