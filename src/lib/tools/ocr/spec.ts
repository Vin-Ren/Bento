// TYPES ONLY (§R4) — no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'ocr',
  cat: 'pdf',
  name: 'OCR Scan',
  desc: 'Read text off a scanned image or PDF (English) — runs locally.',
  // Accepts both a raster image and a scanned PDF (rendered to pages internally).
  accepts: ['img', 'pdf'],
  produces: null,
  accept: 'image/*,.pdf,application/pdf',
  chipTag: 'SCAN',
  action: 'Run OCR',
  defaults: { headers: true },
  controls: [{ key: 'headers', type: 'toggle', label: 'Page headers (PDF)' }],
  note: () => 'first run downloads ~18 MB of OCR engine + English data'
};

export default spec;
