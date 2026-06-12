// TYPES ONLY (§R4) — no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-favicon',
  cat: 'img',
  name: 'Favicon Set',
  desc: 'Turn an image into a full favicon kit — .ico, PNGs, manifest snippet.',
  span: 2,
  accepts: ['img'],
  produces: 'archive',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Build Favicon Kit',
  defaults: { bg: 'transparent', fit: 'contain' },
  controls: [
    {
      key: 'fit',
      type: 'seg',
      label: 'Fit',
      options: [
        { v: 'contain', l: 'Contain' },
        { v: 'cover', l: 'Cover (crop)' }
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
  note: () => '.ico + 16–512px PNGs + site.webmanifest + HTML snippet, zipped'
};

export default spec;
