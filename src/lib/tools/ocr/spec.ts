// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'ocr',
  cat: 'pdf',
  name: 'OCR Scan',
  desc: 'Read text off scanned images or a PDF in 13 languages - runs locally.',
  // Accepts raster images (batch) and scanned PDFs (rendered to pages internally).
  accepts: ['img', 'pdf'],
  produces: null,
  accept: 'image/*,.pdf,application/pdf',
  chipTag: 'SCAN',
  multiple: true,
  action: 'Run OCR',
  defaults: { lang: 'eng', headers: true, merge: false },
  controls: [
    {
      key: 'lang',
      type: 'select',
      label: 'Language',
      hint: 'English is bundled; others download once',
      options: [
        { v: 'eng', l: 'English' },
        { v: 'spa', l: 'Spanish' },
        { v: 'fra', l: 'French' },
        { v: 'deu', l: 'German' },
        { v: 'ita', l: 'Italian' },
        { v: 'por', l: 'Portuguese' },
        { v: 'nld', l: 'Dutch' },
        { v: 'rus', l: 'Russian' },
        { v: 'chi_sim', l: 'Chinese (Simplified)' },
        { v: 'jpn', l: 'Japanese' },
        { v: 'kor', l: 'Korean' },
        { v: 'ara', l: 'Arabic' },
        { v: 'ind', l: 'Indonesian' }
      ]
    },
    { key: 'headers', type: 'toggle', label: 'Page headers (PDF)' },
    { key: 'merge', type: 'toggle', label: 'Merge into one txt (batch)' }
  ],
  note: (v) =>
    v.lang === 'eng'
      ? 'first run downloads ~18 MB of OCR engine + English data'
      : 'first run downloads the OCR engine + selected language data'
};

export default spec;
