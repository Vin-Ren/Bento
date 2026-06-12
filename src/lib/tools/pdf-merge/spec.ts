// TYPES ONLY (§R4) - no processing imports here.
import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-merge',
  cat: 'pdf',
  name: 'Merge PDF',
  desc: 'Combine multiple PDFs into one ordered file.',
  featured: true,
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  multiple: true,
  action: 'Merge'
};

export default spec;
