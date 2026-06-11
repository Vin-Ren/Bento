import type { ToolSpec } from '../types';

export const spec: ToolSpec = {
  id: 'pdf-split',
  cat: 'pdf',
  name: 'Split PDF',
  desc: 'Pull out pages or ranges into new files.',
  accepts: ['pdf'],
  produces: 'archive',
  accept: '.pdf,application/pdf',
  chipTag: 'PDF',
  action: 'Split PDF',
  defaults: { mode: 'range', range: '1-3, 8, 12-14' },
  controls: [
    {
      key: 'mode',
      type: 'seg',
      label: 'Split by',
      options: [
        { v: 'range', l: 'Ranges' },
        { v: 'each', l: 'Each page' }
      ]
    },
    {
      key: 'range',
      type: 'text',
      label: 'Pages',
      hint: 'e.g. 1-3, 8',
      placeholder: '1-3, 8, 12-14',
      stack: true
    }
  ],
  note: (v) => (v.mode === 'each' ? 'one file per page → zipped' : 'each range → one file → zipped')
};

export default spec;
