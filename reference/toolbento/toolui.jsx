// toolui.jsx — example UI for every tool.
// Standard tools render through <ToolScaffold> from a small spec (drop zone →
// controls → optional preview → run → result). Video Editor is bespoke.
const { useState: uS, useCallback: uCB } = React;

/* sample file pools per media type (mock files) */
const IMG_SAMPLES = [['portrait.png', 4_200_000], ['screenshot.png', 1_800_000], ['hero-banner.jpg', 2_600_000], ['brand-logo.png', 184_000]];
const VID_SAMPLES = [['clip-a.mp4', 84_000_000], ['interview.mov', 242_000_000], ['promo-raw.mp4', 121_000_000]];
const PDF_SAMPLES = [['report-final.pdf', 760_000], ['contract.pdf', 1_240_000], ['scan-deck.pdf', 3_900_000]];

/* ---------------- control primitives ---------------- */
function CtrlPanel({ children }) { return <div className="ctrl-panel">{children}</div>; }
function CtrlRow({ label, hint, children, stack }) {
  return (
    <div className={'ctrl-row' + (stack ? ' stack' : '')}>
      <div className="ctrl-label">{label}{hint && <span className="ctrl-hint mono">{hint}</span>}</div>
      <div className="ctrl-field">{children}</div>
    </div>
  );
}
function Seg({ value, options, onChange }) {
  return (
    <div className="seg">
      {options.map((o) => {
        const val = typeof o === 'string' ? o : o.v;
        const lab = typeof o === 'string' ? o : o.l;
        return <button key={val} className={'seg-btn' + (value === val ? ' on' : '')} onClick={() => onChange(val)}>{lab}</button>;
      })}
    </div>
  );
}
function Range({ value, min, max, step, unit, onChange }) {
  return (
    <div className="range-wrap">
      <input className="range" type="range" min={min} max={max} step={step || 1} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="range-val mono">{value}{unit || ''}</span>
    </div>
  );
}
function Sel({ value, options, onChange }) {
  return (
    <select className="ctrl-select mono" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => {
        const val = typeof o === 'string' ? o : o.v;
        const lab = typeof o === 'string' ? o : o.l;
        return <option key={val} value={val}>{lab}</option>;
      })}
    </select>
  );
}
function Tog({ value, onChange }) {
  return <button className={'tgl' + (value ? ' on' : '')} onClick={() => onChange(!value)}><span className="tgl-knob" /></button>;
}

/* ---------------- striped placeholder ---------------- */
function PH({ label, ratio, style }) {
  return <div className="ph" style={{ aspectRatio: ratio || 'auto', ...style }}>{label && <span className="ph-label mono">{label}</span>}</div>;
}

/* ---------------- generic scaffold ---------------- */
function ToolScaffold({ spec, tool, initialFile }) {
  const [file, setFile] = uS(initialFile || null);
  const [vals, setVals] = uS(spec.defaults || {});
  const [out, setOut] = uS(null);
  const [busy, setBusy] = uS(false);
  const set = (k, v) => {
    setOut(null);
    setVals((p) => {
      const next = { ...p, [k]: v };
      return spec.derive ? { ...next, ...spec.derive(k, v, next) } : next;
    });
  };

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      const r = spec.result(vals, file);
      setOut(r);
      window.Bench.add({
        name: r.name,
        meta: r.meta,
        cat: window.catFromName(r.name),
        fromTool: tool ? tool.name : spec.action,
        fromToolId: tool ? tool.id : null,
        size: window.parseSize(r.meta, file ? file.size : 0),
      });
    }, 720);
  };

  if (!file) {
    return (
      <window.FileDropZone
        label={spec.drop.label}
        sub={spec.drop.sub}
        glyph={spec.drop.glyph}
        samples={spec.samples}
        onAdd={(f) => { setFile(f); }}
      />
    );
  }

  return (
    <div>
      <div className="file-chip">
        <span className="fc-dot mono">{spec.chipTag || 'FILE'}</span>
        <span className="fc-name">{file.name}</span>
        <span className="fc-size mono">{window.formatSize(file.size)}</span>
        <button className="fc-replace mono" onClick={() => { setFile(null); setOut(null); }}>replace</button>
      </div>

      {spec.preview && <div className="tool-preview">{spec.preview(vals, file)}</div>}

      {spec.controls.length > 0 && (
        <CtrlPanel>
          {spec.controls.map((c) => (
            <CtrlRow key={c.key} label={c.label} hint={c.hint} stack={c.stack}>
              {c.type === 'seg' && <Seg value={vals[c.key]} options={c.options} onChange={(v) => set(c.key, v)} />}
              {c.type === 'select' && <Sel value={vals[c.key]} options={c.options} onChange={(v) => set(c.key, v)} />}
              {c.type === 'range' && <Range value={vals[c.key]} min={c.min} max={c.max} step={c.step} unit={c.unit} onChange={(v) => set(c.key, v)} />}
              {c.type === 'toggle' && <Tog value={vals[c.key]} onChange={(v) => set(c.key, v)} />}
              {c.type === 'text' && <input className="ctrl-text" value={vals[c.key] || ''} placeholder={c.placeholder} onChange={(e) => set(c.key, e.target.value)} />}
              {c.type === 'dim' && (
                <div className="dim-row">
                  <input className="ctrl-text dim" type="number" value={vals.w} onChange={(e) => set('w', Number(e.target.value))} />
                  <span className="dim-x mono">×</span>
                  <input className="ctrl-text dim" type="number" value={vals.h} onChange={(e) => set('h', Number(e.target.value))} />
                  <span className="dim-x mono">px</span>
                </div>
              )}
            </CtrlRow>
          ))}
        </CtrlPanel>
      )}

      <div className="btn-row">
        <button className="btn btn-primary" disabled={busy} onClick={run}>{busy ? 'Working…' : spec.action}</button>
        <span className="btn-note mono">{spec.note ? spec.note(vals, file) : 'mock — output is simulated'}</span>
      </div>

      {out && (
        <window.ResultStrip
          name={out.name}
          meta={out.meta}
          cat={window.catFromName(out.name)}
          size={window.parseSize(out.meta, file ? file.size : 0)}
          onDownload={() => window.triggerDownload(out.name, 'ToolBento mock output — ' + spec.action + ' on ' + file.name)}
        />
      )}
    </div>
  );
}

/* ---------------- per-tool specs ---------------- */
const pct = (n) => (n > 0 ? '−' : '+') + Math.abs(n) + '%';

const SPECS = {
  'pdf-compress': {
    samples: PDF_SAMPLES, chipTag: 'PDF',
    drop: { label: 'Drop a PDF to compress, or click to add', sub: 'mock — files are simulated' },
    defaults: { level: 'balanced', sharp: true },
    controls: [
      { key: 'level', type: 'seg', label: 'Compression', options: [{ v: 'light', l: 'Light' }, { v: 'balanced', l: 'Balanced' }, { v: 'strong', l: 'Strong' }] },
      { key: 'sharp', type: 'toggle', label: 'Keep images sharp', hint: 'slower' },
    ],
    action: 'Compress PDF',
    result: (v, f) => {
      const drop = v.level === 'strong' ? 0.74 : v.level === 'balanced' ? 0.58 : 0.32;
      return { name: f.name.replace(/\.pdf$/, '') + '-min.pdf', meta: pct(Math.round(drop * 100)) + ' · ' + window.formatSize(Math.round(f.size * (1 - drop))) };
    },
  },
  'pdf-split': {
    samples: PDF_SAMPLES, chipTag: 'PDF',
    drop: { label: 'Drop a PDF to split, or click to add', sub: 'mock — 24-page document assumed' },
    defaults: { mode: 'range', range: '1-3, 8, 12-14' },
    controls: [
      { key: 'mode', type: 'seg', label: 'Split by', options: [{ v: 'range', l: 'Ranges' }, { v: 'each', l: 'Each page' }, { v: 'size', l: 'Max size' }] },
      { key: 'range', type: 'text', label: 'Pages', hint: 'e.g. 1-3, 8', placeholder: '1-3, 8, 12-14', stack: true },
    ],
    action: 'Split PDF',
    note: (v) => v.mode === 'range' ? 'three ranges → three files' : v.mode === 'each' ? '24 pages → 24 files' : 'split at 5 MB chunks',
    result: (v) => ({ name: 'split.zip', meta: (v.mode === 'each' ? 24 : 3) + ' files · zipped' }),
  },
  'pdf-toimg': {
    samples: PDF_SAMPLES, chipTag: 'PDF',
    drop: { label: 'Drop a PDF to rasterize, or click to add', sub: 'mock — 8 pages assumed' },
    defaults: { fmt: 'png', dpi: 150 },
    controls: [
      { key: 'fmt', type: 'seg', label: 'Format', options: [{ v: 'png', l: 'PNG' }, { v: 'jpg', l: 'JPG' }, { v: 'webp', l: 'WebP' }] },
      { key: 'dpi', type: 'range', label: 'Resolution', min: 72, max: 300, step: 6, unit: ' dpi' },
    ],
    preview: () => (
      <div className="page-grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div className="ph page-thumb" key={i}><span className="ph-label mono">p{i + 1}</span></div>
        ))}
      </div>
    ),
    action: 'Export images',
    result: (v) => ({ name: 'pages-' + v.fmt + '.zip', meta: '8 × ' + v.fmt.toUpperCase() + ' @ ' + v.dpi + ' dpi' }),
  },
  'pdf-sign': {
    samples: PDF_SAMPLES, chipTag: 'PDF',
    drop: { label: 'Drop the PDF to sign, or click to add', sub: 'mock — signature is simulated' },
    defaults: { name: 'Alex Rivera', page: 'last', date: true },
    controls: [
      { key: 'name', type: 'text', label: 'Signature', placeholder: 'Type your name', stack: true },
      { key: 'page', type: 'seg', label: 'Place on', options: [{ v: 'first', l: 'First' }, { v: 'last', l: 'Last' }, { v: 'all', l: 'Every page' }] },
      { key: 'date', type: 'toggle', label: 'Add today’s date' },
    ],
    preview: (v) => (
      <div className="ph sign-pv" style={{ aspectRatio: '1.6' }}>
        <div className="sign-block">
          <div className="sign-name">{v.name || 'Your name'}</div>
          <div className="sign-line" />
          <div className="sign-meta mono">SIGNED{v.date ? ' · 09 JUN 2026' : ''} · {v.page} page</div>
        </div>
      </div>
    ),
    action: 'Apply signature',
    result: (v, f) => ({ name: f.name.replace(/\.pdf$/, '') + '-signed.pdf', meta: 'signed by ' + (v.name || 'you') }),
  },
  'img-convert': {
    samples: IMG_SAMPLES, chipTag: 'IMG',
    drop: { label: 'Drop an image to convert, or click to add', sub: 'mock — files are simulated' },
    defaults: { to: 'webp', quality: 82 },
    controls: [
      { key: 'to', type: 'seg', label: 'Convert to', options: [{ v: 'jpg', l: 'JPG' }, { v: 'webp', l: 'WebP' }, { v: 'avif', l: 'AVIF' }, { v: 'png', l: 'PNG' }] },
      { key: 'quality', type: 'range', label: 'Quality', min: 40, max: 100, unit: '%' },
    ],
    action: 'Convert',
    result: (v, f) => {
      const base = f.name.replace(/\.[^.]+$/, '');
      const drop = v.to === 'avif' ? 0.62 : v.to === 'webp' ? 0.44 : v.to === 'jpg' ? 0.3 : -0.1;
      return { name: base + '.' + v.to, meta: pct(Math.round(drop * 100)) + ' · ' + window.formatSize(Math.max(1000, Math.round(f.size * (1 - drop)))) };
    },
  },
  'img-resize': {
    samples: IMG_SAMPLES, chipTag: 'IMG',
    drop: { label: 'Drop an image to resize, or click to add', sub: 'mock — 2400×1600 assumed' },
    defaults: { preset: '1280', w: 1280, h: 853, lock: true },
    derive: (k, v) => {
      if (k !== 'preset' || v === 'custom') return {};
      const w = Number(v); return { w, h: Math.round(w * 1600 / 2400) };
    },
    controls: [
      { key: 'preset', type: 'select', label: 'Preset', options: [{ v: '1280', l: '1280 px wide' }, { v: '1080', l: '1080 px wide' }, { v: '640', l: '640 px wide' }, { v: 'custom', l: 'Custom' }] },
      { key: 'dim', type: 'dim', label: 'Dimensions' },
      { key: 'lock', type: 'toggle', label: 'Lock aspect ratio' },
    ],
    action: 'Resize',
    result: (v) => ({ name: 'resized-' + v.w + 'x' + v.h + '.png', meta: v.w + ' × ' + v.h + ' px' }),
  },
  'img-compress': {
    samples: IMG_SAMPLES, chipTag: 'IMG',
    drop: { label: 'Drop an image to compress, or click to add', sub: 'mock — files are simulated' },
    defaults: { quality: 72, strip: true },
    controls: [
      { key: 'quality', type: 'range', label: 'Quality', min: 30, max: 95, unit: '%' },
      { key: 'strip', type: 'toggle', label: 'Strip metadata (EXIF)' },
    ],
    action: 'Compress',
    result: (v, f) => {
      const drop = (95 - v.quality) / 110 + 0.18;
      return { name: f.name.replace(/\.[^.]+$/, '') + '-min' + (f.name.match(/\.[^.]+$/) || ['.jpg'])[0], meta: pct(Math.round(drop * 100)) + ' · ' + window.formatSize(Math.round(f.size * (1 - drop))) };
    },
  },
  'img-removebg': {
    samples: IMG_SAMPLES, chipTag: 'IMG',
    drop: { label: 'Drop a photo to cut out, or click to add', sub: 'mock — subject detection is simulated' },
    defaults: { feather: 2, bg: 'transparent' },
    controls: [
      { key: 'bg', type: 'seg', label: 'New background', options: [{ v: 'transparent', l: 'Transparent' }, { v: 'white', l: 'White' }, { v: 'black', l: 'Black' }] },
      { key: 'feather', type: 'range', label: 'Edge feather', min: 0, max: 8, unit: ' px' },
    ],
    preview: () => (
      <div className="ba-row">
        <div className="ba-cell"><div className="ph" style={{ aspectRatio: '1' }}><span className="ph-label mono">before</span></div></div>
        <span className="ba-arrow mono">→</span>
        <div className="ba-cell"><div className="ph checker"><span className="ph-label mono">after</span></div></div>
      </div>
    ),
    action: 'Remove background',
    result: (v, f) => ({ name: f.name.replace(/\.[^.]+$/, '') + '-cutout.png', meta: 'cutout · ' + v.bg + ' bg' }),
  },
  'vid-compress': {
    samples: VID_SAMPLES, chipTag: 'VID',
    drop: { label: 'Drop a video to compress, or click to add', sub: 'mock — files are simulated' },
    defaults: { res: '720', crf: 'medium' },
    controls: [
      { key: 'res', type: 'select', label: 'Resolution', options: [{ v: '1080', l: '1080p' }, { v: '720', l: '720p' }, { v: '480', l: '480p' }] },
      { key: 'crf', type: 'seg', label: 'Quality', options: [{ v: 'high', l: 'High' }, { v: 'medium', l: 'Medium' }, { v: 'low', l: 'Low' }] },
    ],
    action: 'Compress video',
    result: (v, f) => {
      const drop = (v.res === '480' ? 0.82 : v.res === '720' ? 0.7 : 0.5) + (v.crf === 'low' ? 0.1 : 0);
      return { name: f.name.replace(/\.[^.]+$/, '') + '-' + v.res + 'p.mp4', meta: pct(Math.round(Math.min(0.92, drop) * 100)) + ' · ' + window.formatSize(Math.round(f.size * (1 - Math.min(0.92, drop)))) };
    },
  },
};

Object.assign(window, { ToolScaffold, SPECS, PH, IMG_SAMPLES, VID_SAMPLES, PDF_SAMPLES });
