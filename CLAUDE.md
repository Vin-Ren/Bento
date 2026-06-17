# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
pnpm install      # also vendors wasm engines into static/ (gs, tesseract, ffmpeg)
pnpm dev
pnpm check        # svelte-check (TypeScript)
pnpm lint         # prettier + eslint
pnpm test         # vitest unit tests
pnpm test:e2e     # playwright — run `npx playwright install chromium` first
pnpm build
```

Run a single vitest test: `pnpm test -- progressEstimator`
Run a single playwright spec: `pnpm test:e2e -- e2e/tools.spec.ts`

## Architecture

### Modular tool system

Every tool lives in `src/lib/tools/<id>/`:

- `spec.ts` — metadata only (eager-globbed at build time into the landing bundle)
- `process.ts` — the async worker: `process(input, opts) => Promise<ToolResult>`
- `index.ts` — exports `ToolModule { spec, load, process }` (lazy-loaded as its own Vite chunk)
- `Tool.svelte` — optional bespoke UI; when absent, `index.ts` loads the shared `ToolScaffold`

`src/lib/tools/index.ts` auto-discovers via two `import.meta.glob` calls. **Adding a tool = drop a folder. No registry edits.** Chain eligibility is data-driven: a tool's `accepts` + `produces` fields in `spec.ts` automatically wire it into the chain graph.

**Critical guardrail (ESLint-enforced):** `spec.ts` must import types only. Any runtime import (`./process`, `pdf-lib`, etc.) drags processing code into the eager landing bundle, which defeats the lazy-chunk split. The linter blocks this.

### COOP/COEP and ffmpeg-mt

`ffmpeg.wasm` needs `SharedArrayBuffer`, which requires cross-origin isolation (COOP + COEP headers). A static host can't set headers, so the service worker (`src/service-worker.ts`) injects them on every response. On first visit the SW isn't controlling yet, so `src/lib/coi.ts` triggers a one-shot reload once it takes control.

The ffmpeg engine (`src/lib/tools/_shared/ffmpeg.ts`) prefers the multi-thread (MT) wasm core when `crossOriginIsolated` is true and falls back to single-thread (ST) otherwise. Mobile engines that crash the MT pthread core are auto-detected on first failure and pinned to ST via `localStorage` (versioned so an engine upgrade clears the verdict).

### The Bench

`src/lib/bench/store.svelte.ts` is a Svelte 5 rune-based store that captures every tool output. Blobs go to IndexedDB (`idb-keyval`); metadata goes to `sessionStorage` (capped at 20 items). Chaining works by staging a `PendingChain` on the store, then navigating to `/t/<toolId>`; the tool page reads and clears it on mount.

### Processing pattern

Every `process.ts` follows the same contract:

```ts
export const process: ProcessFn = async ({ file }, { values, onProgress }) => {
  // 1. Download engine (LOAD_W ≈ 20% of the bar, cached after first use)
  onProgress?.(0, 'Downloading engine…');
  await getFFmpeg((d) => onProgress?.(d * LOAD_W, 'Downloading engine…'));
  // 2. Do the work (remaining 80%)
  onProgress?.(LOAD_W, 'Processing…');
  const data = await runFFmpeg(file, { ... });
  onProgress?.(1);
  return { blob, name, meta, cat };
};
```

Canvas-based tools (image, resize, etc.) skip the engine download and are fast enough to be `live: true` in spec (auto-run on file add and control change, no button press).

### Self-hosted engines

Heavy wasm engines are vendored under `static/` by install scripts in `scripts/`:

- `static/gs/` — Ghostscript (PDF compress)
- `static/tesseract/` — Tesseract + English LSTM model (~11 MB)
- `static/ffmpeg/` — ffmpeg MT + ST cores

These are not committed to git; `pnpm install` fetches them.

### Env config

Defined in `.env.example`; all `PUBLIC_*` (SvelteKit exposes them to the client):

- `PUBLIC_FEEDBACK_URL` — BentoFeedback `/v1` service endpoint
- `PUBLIC_SPLICE_URL` — external SPLICE editor link
- `PUBLIC_REPO_URL` — repo URL shown in the UI
