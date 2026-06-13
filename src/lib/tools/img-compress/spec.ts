import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-compress',
  cat: 'img',
  name: 'Compress Image',
  desc: 'Optimize for the web, keep it sharp.',
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Compress',
  live: true,
  defaults: { quality: 72, format: 'keep' },
  controls: [
    { key: 'quality', type: 'range', label: 'Quality', min: 30, max: 95, unit: '%' },
    {
      key: 'format',
      type: 'seg',
      label: 'Format',
      hint: 'webp compresses best',
      options: [
        { v: 'keep', l: 'Keep' },
        { v: 'webp', l: 'WebP' },
        { v: 'jpg', l: 'JPG' }
      ]
    }
  ],
  note: (v) => `quality ${v.quality}% · re-encode strips EXIF`
};

export default spec;
