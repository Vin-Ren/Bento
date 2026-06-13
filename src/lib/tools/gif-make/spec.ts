// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'gif-make',
  cat: 'img',
  name: 'GIF Maker',
  desc: 'Turn a set of images into one animated GIF.',
  accepts: ['img'],
  produces: null,
  accept: 'image/*',
  chipTag: 'IMG',
  multiple: true,
  action: 'Make GIF',
  defaults: { fps: 8, width: 'keep', loop: true },
  controls: [
    {
      key: 'fps',
      type: 'range',
      label: 'Speed',
      hint: 'frames per second',
      min: 1,
      max: 24,
      step: 1,
      unit: 'fps'
    },
    {
      key: 'width',
      type: 'select',
      label: 'Max width',
      hint: 'caps width; never upscales',
      options: [
        { v: 'keep', l: 'Keep' },
        { v: '640', l: '640px' },
        { v: '480', l: '480px' },
        { v: '320', l: '320px' }
      ]
    },
    { key: 'loop', type: 'toggle', label: 'Loop forever' }
  ],
  note: (v) =>
    `${v.fps} fps · ${v.width === 'keep' ? 'source width' : v.width + 'px'}${v.loop ? ' · loops' : ' · plays once'}`
};

export default spec;
