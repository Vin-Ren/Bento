// TYPES ONLY (§R4) — no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-to-pdf',
  cat: 'pdf',
  name: 'Image to PDF',
  desc: 'Combine images into a single ordered PDF.',
  span: 2,
  accepts: ['img'],
  produces: 'pdf',
  accept: 'image/*',
  chipTag: 'IMG',
  multiple: true,
  action: 'Build PDF',
  defaults: { size: 'fit', margin: 0 },
  controls: [
    {
      key: 'size',
      type: 'seg',
      label: 'Page size',
      options: [
        { v: 'fit', l: 'Fit image' },
        { v: 'a4', l: 'A4' },
        { v: 'letter', l: 'Letter' }
      ]
    },
    { key: 'margin', type: 'range', label: 'Margin', min: 0, max: 96, unit: 'pt' }
  ],
  note: (v) =>
    v.size === 'fit'
      ? 'one page per image, sized to fit'
      : `${String(v.size).toUpperCase()} pages · ${v.margin}pt margin`
};

export default spec;
