// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-text',
  cat: 'pdf',
  name: 'Extract Text',
  desc: 'Pull the selectable text out of a PDF into a .txt or .md file. Auto-falls back to OCR for scanned PDFs.',
  accepts: ['pdf'],
  produces: null,
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Extract Text',
  defaults: { format: 'txt', breaks: 'lines', headers: true, force_ocr: false, lang: 'eng' },
  controls: [
    {
      key: 'format',
      type: 'seg',
      label: 'Output',
      options: [
        { v: 'txt', l: 'Plain text' },
        { v: 'md', l: 'Markdown' }
      ]
    },
    {
      key: 'breaks',
      type: 'seg',
      label: 'Layout',
      options: [
        { v: 'lines', l: 'Keep line breaks' },
        { v: 'flow', l: 'Reflow paragraphs' }
      ]
    },
    { key: 'headers', type: 'toggle', label: 'Page headers' },
    { key: 'force_ocr', type: 'toggle', label: 'Force OCR' },
    {
      key: 'lang',
      type: 'select',
      label: 'OCR language',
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
    }
  ],
  note: (v) => {
    const fmt = v.format === 'md' ? '.md' : '.txt';
    const layout = v.breaks === 'flow' ? 'reflowed' : 'line-by-line';
    const hdr = v.headers
      ? v.format === 'md'
        ? ' · ## Page N headings'
        : ' · - Page N - markers'
      : '';
    const ocr = v.force_ocr ? ` · OCR (${String(v.lang)})` : '';
    return `${fmt} · ${layout}${hdr}${ocr}`;
  }
};

export default spec;
