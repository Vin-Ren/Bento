// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'aud-edit',
  cat: 'aud',
  name: 'Audio Editor',
  desc: 'Trim, adjust gain, fade and convert an audio clip.',
  accepts: ['aud'],
  produces: 'aud',
  accept: 'audio/*',
  chipTag: 'AUD',
  action: 'Export',
  defaults: { format: 'mp3', start: '', end: '', gain: 0, fadeIn: 0, fadeOut: 0 },
  controls: [
    {
      key: 'format',
      type: 'seg',
      label: 'Format',
      options: [
        { v: 'mp3', l: 'MP3' },
        { v: 'wav', l: 'WAV' },
        { v: 'm4a', l: 'M4A' },
        { v: 'ogg', l: 'OGG' }
      ]
    },
    {
      key: 'start',
      type: 'text',
      label: 'Trim start',
      hint: 'mm:ss or seconds',
      placeholder: '0:00'
    },
    { key: 'end', type: 'text', label: 'Trim end', hint: 'blank = clip end', placeholder: 'end' },
    {
      key: 'gain',
      type: 'range',
      label: 'Gain',
      hint: 'louder / quieter',
      min: -20,
      max: 20,
      step: 1,
      unit: 'dB'
    },
    { key: 'fadeIn', type: 'range', label: 'Fade in', min: 0, max: 5, step: 0.5, unit: 's' },
    { key: 'fadeOut', type: 'range', label: 'Fade out', min: 0, max: 5, step: 0.5, unit: 's' }
  ],
  note: (v) =>
    `${String(v.format).toUpperCase()}${Number(v.gain) ? ` · ${Number(v.gain) > 0 ? '+' : ''}${v.gain} dB` : ''}`
};

export default spec;
