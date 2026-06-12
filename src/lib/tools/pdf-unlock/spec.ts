import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-unlock',
  cat: 'pdf',
  name: 'Unlock PDF',
  desc: 'Remove printing & copying restrictions from a PDF.',
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Unlock PDF',
  note: () => 'strips owner restrictions - open-password PDFs need the password'
};

export default spec;
