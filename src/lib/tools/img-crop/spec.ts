import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'img-crop',
  cat: 'img',
  name: 'Crop Image',
  desc: 'Drag a box on the image to crop it.',
  accepts: ['img'],
  produces: 'img',
  accept: 'image/*',
  chipTag: 'IMG',
  action: 'Crop'
};

export default spec;
