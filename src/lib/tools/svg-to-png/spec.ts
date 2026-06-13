// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'svg-to-png',
  cat: 'img',
  name: 'SVG to Raster',
  desc: 'Rasterize an SVG to PNG, WebP or JPG at any size.',
  // No `accepts`: SVG isn't produced by other tools, so this is a standalone entry
  // (its raster output still chains forward via `produces`).
  produces: 'img',
  accept: '.svg,image/svg+xml',
  chipTag: 'SVG',
  action: 'Rasterize',
  live: true,
  defaults: { width: 1024, fmt: 'png', bg: 'transparent' },
  controls: [
    { key: 'width', type: 'range', label: 'Width', min: 32, max: 4096, step: 16, unit: 'px' },
    {
      key: 'fmt',
      type: 'seg',
      label: 'Format',
      options: [
        { v: 'png', l: 'PNG' },
        { v: 'webp', l: 'WebP' },
        { v: 'jpg', l: 'JPG' }
      ]
    },
    {
      key: 'bg',
      type: 'seg',
      label: 'Background',
      options: [
        { v: 'transparent', l: 'Transparent' },
        { v: 'white', l: 'White' }
      ]
    }
  ],
  note: (v) =>
    `${v.width}px wide · ${String(v.fmt).toUpperCase()}${v.fmt === 'jpg' ? ' (white bg)' : ''}`
};

export default spec;
