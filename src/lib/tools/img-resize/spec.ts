import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-resize',
  cat: 'img',
  name: 'Resize Image',
  desc: 'Scale to exact pixel dimensions.',
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Resize',
  live: true,
  defaults: { preset: '1280', w: 1280, h: 0, lock: true },
  controls: [
    {
      key: 'preset',
      type: 'select',
      label: 'Preset',
      options: [
        { v: '1920', l: '1920 px wide' },
        { v: '1280', l: '1280 px wide' },
        { v: '1080', l: '1080 px wide' },
        { v: '640', l: '640 px wide' },
        { v: 'custom', l: 'Custom' }
      ]
    },
    { key: 'dim', type: 'dim', label: 'Dimensions' },
    { key: 'lock', type: 'toggle', label: 'Lock aspect ratio' }
  ],
  note: (v) => `${v.w} × ${v.h || 'auto'} px`,
  derive: (key, value) => {
    if (key === 'preset' && value !== 'custom') return { w: Number(value) };
    return {};
  }
};

export default spec;
