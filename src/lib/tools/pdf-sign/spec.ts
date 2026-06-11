import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-sign',
  cat: 'pdf',
  name: 'Sign PDF',
  desc: 'Drop a signature and date onto a page.',
  accepts: ['pdf'],
  produces: 'pdf',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Apply signature',
  defaults: { name: '', page: 'last', date: true },
  controls: [
    { key: 'name', type: 'text', label: 'Signature', placeholder: 'Type your name', stack: true },
    {
      key: 'page',
      type: 'seg',
      label: 'Place on',
      options: [
        { v: 'first', l: 'First' },
        { v: 'last', l: 'Last' },
        { v: 'all', l: 'Every page' }
      ]
    },
    { key: 'date', type: 'toggle', label: 'Add today’s date' }
  ]
};

export default spec;
