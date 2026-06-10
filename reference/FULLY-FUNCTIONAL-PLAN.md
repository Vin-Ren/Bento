# Bento — Fully-Functional App Plan (modular tools + per-tool TODOs)

Companion to `IMPLEMENTATION-PLAN.md`. That doc covers the stack, shell, bench, feedback backend, and
the two-phase approach. **This doc covers the end state:** a **modular tool system** where adding or
removing a tool is a drop-in/drop-out of one folder, and a **TODO checklist for every tool** in the
ToolBento prototype catalog so each becomes fully functional client-side. Video stays **external**
(SPLICE), referenced only.

---

## 1. Modular tool system (the core ask)

**Goal:** add a tool = create one folder; remove a tool = delete it. No central list to hand-edit, no
launcher/route/registry edits, and **per-tool code-splitting is preserved**.

### A tool is a self-contained folder
```
src/lib/tools/<id>/
├─ spec.ts        # metadata ONLY — id, cat, name, desc, flagship?/span?, chain rules, samples
├─ process.ts     # pure async: process(input, opts) => Promise<ToolResult>  (the real op)
├─ Tool.svelte    # UI — usually <ToolScaffold spec={…}>, bespoke only when needed
├─ *.worker.ts    # optional (e.g. ghostscript)
└─ index.ts       # default export: ToolModule { spec, load: () => Tool, process }
```

### Two globs, one wiring file (`src/lib/tools/index.ts`)
```ts
// Eager — tiny metadata only. Builds the catalog with NO tool chunk loaded.
const specs = import.meta.glob('./*/spec.ts', { eager: true });
// Lazy — heavy UI+processing. Returns () => import(), so each tool is its own chunk.
const modules = import.meta.glob('./*/index.ts');
```
- `specs` → the **catalog is derived** (no separate `data.ts` TOOLS array to keep in sync). The
  launcher grid, `/t/[toolId]` `entries()`, chain targets, and the feedback target list all read
  from here.
- `modules` → the lazy loader the work column awaits when a tool opens. Vite still splits each tool.
- **Add a tool:** drop a folder in → it appears in the grid + gets a prerendered route automatically.
  **Remove a tool:** delete the folder → it vanishes everywhere. Zero other edits.

### Contracts (`src/lib/tools/types.ts`)
```ts
type Cat = 'pdf' | 'img' | 'vid';
interface ToolSpec {
  id: string; cat: Cat; name: string; desc: string;
  flagship?: boolean; span?: 1 | 2;
  external?: string;                       // set => external tile (SPLICE), no route, no process
  accepts?: Cat[];                         // chain IN: media types this tool ingests
  produces?: Cat | 'archive' | null;       // chain OUT: what its result feeds next (null = terminal)
  samples?: SampleFile[];
}
interface ToolResult { blob: Blob; name: string; meta: string; cat: Cat | null; }
interface ToolModule {
  spec: ToolSpec;
  load: () => Promise<Component>;          // the Svelte UI
  process?: (input: ToolInput, opts: Record<string, unknown>) => Promise<ToolResult>;
}
```
- **Chain rules become data** (`accepts`/`produces`) instead of the prototype's hard-coded
  `chainTargets(cat)`. The Bench computes targets generically: tools whose `accepts` includes the
  item's `cat`. Adding a tool auto-joins the chain graph.
- **Spec-driven UI is the default.** Simple tools declare controls (`seg|range|select|toggle|text|
  dim`) and a `process`; `ToolScaffold` renders drop → controls → preview → run → result. Only
  genuinely bespoke tools (e.g. pdf-merge's reorder list) ship a custom `Tool.svelte`.
- **External tools** (SPLICE) are a spec with `external` set and no `process`/`load`: the launcher
  renders an `↗ external` tile; excluded from prerender `entries()` and from chain targets.

### Shared building blocks (`src/lib/tools/_shared/`)
Reused across tools so a new tool is mostly declaration: `FileDropZone`, `ResultStrip`, control
primitives, `formatSize`/`download`, `zip()` (**fflate**, tiny) for multi-file outputs, canvas
helpers, and a `runInWorker()` (Comlink) wrapper.

### Acceptance for the system itself
- [ ] Dropping a new `tools/foo/` folder with a valid `spec.ts` makes it appear on `/`, get a
      prerendered `/t/foo`, and join chain targets — with **no other file edited**.
- [ ] Deleting a tool folder removes it everywhere and the build still passes.
- [ ] Bundle check: each tool's `pdf-lib`/`pdfjs`/wasm stays in that tool's chunk; landing excludes them.

---

## 2. Per-tool TODOs (make each fully functional, client-side)

Each tool: `spec.ts` + `process.ts` (+ worker) + UI + chain rules + unit/processing tests + the
acceptance check. Reference impls live in `reference/other_tools/`.

### PDF
- [ ] **pdf-merge** — `pdf-lib` `copyPages`. Bespoke UI (drag-reorder file list, `svelte-dnd-action`).
      Produces `pdf`. *(ref: `pdf_merger.html`)*
- [ ] **pdf-compress** — `@jspawn/ghostscript-wasm` in a **Web Worker** (vendored npm, single-thread,
      no SAB). Quality presets → gs `-dPDFSETTINGS`. Progress via page parsing. Produces `pdf`.
      *(ref: `pdf_compressor.html`)*
- [ ] **pdf-split** — `pdf-lib`: ranges / each-page / max-size → multiple PDFs zipped (**fflate**).
      Parse range syntax (`1-3, 8, 12-14`). Produces `archive` (terminal).
- [ ] **pdf-toimg** — `pdfjs-dist`: render each page to canvas → PNG/JPG/WebP at chosen DPI → zip.
      Lazy pdfjs worker. Produces `archive` (or single `img` if 1 page).
- [ ] **pdf-sign** — `pdf-lib`: draw typed-name signature (+ optional date) on first/last/all pages;
      embed as drawn text or vector. Produces `pdf`.

### Image
- [ ] **img-convert** — canvas `drawImage` → `toBlob`; **`@jsquash/avif` + `@jsquash/webp`** for
      reliable AVIF/WebP (canvas AVIF is Chrome-only). Quality control. Produces `img`.
      *(ref: `image_converter.html`)*
- [ ] **img-resize** — canvas scale to exact px; lock-aspect derive; presets + custom dims. `img`.
- [ ] **img-compress** — re-encode at quality via canvas/jSquash; "strip EXIF" is implicit on
      re-encode. Report size delta. Produces `img`.
- [ ] **img-removebg** — **REAL via `@imgly/background-removal`** (decision resolved; see "Research"
      below). Lazy-loaded onnxruntime-web; **self-hosted** model + wasm; runs **single-threaded
      without `SharedArrayBuffer`** so it does NOT force COOP/COEP. Produces `img` (transparent PNG).
      Sub-TODOs:
  - [ ] dep: `@imgly/background-removal` + `onnxruntime-web` (pinned peer version).
  - [ ] **self-host assets** — pull `@imgly/background-removal-data` tgz, serve `/dist` from
        `static/`, set `config.publicPath` to our origin (so no `staticimgly.com` fetch → keeps the
        "nothing leaves the origin" promise; image never leaves regardless).
  - [ ] pick model variant: **small ~40 MB (quantized isnet)** default for download cost, optional
        medium ~80 MB for quality. Lazy-fetch only on tool open; browser-cached after first run.
  - [ ] no COOP/COEP — accept single-threaded (slower) to preserve isolation-free origin (addendum
        §A2). Show a progress UI; warn on very large images.
  - [ ] API: `removeBackground(blob, { publicPath, model, progress }) => Promise<Blob>`; controls map
        to bg replace (transparent/white/black) via a post-composite on canvas; feather optional.
  - [ ] **license: AGPL-3.0 — OK** (public + personal, non-commercial). One compliance step for a
        *public* deploy: AGPL §13 (network use) means offering users the source → satisfied by
        keeping the Bento repo public and linking it in the footer. No commercial license needed.

### Video — external only (per IMPLEMENTATION-PLAN §A1/§A2)
- [ ] **vid-editor** — **external tile → SPLICE** (`spec.external = SPLICE_URL`). Not built here; no
      route, no process. See §3.
- [ ] **vid-compress** — **not in this app.** Lives in SPLICE's origin (needs ffmpeg.wasm + COOP/COEP
      isolation we deliberately avoid here). Omit the folder, or ship as an `external` tile to SPLICE.

### Cross-cutting TODOs
- [ ] Real `File` ingestion in `FileDropZone` (drag/drop + `<input type=file accept>`), replacing the
      prototype's fabricated-file pool.
- [ ] Bench stores real output `Blob`s; chaining passes the actual file across routes (store, not URL).
- [ ] Each functional result auto-files to the Bench + offers chain targets from `produces`/`accepts`.
- [ ] Every tool reports bugs/requests through the **external shared feedback service**
      (`FEEDBACK-SERVICE-PLAN.md`) via `feedback/client.ts`, with `app:'toolbento'`, `target:<tool id>`.
- [ ] New deps: `pdf-lib`, `pdfjs-dist`, `@jspawn/ghostscript-wasm`, `@jsquash/avif`, `@jsquash/webp`,
      `fflate`, `@imgly/background-removal` + `onnxruntime-web`, `svelte-dnd-action`, `comlink`.

### Research — img-removebg (resolved: ship real with `@imgly/background-removal`)
| Question | Finding |
|---|---|
| Model size | **small ~40 MB** (quantized isnet) / **medium ~80 MB** (default). Fetched once, browser-cached. |
| Does it force COOP/COEP? | **No.** `SharedArrayBuffer` only enables onnxruntime **multi-threading for speed**; it runs single-threaded without it. Inference is always local. So we keep the **isolation-free origin** (addendum §A2) and accept slower CPU inference. |
| Privacy / "nothing leaves" | Default fetches model+wasm from `staticimgly.com`. The **image never leaves the browser**, but to avoid even the asset fetch, **self-host** via `@imgly/background-removal-data` → serve `/dist` from `static/` → set `config.publicPath`. |
| License | **AGPL-3.0** (library) — **OK for public + personal, non-commercial.** Public deploy: satisfy AGPL §13 by linking the public Bento repo in the footer. No img.ly license needed. |
| API | `removeBackground(blob, { publicPath, model, output, progress }) => Promise<Blob>` (PNG). |
| Speed | No published per-image number; first run slow (download), then CPU-bound. Run in a Worker + progress UI. |

**Not needed for this use case** (public + personal, non-commercial), recorded only as a speed
contingency: **transformers.js (`@huggingface/transformers`, Apache-2.0) + RMBG-1.4** runs on
**WebGPU** (WASM fallback) — faster than CPU-only onnxruntime without `SharedArrayBuffer`. (RMBG-1.4's
model is itself non-commercial, so it would only matter if Bento ever went commercial — in which case
neither default is free.) `@imgly` as chosen is the simplest path; swap to this only if CPU inference
feels too slow.

---

## 3. SPLICE — external reference (not planned in depth here)

SPLICE is the **separate, stateful** video app on its own origin (its own repo/deploy) — timeline +
project model, WebCodecs/WebGL compositor, Web Audio sync, and the COOP/COEP isolation ToolBento
deliberately avoids. In this app it appears **only** as:
- a launcher `↗ external` tile (`spec.external = SPLICE_URL`) opening SPLICE in a new tab;
- a `← tools` back-bar target on the SPLICE side (copied token layer for identity, addendum §B);
- a consumer of the shared feedback service (`app:'splice'`).

Cross-origin file handoff (passing a `vid` output from ToolBento into SPLICE) is **out of scope for
v1** (no shared storage); revisit as a deliberate cross-origin handoff later.
- [ ] Define `SPLICE_URL` (env/config) and the external tile.
- [ ] (Later) cross-origin handoff protocol, if/when wanted.

---

## 4. Build order
1. Land the modular system (`tools/types.ts`, `tools/index.ts` globs, `_shared/*`, `ToolScaffold`)
   with **one** real tool end-to-end (**pdf-merge** — reference impl exists) to prove the contract.
2. Fan out the remaining PDF + image tools as folders against that contract (the per-tool TODOs).
3. Wire each into Bench chaining + shared feedback.
4. Add the SPLICE external tile.
5. Decide `img-removebg` real-vs-mock; ship.
