// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-text',
  cat: 'pdf',
  name: 'Extract Text',
  desc: 'Pull the selectable text out of a PDF into a .txt or .md file.',
  accepts: ['pdf'],
  produces: null,
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Extract Text',
  defaults: { format: 'txt', breaks: 'lines', headers: true },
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
    { key: 'headers', type: 'toggle', label: 'Page headers' }
  ],
  note: (v) => {
    const fmt = v.format === 'md' ? '.md' : '.txt';
    const layout = v.breaks === 'flow' ? 'reflowed' : 'line-by-line';
    const hdr = v.headers
      ? v.format === 'md'
        ? ' · ## Page N headings'
        : ' · - Page N - markers'
      : '';
    return `${fmt} · ${layout}${hdr}`;
  }
};

export default spec;
