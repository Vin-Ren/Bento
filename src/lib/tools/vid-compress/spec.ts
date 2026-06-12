import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'vid-compress',
  cat: 'vid',
  name: 'Compress Video',
  desc: 'Shrink a clip with H.264 — pick quality and resolution.',
  featured: true,
  accepts: ['vid'],
  produces: 'vid',
  accept: 'video/*',
  chipTag: 'VID',
  action: 'Compress',
  defaults: { quality: 'balanced', resolution: 'keep', mute: false },
  controls: [
    {
      key: 'quality',
      type: 'seg',
      label: 'Quality',
      hint: 'smaller files lose more detail',
      options: [
        { v: 'high', l: 'High' },
        { v: 'balanced', l: 'Balanced' },
        { v: 'small', l: 'Small' }
      ]
    },
    {
      key: 'resolution',
      type: 'seg',
      label: 'Resolution',
      hint: 'caps the height; never upscales',
      options: [
        { v: 'keep', l: 'Keep' },
        { v: '1080', l: '1080p' },
        { v: '720', l: '720p' },
        { v: '480', l: '480p' }
      ]
    },
    { key: 'mute', type: 'toggle', label: 'Remove audio' }
  ],
  note: (v) =>
    `h.264 · ${v.quality} · ${v.resolution === 'keep' ? 'source size' : v.resolution + 'p'}${v.mute ? ' · muted' : ''}`
};

export default spec;
