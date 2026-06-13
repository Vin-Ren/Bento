# Bento — feature backlog

Deferred features, ranked by value-to-risk. Shipped items live in the README tools
table. Each "tool" entry is a self-contained `src/lib/tools/<id>/` folder (see README
§ Modular tool system); platform items touch shared infra and need design first.

## Done

- Image to PDF, Rotate PDF, Rotate/Flip Image, Extract Text
- SVG to Raster, Favicon Set
- OCR Scan (tesseract.js, self-hosted English LSTM; images + PDFs)
- Featured-tool highlighting (Compress/Merge PDF, Remove Background)
- QR Code generator (bespoke text-in UI, live preview, logo overlay, PNG/SVG/copy)
- Compress Video (ffmpeg.wasm-mt worker; COOP/COEP injected by the service worker)
- GIF Maker (images → animated GIF via gifenc; multi-file → file)
- Audio Editor (trim/gain/fade/convert on the shared ffmpeg engine; new `aud` category)
- PWA / offline (service worker precaches the shell, runtime-caches heavy wasm engines)
- Bench persistence (output Blobs in `idb-keyval`/IndexedDB, metadata pruned on reload)

## Next up (good value, moderate risk)

- **Reorder / delete PDF pages** — pdf-lib + `pdfThumb.ts` for a drag-to-reorder
  thumbnail grid. High value, but needs a **bespoke Tool.svelte** (the shared
  ToolScaffold is control-based, not a canvas grid). Value: high · Risk: med-high.
- **Paste-anywhere intake** — Ctrl+V an image/PDF on the launcher routes to the right
  tool by MIME. Touches launcher routing. Value: medium · Risk: medium.

## Bigger bets (high value, high risk — design before building)

- **Batch mode** — run one tool over N files, zip the results. Biggest UX multiplier,
  but changes the `process`/ToolScaffold contract (single-file today). Needs a design
  pass. Value: high · Risk: high.

## Media (new direction — Bento gets light media tools, SPLICE stays the editor)

- Shipped GIF Maker + Audio Editor (the `aud` category). SPLICE stays the full editor;
  Bento's audio tool is a single-clip trim/gain/fade/convert, not a timeline.
- **Extract audio from video** — natural next: `vid` → `aud` via ffmpeg `-vn`. Low risk now
  the `aud` category and ffmpeg engine exist. Value: medium · Risk: low.

## Platform (lower priority)

- **Recently-used tools** row on the launcher (localStorage). Value: low · Risk: low.
- **QR reader** — image → decoded text via `jsQR`. Value: low-medium · Risk: low-medium.

## Reconsidered / dropped

- **PDF to Word (.docx)** — real client-side `.docx` reconstruction is a tar pit and
  every WASM option looks bad. Replaced in spirit by **Extract Text** (shipped) /
  a future "PDF to Markdown".
- **Audio (trim, etc.)** — keep the video/audio boundary at SPLICE; don't grow an
  audio engine inside Bento.
