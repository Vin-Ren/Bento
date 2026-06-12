// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-rotate',
  cat: 'pdf',
  name: 'Rotate PDF',
  desc: 'Turn pages 90°, 180° or 270° - all or a range.',
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Rotate PDF',
  defaults: { angle: '90', pages: '' },
  controls: [
    {
      key: 'angle',
      type: 'seg',
      label: 'Turn',
      options: [
        { v: '90', l: '90° ↻' },
        { v: '180', l: '180°' },
        { v: '270', l: '90° ↺' }
      ]
    },
    {
      key: 'pages',
      type: 'text',
      label: 'Pages',
      hint: 'blank = all · e.g. 1-3, 8',
      placeholder: 'all pages',
      stack: true
    }
  ],
  note: (v) => `${v.angle}° · ${String(v.pages).trim() ? `pages ${v.pages}` : 'all pages'}`
};

export default spec;
