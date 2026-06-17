// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'vid-extract-audio',
  cat: 'vid',
  name: 'Extract Audio',
  desc: 'Pull the audio track out of a video as MP3, M4A, OGG, or WAV.',
  accepts: ['vid'],
  produces: 'aud',
  accept: 'video/*',
  chipTag: 'VID',
  action: 'Extract',
  defaults: { format: 'mp3' },
  controls: [
    {
      key: 'format',
      type: 'seg',
      label: 'Format',
      options: [
        { v: 'mp3', l: 'MP3' },
        { v: 'm4a', l: 'M4A' },
        { v: 'ogg', l: 'OGG' },
        { v: 'wav', l: 'WAV' }
      ]
    }
  ],
  note: (v) => String(v.format).toUpperCase()
};

export default spec;
