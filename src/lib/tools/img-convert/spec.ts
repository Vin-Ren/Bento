import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-convert',
  cat: 'img',
  name: 'Convert Image',
  desc: 'PNG, JPG, WebP, AVIF - any to any.',
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Convert',
  live: true,
  defaults: { to: 'webp', quality: 82 },
  controls: [
    {
      key: 'to',
      type: 'seg',
      label: 'Convert to',
      options: [
        { v: 'jpg', l: 'JPG' },
        { v: 'webp', l: 'WebP' },
        { v: 'avif', l: 'AVIF' },
        { v: 'png', l: 'PNG' }
      ]
    },
    { key: 'quality', type: 'range', label: 'Quality', min: 40, max: 100, unit: '%' }
  ],
  note: (v) => (v.to === 'png' ? 'PNG is lossless - quality ignored' : `→ ${v.to} @ ${v.quality}%`)
};

export default spec;
