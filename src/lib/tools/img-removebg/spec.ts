import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-removebg',
  cat: 'img',
  name: 'Remove Background',
  desc: 'Cut the subject from its backdrop.',
  featured: true,
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Remove background',
  defaults: { bg: 'transparent' },
  controls: [
    {
      key: 'bg',
      type: 'seg',
      label: 'New background',
      options: [
        { v: 'transparent', l: 'Transparent' },
        { v: 'white', l: 'White' },
        { v: 'black', l: 'Black' }
      ]
    }
  ],
  note: () => 'runs locally - model downloads once on first run'
};

export default spec;
