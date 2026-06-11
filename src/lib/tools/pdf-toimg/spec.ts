import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-toimg',
  cat: 'pdf',
  name: 'PDF to Image',
  desc: 'Export each page as PNG or JPG.',
  accepts: ['pdf'],
  produces: 'archive',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Export images',
  defaults: { fmt: 'png', dpi: 150 },
  controls: [
    {
      key: 'fmt',
      type: 'seg',
      label: 'Format',
      options: [
        { v: 'png', l: 'PNG' },
        { v: 'jpg', l: 'JPG' },
        { v: 'webp', l: 'WebP' }
      ]
    },
    { key: 'dpi', type: 'range', label: 'Resolution', min: 72, max: 300, step: 6, unit: ' dpi' }
  ],
  note: (v) => `${v.fmt} @ ${v.dpi} dpi → zipped`
};

export default spec;
