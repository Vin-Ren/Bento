# Bento

A personal bench of file tools — PDF, image, and light media utilities that run **entirely
in your browser**. Nothing is uploaded. Built as a fully static, code-split SvelteKit app.

Live model: a bento launcher → a 720px work column per tool → **The Bench** (a drawer that
captures every output and chains it into the next compatible tool) → a **Feedback** view
backed by a shared external service. Video editing lives in a separate app (SPLICE), linked
as an external tile.

## Stack

- **SvelteKit 2 + Svelte 5 (runes) + TypeScript (strict)** on `adapter-static` → deploys to
  any static host (Cloudflare Pages, Vercel). No server, no DB.
- Processing libs, lazy-loaded per tool: `pdf-lib`, `pdfjs-dist`, `@jspawn/ghostscript-wasm`
  (Web Worker), `@imgly/background-removal`, `tesseract.js` (OCR), `ffmpeg.wasm` (video +
  audio), `gifenc` (GIF), Canvas API, `fflate` (zip), `idb-keyval`. Ghostscript, tesseract,
  and the ffmpeg cores are **self-hosted** under `static/`
  (vendored on install) — no third-party requests at runtime.
- Self-hosted IBM Plex fonts. No third-party requests at runtime.

## Modular tool system

A tool is one self-contained folder under `src/lib/tools/<id>/`:

```
spec.ts      metadata only (TYPES-ONLY imports) — eager-globbed → builds the catalog
process.ts   pure async process(input, opts) => Promise<ToolResult> — the real op
index.ts     default ToolModule { spec, load, process } — lazy-globbed → its own chunk
Tool.svelte  bespoke UI (optional; simple tools render the shared ToolScaffold)
*.worker.ts  optional (e.g. ghostscript)
```

`src/lib/tools/index.ts` wires two `import.meta.glob`s: an **eager** `*/spec.ts` (the catalog,
chain graph, and feedback targets are derived from it — no chunk loaded) and a **lazy**
`*/index.ts` (one Vite chunk per tool). **Add a tool = drop a folder; remove = delete it.**
No registry edits. Chain rules are data (`accepts`/`produces`), so a new tool auto-joins the
graph. Guardrail: `spec.ts` must import types only (ESLint-enforced) or it would drag a
processing lib into the landing bundle.

## Tools

| Tool                              | Engine                                      | Output             |
| --------------------------------- | ------------------------------------------- | ------------------ |
| Merge PDF                         | pdf-lib                                     | pdf                |
| Split PDF                         | pdf-lib + fflate                            | zip                |
| Compress PDF                      | ghostscript-wasm (worker, text preserved)   | pdf                |
| Rotate PDF                        | pdf-lib                                     | pdf                |
| PDF to Image                      | pdfjs-dist                                  | png/jpg/webp (zip) |
| Image to PDF                      | pdf-lib                                     | pdf                |
| Extract Text                      | pdfjs-dist                                  | txt                |
| OCR Scan                          | tesseract.js (self-hosted, English LSTM)    | txt                |
| Sign PDF                          | pdf-lib                                     | pdf                |
| Convert / Resize / Compress Image | Canvas API                                  | img                |
| Rotate / Flip Image               | Canvas API                                  | img                |
| SVG to Raster                     | Canvas API                                  | png/webp/jpg       |
| Favicon Set                       | Canvas API + fflate (.ico packer)           | zip                |
| QR Code                           | qrcode (bespoke UI, live preview + logo)    | png/svg            |
| Remove Background                 | @imgly/background-removal (local inference) | png                |
| GIF Maker                         | gifenc (images → animated GIF)              | gif                |
| Compress Video                    | ffmpeg.wasm (H.264, COOP/COEP isolated)     | mp4                |
| Audio Editor                      | ffmpeg.wasm (trim/gain/fade/convert)        | mp3/wav/m4a/ogg    |
| Video Editor                      | external → SPLICE                           | —                  |

## Develop

```sh
pnpm install      # vendors ghostscript-wasm → static/gs/ and tesseract.js → static/tesseract/
                  # (scripts/vendor-gs.mjs + vendor-tesseract.mjs; the latter downloads the
                  #  ~11 MB English OCR model on first install)
pnpm dev
pnpm check        # svelte-check (types)
pnpm lint         # prettier + eslint
pnpm test         # vitest (pure-logic units)
pnpm test:e2e     # playwright (launcher, deep-link routing, real client-side processing)
                  # first run: npx playwright install chromium
pnpm build        # prerenders /, /t/<id> (minus external), /feedback
```

Config (all `PUBLIC_*`, see `.env.example`): `PUBLIC_FEEDBACK_URL` (the BentoFeedback `/v1`
service), `PUBLIC_SPLICE_URL`, `PUBLIC_REPO_URL`.

## Reference

Planning docs and the original throwaway React prototype live in `reference/`.
`@imgly/background-removal` is AGPL-3.0 — this repo stays public to satisfy §13.
