# Bento — feature backlog

Deferred features, ranked by value-to-risk. Shipped items live in the README tools
table. Each "tool" entry is a self-contained `src/lib/tools/<id>/` folder (see README
§ Modular tool system); platform items touch shared infra and need design first.

## Done

- Image to PDF, Rotate PDF, Rotate/Flip Image, Extract Text
- SVG to Raster, Favicon Set
- OCR Scan (tesseract.js, self-hosted English LSTM; images + PDFs)
- Featured-tool highlighting (Compress/Merge PDF, Remove Background)

## Next up (good value, moderate risk)

- **GIF maker** — images → animated GIF. Needs `gifenc` (tiny, pure-JS). Fits the
  multi-file → file model. Value: medium · Risk: medium (one small dep).
- **Reorder / delete PDF pages** — pdf-lib + `pdfThumb.ts` for a drag-to-reorder
  thumbnail grid. High value, but needs a **bespoke Tool.svelte** (the shared
  ToolScaffold is control-based, not a canvas grid). Value: high · Risk: med-high.
- **Paste-anywhere intake** — Ctrl+V an image/PDF on the launcher routes to the right
  tool by MIME. Touches launcher routing. Value: medium · Risk: medium.

## Bigger bets (high value, high risk — design before building)

- **Batch mode** — run one tool over N files, zip the results. Biggest UX multiplier,
  but changes the `process`/ToolScaffold contract (single-file today). Needs a design
  pass. Value: high · Risk: high.
- **QR generator** — high demand, but it's **text-in → image-out**, which breaks the
  file-drop model; needs a bespoke non-file UI. Value: high · Risk: med-high.

## Media (new direction — Bento gets light media tools, SPLICE stays the editor)

- **Compress Video** — drop a video, get a smaller file. Single-purpose, fits the
  bench model (distinct from SPLICE's editing). Engine: `@ffmpeg/ffmpeg` (wasm, must be
  self-hosted) or WebCodecs where available. Value: high · Risk: high (large wasm,
  cross-origin-isolation for threads).
- **Audio Editor** — trim/gain/fade/convert audio. Closer to SPLICE territory, so decide
  the boundary: a small in-Bento clip editor vs. routing to SPLICE. Engine: WebAudio +
  an encoder (e.g. `mediabunny`/lamejs). Value: medium-high · Risk: high.

## Platform (lower priority)

- **PWA / offline** — service worker so "nothing is uploaded" holds even offline. Good
  fit for the privacy pitch. Value: medium · Risk: medium.
- **Bench persistence** — outputs survive reload via `idb-keyval` (already a dep).
  Value: medium · Risk: medium.
- **Recently-used tools** row on the launcher (localStorage). Value: low · Risk: low.
- **QR reader** — image → decoded text via `jsQR`. Value: low-medium · Risk: low-medium.

## Reconsidered / dropped

- **PDF to Word (.docx)** — real client-side `.docx` reconstruction is a tar pit and
  every WASM option looks bad. Replaced in spirit by **Extract Text** (shipped) /
  a future "PDF to Markdown".
- **Audio (trim, etc.)** — keep the video/audio boundary at SPLICE; don't grow an
  audio engine inside Bento.
