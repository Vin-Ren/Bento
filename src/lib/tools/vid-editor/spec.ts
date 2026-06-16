import type { ToolSpec } from '../types';
import { SPLICE_URL, SPLICE_PWA_URL } from '$lib/config';

export const spec: ToolSpec = {
  id: 'vid-editor',
  cat: 'vid',
  name: 'Video Editor',
  desc: 'Trim, split and arrange clips on a timeline, then export.',
  flagship: true,
  external: SPLICE_URL,
  brand: 'Splice',
  pwaUrl: SPLICE_PWA_URL,
  produces: null
};

export default spec;
