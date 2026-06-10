// panel.jsx — the 720px work column: shared primitives + built tools.
const { useState, useCallback, useRef: useRefP } = React;

/* ---------- shared helpers (build once, reuse everywhere) ---------- */
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

// download helper — turns text into a real, saved file so the proof feels real
function triggerDownload(filename, text) {
  const blob = new Blob([text], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// fake-file pool — clicking the zone fabricates plausible files (mock ops)
const SAMPLE_FILES = [
  ['invoice-q1.pdf', 248_000], ['contract-signed.pdf', 1_240_000],
  ['scan-receipts.pdf', 3_900_000], ['report-final.pdf', 760_000],
  ['appendix-b.pdf', 184_000], ['statement-may.pdf', 512_000],
];

/* ---------- shared primitive: <FileDropZone> ---------- */
function FileDropZone({ label, sub, onAdd, samples, glyph }) {
  const [drag, setDrag] = useState(false);
  const pool = samples && samples.length ? samples : SAMPLE_FILES;
  const deckRef = useRefP([]);
  const pick = useCallback(() => {
    if (deckRef.current.length === 0) {
      deckRef.current = [...pool].sort(() => Math.random() - 0.5);
    }
    const [name, size] = deckRef.current.pop();
    onAdd({ id: Date.now() + Math.random(), name, size });
  }, [onAdd, pool]);

  return (
    <div
      className={'dropzone' + (drag ? ' drag' : '')}
      onClick={pick}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault(); setDrag(false);
        const fs = Array.from(e.dataTransfer.files);
        if (fs.length) fs.forEach((f) => onAdd({ id: Date.now() + Math.random(), name: f.name, size: f.size }));
        else pick();
      }}
    >
      <div className="dz-glyph mono">{glyph || '[ + ]'}</div>
      <div className="dz-main">{label}</div>
      <div className="dz-sub mono">{sub}</div>
    </div>
  );
}

/* ---------- result strip with inline chain menu ---------- */
function ResultStrip({ name, meta, cat, size, onDownload }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const targets = window.chainTargets ? window.chainTargets(cat) : [];
  return (
    <div className="result">
      <div>
        <div className="res-main">{name} <span style={{ opacity: 0.55 }}>ready</span></div>
        {meta && <div className="mono">{meta}</div>}
      </div>
      <div className="res-btns">
        {targets.length > 0 && (
          <div className="res-chain">
            <button className="btn" onClick={() => setMenuOpen((o) => !o)}>
              {menuOpen ? 'send to ▲' : 'send to →'}
            </button>
            {menuOpen && (
              <div className="res-chain-pop">
                {targets.map((t) => (
                  <button
                    key={t.id}
                    className="res-chain-opt mono"
                    onClick={() => { setMenuOpen(false); window.Bench.chain(t.id, { name, size: size || 0 }); }}
                  >{t.name}</button>
                ))}
              </div>
            )}
          </div>
        )}
        <button className="btn" onClick={onDownload}>↓ Download</button>
      </div>
    </div>
  );
}

/* ---------- PDF MERGE — the fully-built proof ---------- */
function PdfMergeTool({ initialFile }) {
  const [files, setFiles] = useState(initialFile ? [initialFile] : []);
  const [result, setResult] = useState(null);
  const [working, setWorking] = useState(false);

  const add = useCallback((f) => { setResult(null); setFiles((p) => [...p, f]); }, []);
  const remove = (id) => { setResult(null); setFiles((p) => p.filter((f) => f.id !== id)); };
  const move = (i, dir) => {
    setResult(null);
    setFiles((p) => {
      const n = [...p]; const j = i + dir;
      if (j < 0 || j >= n.length) return n;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  };

  const totalSize = files.reduce((s, f) => s + f.size, 0);

  const doMerge = () => {
    setWorking(true);
    setTimeout(() => {
      setWorking(false);
      const r = { name: 'merged.pdf', size: totalSize, pages: files.length * 4 };
      setResult(r);
      window.Bench.add({
        name: r.name, cat: 'pdf', fromTool: 'Merge PDF', fromToolId: 'pdf-merge',
        size: r.size, meta: r.pages + ' pages · ' + formatSize(r.size),
      });
    }, 850);
  };

  return (
    <div className="fade-in">
      <FileDropZone
        label="Drop PDFs here, or click to add"
        sub="mock — files are simulated for this prototype"
        onAdd={add}
      />

      {files.length > 0 && (
        <div className="filelist">
          {files.map((f, i) => (
            <div className="filerow" key={f.id}>
              <span className="fr-idx mono">{String(i + 1).padStart(2, '0')}</span>
              <span className="fr-name">{f.name}</span>
              <span className="fr-size mono">{formatSize(f.size)}</span>
              <div className="fr-btns">
                <button className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} title="Move up">↑</button>
                <button className="icon-btn" disabled={i === files.length - 1} onClick={() => move(i, 1)} title="Move down">↓</button>
                <button className="icon-btn" onClick={() => remove(f.id)} title="Remove">×</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="btn-row">
        <button className="btn btn-primary" disabled={files.length < 2 || working} onClick={doMerge}>
          {working ? 'Merging…' : 'Merge ' + files.length + ' file' + (files.length === 1 ? '' : 's')}
        </button>
        <span className="btn-note mono">
          {files.length < 2 ? 'add at least two files' : formatSize(totalSize) + ' · order top → bottom'}
        </span>
      </div>

      {result && (
        <ResultStrip
          name={result.name}
          meta={result.pages + ' pages · ' + formatSize(result.size)}
          cat="pdf"
          size={result.size}
          onDownload={() => triggerDownload(result.name, 'ToolBento mock merge — ' + files.map((f) => f.name).join(', '))}
        />
      )}
    </div>
  );
}

/* ---------- honest stub (kept as a fallback; every tool now ships UI) ---------- */
function StubTool({ tool }) {
  return (
    <div>
      <div className="dropzone" style={{ cursor: 'default' }}>
        <div className="dz-glyph mono">[ ·· ]</div>
        <div className="dz-main">{tool.name} is on the bench</div>
        <div className="dz-sub mono">shares the same drop → operate → download chrome</div>
      </div>
    </div>
  );
}

Object.assign(window, { FileDropZone, ResultStrip, PdfMergeTool, StubTool, formatSize, triggerDownload });
