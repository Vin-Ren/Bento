// TYPES ONLY (§R4) — no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-text',
  cat: 'pdf',
  name: 'Extract Text',
  desc: 'Pull the selectable text out of a PDF into a .txt file.',
  accepts: ['pdf'],
  produces: null,
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Extract Text',
  defaults: { breaks: 'lines', headers: true },
  controls: [
    {
      key: 'breaks',
      type: 'seg',
      label: 'Layout',
      options: [
        { v: 'lines', l: 'Keep line breaks' },
        { v: 'flow', l: 'Reflow paragraphs' }
      ]
    },
    { key: 'headers', type: 'toggle', label: 'Page headers' }
  ],
  note: (v) =>
    `${v.breaks === 'flow' ? 'reflowed' : 'line-by-line'}${v.headers ? ' · — Page N — markers' : ''}`
};

export default spec;
