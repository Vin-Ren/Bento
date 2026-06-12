import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-compress',
  cat: 'pdf',
  name: 'Compress PDF',
  desc: 'Shrink file size while preserving quality.',
  featured: true,
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Compress PDF',
  defaults: { level: 'balanced', dpi: 150 },
  controls: [
    {
      key: 'level',
      type: 'seg',
      label: 'Compression',
      options: [
        { v: 'light', l: 'Light' },
        { v: 'balanced', l: 'Balanced' },
        { v: 'strong', l: 'Strong' }
      ]
    },
    {
      key: 'dpi',
      type: 'range',
      label: 'Image resolution',
      min: 96,
      max: 220,
      step: 4,
      unit: ' dpi'
    }
  ],
  note: () => 'ghostscript — text stays selectable, nothing uploaded'
};

export default spec;
