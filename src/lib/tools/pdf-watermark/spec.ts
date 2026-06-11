import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-watermark',
  cat: 'pdf',
  name: 'Watermark PDF',
  desc: 'Stamp text diagonally across every page.',
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Add watermark',
  defaults: { text: 'CONFIDENTIAL', opacity: 20, size: 60 },
  controls: [
    { key: 'text', type: 'text', label: 'Text', placeholder: 'CONFIDENTIAL', stack: true },
    { key: 'opacity', type: 'range', label: 'Opacity', min: 5, max: 60, unit: '%' },
    { key: 'size', type: 'range', label: 'Size', min: 24, max: 120, step: 2, unit: ' pt' }
  ],
  note: (v) => `“${v.text || 'CONFIDENTIAL'}” · ${v.opacity}% on every page`
};

export default spec;
