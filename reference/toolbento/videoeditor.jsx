// videoeditor.jsx — the flagship's inline example UI.
// A mock NLE: source preview, transport, and an interactive clip timeline
// (select / split / trim / delete / add). Export produces a result strip.
const { useState: uSV } = React;

let _cid = 100;
const clipName = (i) => 'clip-' + String.fromCharCode(97 + i);

function VideoEditor() {
  const [clips, setClips] = uSV([
    { id: 1, label: 'intro',     len: 3 },
    { id: 2, label: 'interview', len: 6 },
    { id: 3, label: 'broll',     len: 4 },
    { id: 4, label: 'outro',     len: 2 },
  ]);
  const [sel, setSel] = uSV(2);
  const [playing, setPlaying] = uSV(false);
  const [out, setOut] = uSV(null);
  const [busy, setBusy] = uSV(false);

  const total = clips.reduce((s, c) => s + c.len, 0);
  const selClip = clips.find((c) => c.id === sel);

  const trim = (d) => {
    setOut(null);
    setClips((p) => p.map((c) => c.id === sel ? { ...c, len: Math.max(1, c.len + d) } : c));
  };
  const split = () => {
    setOut(null);
    setClips((p) => {
      const i = p.findIndex((c) => c.id === sel);
      if (i < 0 || p[i].len < 2) return p;
      const c = p[i];
      const a = { ...c, len: Math.ceil(c.len / 2) };
      const b = { id: ++_cid, label: c.label + '·2', len: Math.floor(c.len / 2) };
      const n = [...p]; n.splice(i, 1, a, b); return n;
    });
  };
  const del = () => {
    setOut(null);
    setClips((p) => { const n = p.filter((c) => c.id !== sel); if (n.length && !n.find((c) => c.id === sel)) setSel(n[0].id); return n; });
  };
  const add = () => {
    setOut(null);
    setClips((p) => { const c = { id: ++_cid, label: clipName(p.length), len: 3 }; setSel(c.id); return [...p, c]; });
  };
  const exportVid = () => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      const r = { name: 'export-1080p.mp4', meta: clips.length + ' clips · ' + total + 's · ~' + (total * 4.2).toFixed(0) + ' MB' };
      setOut(r);
      window.Bench.add({ name: r.name, meta: r.meta, cat: 'vid', fromTool: 'Video Editor', fromToolId: 'vid-editor', size: window.parseSize(r.meta, 0) });
    }, 820);
  };

  return (
    <div>
      {/* source preview */}
      <div className="ve-stage ph">
        <span className="ve-pv-label mono">▶ preview · {selClip ? selClip.label : '—'}</span>
        <div className="ve-frame-corners"><i /><i /><i /><i /></div>
      </div>

      {/* transport */}
      <div className="ve-transport">
        <button className="ve-play" onClick={() => setPlaying((p) => !p)}>{playing ? '❚❚' : '▶'}</button>
        <div className="ve-scrub"><div className="ve-scrub-fill" style={{ width: (playing ? 42 : 18) + '%' }} /><div className="ve-playhead" style={{ left: (playing ? 42 : 18) + '%' }} /></div>
        <span className="ve-time mono">00:{String(playing ? 8 : 3).padStart(2, '0')} / 00:{String(total).padStart(2, '0')}</span>
      </div>

      {/* toolbar */}
      <div className="ve-toolbar">
        <span className="ve-tb-label mono">timeline</span>
        <div className="ve-tb-btns">
          <button className="ve-tb" onClick={() => trim(-1)} disabled={!selClip} title="Trim in">−1s</button>
          <button className="ve-tb" onClick={() => trim(1)} disabled={!selClip} title="Extend">+1s</button>
          <button className="ve-tb" onClick={split} disabled={!selClip || selClip.len < 2}>Split</button>
          <button className="ve-tb" onClick={del} disabled={!selClip || clips.length < 2}>Delete</button>
          <button className="ve-tb solid" onClick={add}>+ Clip</button>
        </div>
      </div>

      {/* timeline track */}
      <div className="ve-track">
        {clips.map((c) => (
          <button
            key={c.id}
            className={'ve-clip' + (c.id === sel ? ' sel' : '')}
            style={{ flexGrow: c.len }}
            onClick={() => { setSel(c.id); setOut(null); }}
          >
            <span className="ve-clip-grab" />
            <span className="ve-clip-name mono">{c.label}</span>
            <span className="ve-clip-len mono">{c.len}s</span>
            <span className="ve-clip-grab" />
          </button>
        ))}
      </div>
      <div className="ve-ruler mono"><span>0s</span><span>{total}s</span></div>

      {/* export */}
      <div className="btn-row">
        <button className="btn btn-primary" disabled={busy || !clips.length} onClick={exportVid}>{busy ? 'Rendering…' : 'Export 1080p'}</button>
        <span className="btn-note mono">{clips.length} clips · {total}s timeline · mock render</span>
      </div>

      {out && (
        <div className="result">
          <div>
            <div className="res-main">{out.name}</div>
            <div className="mono">{out.meta}</div>
          </div>
          <button className="btn" onClick={() => window.triggerDownload(out.name, 'ToolBento mock video export — ' + clips.map((c) => c.label).join(' / '))}>↓ Download</button>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { VideoEditor });
