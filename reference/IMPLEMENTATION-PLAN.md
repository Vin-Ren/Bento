# Bento (ToolBento) — Implementation Plan

## Context

`reference/` holds a complete, throwaway **React + Babel-standalone prototype** of ToolBento
(`reference/toolbento/`) plus an **Engineering Addendum** that supersedes its deploy assumptions,
plus three **real, working single-file tools** (`reference/other_tools/`) that show how the
operations are actually done client-side.

The prototype is the design source of truth (bento launcher → 720px work column → The Bench drawer →
Feedback view), but it (a) eagerly loads everything via `<script type="text/babel">`, which the
addendum explicitly says must not ship (§C), and (b) mocks every operation. The goal is to rebuild it
as the stack the addendum mandates and make the tools real.

**Target outcome:** a fully static, code-split **SvelteKit + adapter-static + TypeScript** app
deployable to Cloudflare Pages, where the PDF/image tools run entirely in the browser (nothing
uploaded). This is the ToolBento project only; SPLICE (video) is a separate repo/origin and out of scope.

### Decisions locked (from user + addendum §A/§E)
- **Two phases.** Phase 1 = port the whole shell + interaction model with the prototype's *mocked*
  outputs, so the app is navigable and complete. Phase 2 = swap in **real client-side processing**
  per tool, using `reference/other_tools/` as the reference implementations.
- **Drop all in-app video for v1** (§A1/§A2). Remove `vid-compress`. The `Video Editor` flagship
  becomes an **external-destination tile** (`↗ external`) linking to SPLICE — not an in-app route,
  excluded from prerender entries.
- **Drop the dev Tweaks panel.** Lock its defaults: density `balanced`, index numbers on, mono
  category labels on. No user-facing settings drawer.
- **No cross-origin isolation** (no COOP/COEP) — nothing on this origin needs `SharedArrayBuffer`.

---

## Stack, tooling & libraries

### Core framework
- **SvelteKit 2 + Svelte 5 (runes mode)** + **TypeScript (strict)** + **Vite**.
  Svelte 5 specifically (not 4) — SPLICE is Svelte 5, and consistency is the addendum's whole
  rationale for choosing Svelte. Use runes (`$state`, `$derived`, `$effect`, `$props`) throughout.
- `@sveltejs/adapter-static`. `svelte.config.js`: no SPA fallback (we prerender real routes).
- Root `+layout.ts`: `export const prerender = true;`
- **Package manager: pnpm** (fast, strict node_modules — catches phantom deps). npm is an acceptable
  fallback; pick one and commit the lockfile.
- Deploy: Cloudflare Pages, static output. No server functions. `static/_headers` for cache control.

### Dev tooling
- **ESLint** (flat config: `typescript-eslint` + `eslint-plugin-svelte`) + **Prettier**
  (`prettier-plugin-svelte`). These ship from `npx sv create`.
- **svelte-check** for `.svelte` + TS type checking (CI gate).
- **vite-bundle-visualizer** (or `rollup-plugin-visualizer`) to verify per-tool code-splitting.
- Optional ergonomics: **Comlink** to wrap Web Worker RPC (ghostscript / heavy ops) instead of raw
  `postMessage`; **svelte-dnd-action** for the pdf-merge reorder list (vs. raw HTML5 DnD).

### Processing libraries (Phase 2) — all npm deps, no CDN, lazy-loaded per tool
| Tool(s) | Library | Notes |
|---|---|---|
| `pdf-merge`, `pdf-split`, `pdf-sign` | **`pdf-lib`** | vector ops; `copyPages`, page extraction, draw signature. Per `pdf_merger.html`. |
| `pdf-toimg` | **`pdfjs-dist`** | rasterize pages → canvas → Blob. Has its own worker; lazy-load. |
| `pdf-compress` | **`@jspawn/ghostscript-wasm`** (npm, **vendored/self-hosted**, not the reference's CDN) | runs in a Web Worker, **single-threaded → no `SharedArrayBuffer`, no COOP/COEP** (confirmed; this is why the reference needed no isolation). ~tens of MB wasm — fetch only when the tool runs. |
| `img-convert`, `img-resize`, `img-compress` | **Canvas API** (`toBlob`) **+ `@jsquash/avif` + `@jsquash/webp` fallback** | PNG/JPG/WebP encode via canvas is fine; **AVIF encode is Chrome-only** via `toBlob` (Safari/Firefox silently fall back to PNG) → use the jSquash wasm codec for AVIF (and as a consistent WebP path). |
| `img-removebg` | **`@imgly/background-removal`** + `onnxruntime-web` (**real, resolved**) | local inference; runs **single-threaded without `SharedArrayBuffer`** → keeps the no-COOP/COEP origin. ~40 MB (small) model, **self-hosted**, lazy. AGPL-3.0 — OK for public + personal, non-commercial (link the public repo for AGPL §13). Full research in `FULLY-FUNCTIONAL-PLAN.md`. |
| download / blobs | native `Blob` + anchor (prototype already does this) | no `file-saver` dep needed. |

Fonts: keep IBM Plex Mono + Sans, but **self-host** (e.g. `@fontsource/ibm-plex-*`) instead of the
Google `<link>` — removes a render-blocking third-party request and keeps the "nothing leaves the
origin" story clean. `font-display: swap` + preload.

---

## Code style & conventions
- **Svelte 5 runes** everywhere; `<script lang="ts">` in every component. No legacy `export let` /
  reactive `$:` — use `$props()`, `$state`, `$derived`, `$effect`.
- **Separate logic from UI.** All processing is a **pure async function** in a `.ts` module
  (`mergePdfs(files): Promise<Blob>`, `convertImage(file, opts): Promise<Blob>`); the `.svelte`
  component is a thin shell that calls it. This is the key enabler for headless unit tests and for
  moving work into a Worker without touching UI.
- **TypeScript strict**; explicit types on module boundaries (`catalog.ts`, `specs.ts`, `bench`,
  tool `ProcessResult`). Avoid `any`; model `ToolSpec`/`Control` as discriminated unions.
- **CSS:** the ported `app.css` (tokens + the prototype's global class CSS) stays **global and
  unscoped** — it is the cross-deploy identity contract (addendum §B) and must not be scoped away.
  New, component-only styling uses Svelte scoped `<style>`. Never lighten `--muted` (#6f6c65); oklch
  `--state-*` only in Feedback.
- **Naming:** components `PascalCase.svelte`; modules `camelCase.ts`; rune-store modules
  `*.svelte.ts`; SvelteKit route files keep framework conventions.
- Prettier + ESLint enforced in CI; no console noise in committed code.

## Directory structure
```
bento/
├─ src/
│  ├─ app.html, app.css (tokens + ported global styles), app.d.ts
│  ├─ lib/
│  │  ├─ catalog.ts                # CATS, TOOLS, ToolSpec types, SUGGESTED
│  │  ├─ bench/
│  │  │  ├─ store.svelte.ts         # rune-based Bench store (sessionStorage)
│  │  │  └─ media.ts                # catFromName, parseSize, chainTargets
│  │  ├─ feedback/                  # CLIENT ONLY — no server (service is a separate project)
│  │  │  ├─ types.ts                # shared shapes (mirror of the service contract)
│  │  │  └─ client.ts               # fetch wrappers → external feedback service URL
│  │  ├─ components/
│  │  │  ├─ Header.svelte  FileDropZone.svelte  ResultStrip.svelte
│  │  │  ├─ ToolScaffold.svelte  BenchDrawer.svelte  TargetSelect.svelte
│  │  │  ├─ launcher/   (Bento, HeroCell, FlagshipCell, ToolCell)
│  │  │  └─ controls/   (Seg, Range, Select, Toggle, DimRow, Placeholder)
│  │  ├─ tools/
│  │  │  ├─ index.ts                # the two import.meta.glob's (catalog + lazy loaders)
│  │  │  ├─ types.ts                # ToolSpec, ToolModule, ProcessResult contracts
│  │  │  ├─ _shared/                # FileDropZone host, zip(fflate), worker helper, controls
│  │  │  └─ <id>/  (spec.ts process.ts Tool.svelte [*.worker.ts])  # one folder per tool
│  │  └─ utils/  (formatSize.ts, download.ts, idb.ts)
│  └─ routes/
│     ├─ +layout.ts (prerender=true)  +layout.svelte  +page.svelte (launcher)
│     ├─ t/[toolId]/+page.ts (entries())  +page.svelte
│     └─ feedback/+page.svelte  (+page.ts fetches the external service)
├─ static/  (self-hosted wasm + removebg model, og/favicon)
├─ tests/  (unit + fixtures)   e2e/  (Playwright)
├─ svelte.config.js  vite.config.ts  tsconfig.json   # adapter-static — NO server, NO DB
└─ eslint.config.js  .prettierrc  package.json  pnpm-lock.yaml
```
*(The feedback **service** — its own repo with `+server.ts`/Hono, DB, `migrations/`, `wrangler.toml`/
`vercel.json` — is specced in `FEEDBACK-SERVICE-PLAN.md`, not here.)*

## Architecture

### Routes (addendum §A3, §D)
- `/` — launcher (bento grid). Full SSG.
- `/t/[toolId]` — the work column for one tool. `prerender = true` + `entries()` returns the catalog
  tool IDs **minus external tiles** (so `vid-editor` is excluded). Gives a real HTML doc per tool for
  direct links + refresh, with zero runtime server.
- `/feedback` — feedback view.
- The prototype's hash routing (`#/toolId`) is replaced by real paths; the width-shift animation
  (launch = wide `--maxw`, work = clamped 720px) is preserved via a layout class.

### Typed catalog = source of truth (derived from tool modules)
The catalog is **not** a hand-maintained array — it is **derived from the per-tool `spec.ts` files**
via the modular system in **`FULLY-FUNCTIONAL-PLAN.md` §1**. A tiny eager `import.meta.glob` of
`tools/*/spec.ts` builds `CATS`/`TOOLS`/chain targets/feedback target list with no tool chunk loaded.
- `Cat = 'pdf' | 'img' | 'vid'`; `ToolSpec` = `{id, cat, name, desc, flagship?, span?, external?,
  accepts?, produces?, samples?}` (HANDOFF §8 shape + data-driven chain rules).
- Video: `vid-editor` spec sets `external: <SPLICE_URL>`; `vid-compress` omitted.
- `SUGGESTED`, `targetLabel`, `FEEDBACK_SEED` live alongside in `src/lib/catalog.ts`.

### Per-tool code splitting (non-negotiable, addendum §C)
Each tool's UI + processing is a **lazily imported module** so `pdf-lib`, ghostscript-wasm, pdfjs, and
canvas codecs never enter the landing bundle. The lazy `import.meta.glob('./tools/*/index.ts')`
(non-eager) yields a `() => import()` per tool — Vite-analyzable splitting **and** auto-discovery, so
add/remove of a tool needs no registry edit. `/t/[toolId]/+page.svelte` awaits the matching loader
(`{#await}`). See `FULLY-FUNCTIONAL-PLAN.md` for the full module contract.

### Design tokens = cross-deploy contract (addendum §B)
Port the `:root` token block + `.tb-home` partial from `reference/toolbento/styles.css` verbatim into
`src/app.css` / a `tokens.css`. `--muted` stays `#6f6c65` (do not lighten). The oklch `--state-*`
colors are used **only** in the Feedback view. The whole 38KB `styles.css` is ported as the baseline
stylesheet (global, not scoped) — it is already framework-agnostic class CSS.

### State (addendum §D — Route + Bench + Tweaks; Tweaks dropped)
- **Bench** — port `reference/toolbento/bench.jsx` to a rune store in `src/lib/bench/store.svelte.ts`
  (`catFromName`, `parseSize`, chain targets from `accepts`/`produces`), capped at 20.
  **Persistence (revised — review §R3):** `sessionStorage` can only hold strings (~5 MB), so it keeps
  **metadata only**; the actual output **`Blob`s live in IndexedDB** (`idb-keyval`, keyed by item id).
  Phase 1 stores just `{name,size,meta}` (mock); Phase 2 writes the real Blob to IDB so re-download and
  cross-route chaining survive reloads. Chaining passes the file via the store/IDB (never the URL).
  On load, prune metadata whose Blob is missing from IDB.
- **Pending-chain** transient state, as in the prototype.
- **Feedback** is no longer view-local — it is backed by an **external standalone service** (see
  "Feedback" section + `FEEDBACK-SERVICE-PLAN.md`). The view fetches the list and posts
  submissions/votes via `feedback/client.ts`; optimistic UI for vote toggles. Bento holds no server.

---

## Feedback — external service, Bento is a client (revised — §R10)

**Decision:** feedback is **not** built into Bento. It lives in a **standalone, independently-deployed
service** that the whole family shares — full design in **`FEEDBACK-SERVICE-PLAN.md`**. This removes
the only dynamic surface from Bento, so **Bento stays pure `adapter-static`** (no `+server.ts`, no DB,
no wrangler DB binding, trivial deploy on either Cloudflare or Vercel). The earlier in-app
`+server.ts`/D1 design (and the §R1/§R2 schema, endpoints, CORS, abuse controls) **moved into that
service doc**.

**What Bento ships for feedback:**
- `src/lib/feedback/client.ts` + `types.ts` — a thin fetch client pointing at the service URL
  (env/config), sending `app:'toolbento'` and `target:<tool id>`.
- `src/routes/feedback/+page.svelte` (+ `+page.ts` that loads the list from the service) — the same
  view as the prototype, now reading/writing the external API. `voter_id` lives in `localStorage`.
- No server code, no database, no secrets in Bento. SPLICE and the standalone tools embed the same
  client with their own `app` value.

## Component port map (prototype → Svelte)

| Prototype (`reference/toolbento/`) | New Svelte location | Notes |
|---|---|---|
| `app.jsx` (App, HomeBar, WorkPanel) | `src/routes/+layout.svelte`, `Header.svelte` | keyboard nav, width-shift class, Escape-to-home |
| `launcher.jsx` (Launcher, Hero/Flagship/ToolCell) | `src/routes/+page.svelte` + `lib/components/launcher/*` | search, cat filters, arrow-key grid nav |
| `panel.jsx` (FileDropZone, ResultStrip, PdfMergeTool) | `lib/components/FileDropZone.svelte`, `ResultStrip.svelte`, `lib/tools/PdfMerge.svelte` | shared primitives + the one fully-built tool |
| `toolui.jsx` (ToolScaffold, control primitives, SPECS) | `lib/components/ToolScaffold.svelte`, `lib/components/controls/*`, `lib/tools/specs.ts` | spec-driven generic tool (drop→controls→preview→run→result) |
| `bench.jsx` | `lib/bench.ts` + `lib/components/BenchDrawer.svelte` | store + drawer |
| `feedback.jsx` (FeedbackPanel, TargetSelect) | `src/routes/feedback/+page.svelte` + `lib/components/TargetSelect.svelte` | state colors live here only |
| `tweaks-panel.jsx`, `videoeditor.jsx` | — | **dropped** |

The `FileDropZone`'s "fabricate a fake file on click" behavior (Phase 1) is replaced in Phase 2 by a
real `<input type=file>` / drag-drop reading actual `File` objects.

---

## Phase 1 — Static shell with mocked outputs
Goal: pixel-faithful, fully navigable app on the new stack; outputs still simulated.
1. Scaffold SvelteKit + adapter-static + TS; port tokens + full `styles.css`; fonts.
2. Build the layout/header, width-shift, footer; keyboard nav + Escape.
3. Port catalog to `catalog.ts` (video dropped/external).
4. Build `/` launcher: hero, search, category chips, flagship + tool cells, empty state, arrow-nav.
5. Build `/t/[toolId]` with prerender `entries()`; wire the dynamic tool registry.
6. Port `ToolScaffold` + control primitives + `specs.ts`; render every PDF/image tool from its spec
   (mocked `result()`), plus the bespoke `PdfMerge`.
7. Port Bench store + drawer (sessionStorage, chaining → route nav with pending file).
8. Port `/feedback` (filters, vote, submit, TargetSelect; oklch state colors).
9. External tile: `Video Editor` cell renders `↗ external`, opens SPLICE in a new tab; never fakes
   an inline expand. Confirm it's absent from prerender entries.

**Phase 1 done when:** every route prerenders, the bundle is code-split (verify landing chunk has no
`pdf-lib`), and all interaction (search, nav, chain, feedback) works against mocks.

## Phase 2 — Real client-side processing (per tool, lazy)
Replace each tool's mocked `result()` with real processing, reading actual `File` objects. Reference
implementations in `reference/other_tools/`:
- **`pdf-merge`** → `pdf-lib` (`PDFDocument.create/load/copyPages`), per `pdf_merger.html`. Real
  drag-to-reorder file list; output via Blob download. Install `pdf-lib` as a dep (no CDN).
- **Image tools** (`img-convert`, `img-resize`, `img-compress`) → **Canvas API**
  (`createImageBitmap` → canvas → `toBlob(mime, quality)`) + `@jsquash` for AVIF/WebP. `img-removebg`
  → **`@imgly/background-removal`** (resolved; see `FULLY-FUNCTIONAL-PLAN.md`), self-hosted, single-
  threaded, no isolation.
- **`pdf-compress`** → `@jspawn/ghostscript-wasm` in a **Web Worker module** (`*.worker.ts`, vendored
  npm, not the reference's CDN blob-URL), per `pdf_compressor.html`. Worker-scoped, single-threaded →
  **no `SharedArrayBuffer`**, confirming the no-isolation decision holds.
- **`pdf-split`, `pdf-toimg`, `pdf-sign`** → `pdf-lib` (+ `pdfjs-dist` for `pdf-toimg`
  rasterization). No reference file provided; implement from the same client-side pattern.
- Bench items in Phase 2 carry real output bytes/Blobs so chaining + download use real data.

**Per-tool acceptance:** real input file in → correct real file out, downloaded; processing stays in
the lazy chunk; landing/other tools unaffected.

---

## Critical files to create
- `svelte.config.js` (`adapter-cloudflare`/`adapter-auto`), `vite.config.ts`,
  `src/routes/+layout.ts` (prerender), `src/routes/+layout.svelte`
- `src/lib/catalog.ts`, `src/lib/bench/store.svelte.ts`, `src/lib/bench/media.ts`,
  `src/lib/tools/index.ts` (the two `import.meta.glob`s), `src/lib/tools/types.ts`
- `src/routes/+page.svelte`, `src/routes/t/[toolId]/+page.svelte` (+`+page.ts` with `entries()`),
  `src/routes/feedback/+page.svelte` (+`+page.ts`)
- `src/lib/components/`: `Header`, `FileDropZone`, `ResultStrip`, `ToolScaffold`, `BenchDrawer`,
  `TargetSelect`, `controls/*`, `launcher/*`
- `src/lib/tools/<id>/`: per-tool `spec.ts` + `process.ts` + `Tool.svelte` (+ `*.worker.ts`)
- `src/lib/feedback/`: `types.ts`, `client.ts` (**client only** — the service is a separate repo)
- `src/app.css` (ported tokens + `styles.css`)
- Deploy: `adapter-static` (no server/DB in Bento). The feedback service's files live in its own
  project — see `FEEDBACK-SERVICE-PLAN.md`.

## Testing
- **Unit — Vitest (Node).** Pure logic, no DOM: `formatSize`, `parseSize`, `catFromName`, chain-target
  resolution, range-parsing, feedback validation/sanitization. **`pdf-lib` runs in Node** (no browser
  needed) → `mergePdfs`/`splitPdf`/`signPdf` are unit-testable headlessly against `tests/fixtures/`
  (assert page counts, byte output). Correcting an earlier overstatement: only *canvas/render/wasm*
  needs a browser.
- **Processing needing a browser — Playwright** (preferred over still-maturing Vitest browser mode):
  canvas image ops, `pdfjs` rasterization, ghostscript-wasm, `@imgly` removebg — drive the real tool
  with a fixture file and assert the downloaded output (mime/size/validity).
- **Component — `@testing-library/svelte` (runes) + Vitest.** Launcher search/filter + arrow-key nav,
  Bench store transitions (add/chain/clear/persist incl. IDB), Feedback optimistic vote/submit (API
  mocked).
- **Feedback (client only in Bento).** Test the view against a **mocked service** (MSW or fetch
  mock) — list render, optimistic vote/revert, submit. The real API tests (validation, vote
  upsert/retract, aggregate ranking, CORS allowlist, bound statements) live in the **feedback
  service** repo — see `FEEDBACK-SERVICE-PLAN.md`.
- **E2E — Playwright.** Verification flows below; assert prerendered routes exist and a real tool run
  yields a download. Add an **a11y smoke** (axe) and a **bundle-budget** assertion (landing chunk
  excludes heavy libs).
- **CI gates:** `svelte-check`, ESLint, `vitest run`, `playwright test`, build.

## Performance considerations
- **Per-tool code-splitting is the headline lever** (addendum §C). The lazy
  `import.meta.glob('./tools/*/index.ts')` keeps Vite's splitting analyzable. **Guardrail (§R4):**
  `spec.ts` must import **types only** — if a spec pulls in `process.ts`/`pdf-lib`, the eager spec glob
  drags it into the landing bundle. CI bundle-budget check: **landing chunk excludes** `pdf-lib`,
  `pdfjs`, ghostscript, `@jsquash`, `@imgly`.
- **Lazy + worker-isolated heavy work.** ghostscript-wasm (tens of MB) and pdfjs fetch only when the
  tool *runs*, not when it opens; run them (and large `pdf-lib`/canvas ops) in a **Web Worker**
  (Comlink) so the 720px UI never blocks. Use `OffscreenCanvas` in-worker where supported.
- **Launcher LCP:** prerendered HTML paints immediately; lean Svelte 5 runtime; self-hosted fonts
  with `font-display: swap` + preload. No third-party render-blocking requests.
- **No COOP/COEP** (confirmed) → fonts, images, and lazy chunks load unencumbered; ghostscript runs
  single-threaded without `SharedArrayBuffer`.
- **Memory hygiene:** `URL.revokeObjectURL` after downloads (prototype already does), release
  `ArrayBuffer`s/`Blob`s post-process, Bench capped at 20, `transfer` buffers into/out of workers.
- **Routing:** `data-sveltekit-preload-data="hover"` on tool links warms the route + its chunk.
- **Feedback:** `Cache-Control` edge-cached GET + indexed aggregate keep the only network-bound view
  snappy (no denormalized counter needed).
- **Caching headers:** long immutable cache for hashed `_app/` assets + vendored wasm/model; short
  cache on the feedback API — set portably (response headers / `vercel.json` / `wrangler` rules).
- **Feature-detect, don't assume:** `OffscreenCanvas`, AVIF encode, WebGPU vary by browser — detect
  and fall back (jSquash for AVIF, main-thread canvas if no `OffscreenCanvas`).

## Accessibility (was missing — §R5)
- **Focus management on route change:** moving from launcher → work column must move focus to the
  panel `<h1>` (SvelteKit doesn't do this for client nav); same returning home.
- **`aria-live`** region for processing status + results so screen readers announce "Working…" /
  "merged.pdf ready". The Bench drawer is a **focus-trapped** dialog (Esc closes, focus returns to the
  trigger) — the prototype's drawer has neither.
- Keyboard parity: the launcher's arrow-grid nav must not strand keyboard users; every control is a
  real `<button>`/`<input>` (prototype already does this) with visible focus rings.
- Contrast: verify the oklch `--state-*` chips and `--muted` mono hit **AA** at their small sizes
  (addendum already pins `--muted` for this); never rely on color alone for bug-vs-feature (keep the
  text label).
- `prefers-reduced-motion`: gate the 420ms width-shift + fades.
- CI: axe smoke test in Playwright.

## Error handling & resilience (was missing — §R6)
Real tools fail; the mocked prototype never modelled it. `ToolScaffold` needs a first-class **error
state** alongside busy/result:
- Wrap every `process()` in try/catch → render a clear inline error (corrupt/encrypted PDF, decode
  failure, OOM on huge inputs), not a silent hang. Mirror the reference tools' status pattern.
- **Input guards:** validate type/extension, warn past a size threshold (e.g. >100 MB) before loading
  into memory; cap pixel dimensions for canvas ops to avoid tab crashes.
- **Worker lifecycle:** terminate + surface a friendly message on worker error/crash; allow retry;
  don't leave the UI in "Working…".
- Feedback fetches: handle offline/5xx with a retry + non-blocking toast; optimistic vote reverts on
  failure.

## Open items to confirm during build
- ~~Feedback adapter fork~~ — **resolved: feedback is an external service (§R10); Bento stays
  `adapter-static`.** Service stack (Hono vs SvelteKit-API) + its deploy/DB live in
  `FEEDBACK-SERVICE-PLAN.md`.
- **Bento deploy target:** Cloudflare vs Vercel — now a non-issue (pure static serves on either; no DB).
- **Feedback service URL** (env) for the client to point at.
- SPLICE URL for the external Video Editor tile (placeholder until SPLICE exists).
- ~~`img-removebg` processing path~~ — **resolved: real via `@imgly/background-removal`,
  self-hosted, single-threaded (no SAB/COOP-COEP).** See `FULLY-FUNCTIONAL-PLAN.md` research.
- Feedback type×status split + catalog index-number persistence (HANDOFF §11) — default to prototype
  behavior unless told otherwise.

## Verification
- `build` → confirm a prerendered HTML doc exists for `/`, each non-external `/t/<id>`, and
  `/feedback`; no `vid-*` doc for the external editor.
- Inspect `_app/` chunks: landing entry must **not** include `pdf-lib`, `pdfjs`, ghostscript,
  `@jsquash`, or `@imgly`; each appears only in its tool's chunk.
- `npm run preview`: walk `/`, open a tool via click + keyboard (`/` to search, arrows, Enter),
  run a tool, send result to Bench, chain into another tool, refresh a `/t/<id>` URL directly,
  click the external Video Editor tile (new tab).
- **Feedback (from Bento):** point the client at the running service (or a local instance) — submit a
  report, reload and confirm it's listed; vote up→down→retract and confirm the summed score; confirm
  ranked order. (CORS-allowlist + double-vote-rejection are verified in the service repo.)
- Phase 2: for each ported tool, process a real file and diff the output against the reference
  single-file tool's output for the same input/settings.

---

## Best-practice review & hardening (self-critique pass)

**Verdict:** the spine is solid and idiomatic — SvelteKit + Svelte 5 runes, prerendered pages,
per-tool code-splitting, logic-split-from-UI, client-side processing. The fixes below correct three
things that were over-engineered or subtly wrong and close four genuine gaps. All are folded into the
sections above; this is the audit trail.

**§R1/§R10 — Deploy & feedback (superseded by §R10).** First idea "adapter-static + Cloudflare
`/functions`" baked in two routing conventions + Cloudflare lock-in. Interim fix was `+server.ts` +
`adapter-cloudflare`/`auto` with portable libSQL. **Final (§R10): feedback is extracted to its own
service, so Bento has no server at all → back to pure `adapter-static`, deployable to Cloudflare or
Vercel trivially (static).** The Cloudflare-vs-Vercel + DB-portability decision **moves to the
feedback service** (`FEEDBACK-SERVICE-PLAN.md`); it no longer touches Bento.

**§R2 — Vote storage was over-engineered + wrong for D1.** Denormalized `score` + "single
transaction" assumed interactive transactions D1 doesn't have, and added a race for a non-problem.
Revised → **no counter; sum on read** (indexed aggregate, edge-cached); atomic multi-writes use
`batch()`. Simpler and correct. *(Now implemented in the feedback service.)*

**§R3 — Bench Blob persistence gap.** `sessionStorage` is strings-only, so real outputs would vanish
on reload, breaking re-download/chain. Revised → **Blobs in IndexedDB** (`idb-keyval`), metadata in
session; prune orphans on load.

**§R4 — Modular-system guardrail.** The eager `spec.ts` glob is load-bearing: a spec that imports its
processing code would pull `pdf-lib`/wasm into the landing bundle. Enforce **`spec.ts` = types only**
(eslint `no-restricted-imports` + the bundle-budget test).

**§R5 — Accessibility was absent.** Added a section: focus-on-route-change, `aria-live` status, a
focus-trapped Bench dialog, contrast/AA, reduced-motion, axe in CI.

**§R6 — Error/resilience was absent** (the mock never failed). Added: `ToolScaffold` error state,
input/size guards, worker-crash recovery, feedback-fetch retry.

**§R7 — Testing claims corrected.** `pdf-lib` tests run headless in **Node**; only canvas/pdfjs/wasm
need a **browser → Playwright** (over still-maturing Vitest browser mode).

**§R8 — Phase 1 minimizes throwaway.** Build Phase 1 with the **real** `FileDropZone` (real `File`s)
and real result/Bench plumbing; **mock only the `process()` body**. Far less rework than the
prototype's fabricated-file path; Phase 2 just fills in real `process()` per tool.

**§R9 — Cohesion duplication tipping point.** Copying tokens + `feedback/client.ts` into each surface
is fine now (addendum §B). Tipping point: **≥3–4 surfaces or first schema change that breaks a copy**
→ extract a tiny shared workspace package.

**§R10 — Feedback extracted to a standalone service.** Because feedback is family-wide (multi-origin)
and was the *only* thing forcing a server onto Bento, it becomes its own independently-deployed service
(`FEEDBACK-SERVICE-PLAN.md`). Every app is a thin client over CORS. Net: Bento (and SPLICE, and each
standalone tool) stays static; one shared inbox; the server/DB/abuse concerns live in one place.
Trade-off: one extra small deploy + a public write endpoint to secure — justified *only* by the
multi-consumer requirement (would be premature for a single form).

**Honest residual risks (accepted):** anonymous `voter_id` voting is best-effort, not tamper-proof;
the `@imgly` removebg model is a ~40 MB one-time download for that tool; single-threaded WASM (no SAB)
trades some speed to keep the origin isolation-free. All are deliberate, documented trade-offs.
