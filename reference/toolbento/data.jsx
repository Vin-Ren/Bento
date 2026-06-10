// data.jsx — ToolBento catalog + feedback seed data
// Every tool now opens an inline example UI (720px work column).
// Cross-deploy note: tools can still live on their own origin — the shared
// :root tokens + .tb-home partial keep identity; `external` is kept as an
// optional flag but unused now that each tool ships an in-app example.

const CATS = {
  pdf: { label: 'PDF',   kind: 'inapp' },
  img: { label: 'Image', kind: 'inapp' },
  vid: { label: 'Video', kind: 'inapp' },
};

// `flagship: true` -> full-width hero tool cell at the top of the grid.
// `span: 2`        -> featured cell, breaks wider when density allows.
const TOOLS = [
  { id: 'vid-editor',   cat: 'vid', name: 'Video Editor',      desc: 'Trim, split and arrange clips on a timeline, then export.', flagship: true },
  { id: 'pdf-merge',    cat: 'pdf', name: 'Merge PDF',         desc: 'Combine multiple PDFs into one ordered file.', span: 2 },
  { id: 'pdf-compress', cat: 'pdf', name: 'Compress PDF',      desc: 'Shrink file size while preserving quality.' },
  { id: 'pdf-split',    cat: 'pdf', name: 'Split PDF',         desc: 'Pull out pages or ranges into new files.' },
  { id: 'pdf-toimg',    cat: 'pdf', name: 'PDF to Image',      desc: 'Export each page as PNG or JPG.' },
  { id: 'pdf-sign',     cat: 'pdf', name: 'Sign PDF',          desc: 'Drop a signature and date onto a page.' },
  { id: 'img-convert',  cat: 'img', name: 'Convert Image',     desc: 'PNG, JPG, WebP, AVIF — any to any.' },
  { id: 'img-resize',   cat: 'img', name: 'Resize Image',      desc: 'Scale to exact pixel dimensions.' },
  { id: 'img-compress', cat: 'img', name: 'Compress Image',    desc: 'Optimize for the web, keep it sharp.' },
  { id: 'img-removebg', cat: 'img', name: 'Remove Background', desc: 'Cut the subject from its backdrop.' },
  { id: 'vid-compress', cat: 'vid', name: 'Compress Video',    desc: 'Reduce size for sharing and upload.' },
];

// suggested next tools — shown as a faint "growing index" hint in the hero meta
const SUGGESTED = ['Unlock PDF', 'PDF to Word', 'OCR scan', 'Crop Image', 'Image to PDF', 'Watermark', 'Trim Audio', 'GIF Maker', 'QR Generator'];

// options for the feedback "which tool is this about?" selector
const TARGET_OPTIONS = [
  { value: 'general', label: 'General', sub: 'app-wide, or a brand-new tool' },
  ...TOOLS.map((t) => ({ value: t.id, label: t.name, sub: CATS[t.cat].label + ' tool' })),
];
const targetLabel = (v) => (TARGET_OPTIONS.find((o) => o.value === v) || { label: 'General' }).label;

const FEEDBACK_SEED = [
  { id: 1, type: 'feature', target: 'vid-editor',   title: 'Multi-track audio in the Video Editor',     desc: 'Lay a music bed under the clip audio with independent levels.', status: 'progress', votes: 58, who: 'sana',    when: '1d ago' },
  { id: 2, type: 'bug',     target: 'pdf-merge',    title: 'Merge drops the last page on files over 40MB', desc: 'Large scans lose their final page silently. No error shown.',  status: 'progress', votes: 31, who: 'maria.k', when: '2d ago' },
  { id: 3, type: 'feature', target: 'pdf-split',    title: 'Drag to reorder pages inside Split PDF',       desc: 'Reordering before export would save a round-trip.',            status: 'planned',  votes: 47, who: 'devin',   when: '4d ago' },
  { id: 4, type: 'feature', target: 'img-convert',  title: 'Batch convert a whole folder of images',        desc: 'Queue many files at once instead of one by one.',              status: 'planned',  votes: 62, who: 'leo',     when: '5d ago' },
  { id: 5, type: 'bug',     target: 'pdf-compress', title: 'Compress PDF output is larger than the input',  desc: 'Already-optimized PDFs grow ~8% after compressing.',           status: 'open',     votes: 18, who: 'leo.t',   when: '6d ago' },
  { id: 6, type: 'feature', target: 'general',      title: 'Add an “Image to PDF” tool',                    desc: 'Bundle a set of photos into a single ordered PDF.',            status: 'planned',  votes: 40, who: 'priya',   when: '1w ago' },
  { id: 7, type: 'feature', target: 'general',      title: 'Dark surface option for late-night sessions',   desc: 'A low-light variant of the same utilitarian system.',          status: 'open',     votes: 9,  who: 'omar',    when: '1w ago' },
];

Object.assign(window, { CATS, TOOLS, SUGGESTED, TARGET_OPTIONS, targetLabel, FEEDBACK_SEED });
