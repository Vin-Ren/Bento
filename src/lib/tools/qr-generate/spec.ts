// TYPES ONLY (§R4) — no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'qr-generate',
  cat: 'img',
  name: 'QR Code',
  desc: 'Encode a link or text into a customizable QR — live preview, PNG or SVG.',
  featured: true,
  // Text-in tool: no `accepts` (nothing feeds it), but its image output chains forward.
  produces: 'img',
  chipTag: 'QR'
};

export default spec;
