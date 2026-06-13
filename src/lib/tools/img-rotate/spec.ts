// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-rotate',
  cat: 'img',
  name: 'Rotate Image',
  desc: 'Turn or mirror an image - kept in its original format.',
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Apply',
  live: true,
  defaults: { angle: '90', flip: 'none' },
  controls: [
    {
      key: 'angle',
      type: 'seg',
      label: 'Rotate',
      options: [
        { v: '0', l: '0°' },
        { v: '90', l: '90° ↻' },
        { v: '180', l: '180°' },
        { v: '270', l: '90° ↺' }
      ]
    },
    {
      key: 'flip',
      type: 'seg',
      label: 'Flip',
      options: [
        { v: 'none', l: 'None' },
        { v: 'h', l: 'Horizontal' },
        { v: 'v', l: 'Vertical' }
      ]
    }
  ],
  note: (v) => {
    const parts: string[] = [];
    if (Number(v.angle)) parts.push(`${v.angle}°`);
    if (v.flip === 'h') parts.push('mirror ↔');
    if (v.flip === 'v') parts.push('mirror ↕');
    return parts.length ? parts.join(' · ') : 'no change';
  }
};

export default spec;
