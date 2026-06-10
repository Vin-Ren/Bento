// feedback.jsx — bug reports + feature requests as a precise index.
// State color lives here and nowhere else.
const { useState: useStateF, useRef: useRefF, useEffect: useEffectF } = React;

const STATUS_LABEL = { open: 'Open', planned: 'Planned', progress: 'In Progress', shipped: 'Shipped' };
const FILTERS = [
  ['all', 'All'], ['bug', 'Bugs'], ['feature', 'Requests'], ['open', 'Open'], ['shipped', 'Shipped'],
];

/* searchable select for "which project/tool is this about?" */
function TargetSelect({ value, onChange }) {
  const [open, setOpen] = useStateF(false);
  const [q, setQ] = useStateF('');
  const ref = useRefF(null);
  useEffectF(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const opts = window.TARGET_OPTIONS.filter((o) =>
    (o.label + ' ' + (o.sub || '')).toLowerCase().includes(q.trim().toLowerCase()));
  const current = window.TARGET_OPTIONS.find((o) => o.value === value) || window.TARGET_OPTIONS[0];

  return (
    <div className="tsel" ref={ref}>
      <button className="tsel-btn" onClick={() => { setOpen((o) => !o); setQ(''); }}>
        <span className="tsel-cur">{current.label}</span>
        <span className="tsel-sub mono">{current.value === 'general' ? 'app-wide / new tool' : current.sub}</span>
        <span className="tsel-caret mono">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="tsel-pop">
          <input
            className="tsel-search" autoFocus value={q} placeholder="Search tools…"
            onChange={(e) => setQ(e.target.value)} spellCheck="false"
          />
          <div className="tsel-list">
            {opts.length === 0 && <div className="tsel-empty mono">no match</div>}
            {opts.map((o) => (
              <button key={o.value} className={'tsel-opt' + (o.value === value ? ' on' : '')}
                onClick={() => { onChange(o.value); setOpen(false); }}>
                <span className="tsel-opt-l">{o.label}</span>
                <span className="tsel-opt-s mono">{o.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FeedbackPanel() {
  const [items, setItems] = useStateF(window.FEEDBACK_SEED);
  const [stableOrder, setStableOrder] = useStateF(() =>
    [...window.FEEDBACK_SEED].sort((a, b) => b.votes - a.votes).map((i) => i.id)
  );
  const [filter, setFilter] = useStateF('all');
  const [voted, setVoted] = useStateF({});
  const [form, setForm] = useStateF({ type: 'bug', target: 'general', title: '', desc: '' });
  const [justAdded, setJustAdded] = useStateF(null);

  const filterFn = (it) => {
    if (filter === 'all') return true;
    if (filter === 'bug' || filter === 'feature') return it.type === filter;
    if (filter === 'open') return it.status !== 'shipped';
    if (filter === 'shipped') return it.status === 'shipped';
    return true;
  };
  const shown = items
    .filter(filterFn)
    .sort((a, b) => stableOrder.indexOf(a.id) - stableOrder.indexOf(b.id));

  const vote = (id) => {
    setItems((p) => p.map((it) => it.id === id ? { ...it, votes: it.votes + (voted[id] ? -1 : 1) } : it));
    setVoted((v) => ({ ...v, [id]: !v[id] }));
  };

  const submit = () => {
    if (!form.title.trim()) return;
    const it = {
      id: Date.now(), type: form.type, target: form.target, title: form.title.trim(),
      desc: form.desc.trim() || '—', status: form.type === 'bug' ? 'open' : 'planned',
      votes: 1, who: 'you', when: 'just now',
    };
    setItems((p) => [it, ...p]);
    setStableOrder((o) => [it.id, ...o]);
    setVoted((v) => ({ ...v, [it.id]: true }));
    setForm({ type: 'bug', target: form.target, title: '', desc: '' });
    setJustAdded(it.id);
    setTimeout(() => setJustAdded(null), 1600);
  };

  const counts = {
    bug: items.filter((i) => i.type === 'bug').length,
    feature: items.filter((i) => i.type === 'feature').length,
  };

  return (
    <div>
      <p className="fb-summary mono">
        {counts.bug} bug{counts.bug === 1 ? '' : 's'} · {counts.feature} request{counts.feature === 1 ? '' : 's'} · ranked by votes
      </p>

      <div className="fb-filters">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={'fb-filter' + (filter === key ? ' on' : '')} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="fb-list">
        {shown.map((it) => (
          <div className="fb-item" key={it.id} style={justAdded === it.id ? { outline: '2px solid var(--ink)' } : null}>
            <button className={'fb-votes' + (voted[it.id] ? ' voted' : '')} onClick={() => vote(it.id)} title="Vote">
              <span className="v-caret">▲</span>
              <span className="v-num">{it.votes}</span>
            </button>
            <div className="fb-main">
              <div className="fb-titletop">
                <span className={'fb-type ' + it.type}>{it.type === 'bug' ? 'Bug' : 'Request'}</span>
                <span className="fb-target mono">{window.targetLabel(it.target)}</span>
              </div>
              <div className="fb-ttl">{it.title}</div>
              <div className="fb-desc">{it.desc}</div>
              <div className="fb-meta">{it.who} · {it.when}</div>
            </div>
            <div className={'fb-status ' + it.status}>
              <span className="dot" />{STATUS_LABEL[it.status]}
            </div>
          </div>
        ))}
      </div>

      <div className="fb-form">
        <div className="fb-form-head">
          <button className={'fb-seg' + (form.type === 'bug' ? ' on' : '')} onClick={() => setForm((f) => ({ ...f, type: 'bug' }))}>Report a bug</button>
          <button className={'fb-seg' + (form.type === 'feature' ? ' on' : '')} onClick={() => setForm((f) => ({ ...f, type: 'feature' }))}>Request a feature</button>
        </div>
        <div className="fb-form-body">
          <div className="fb-field">
            <div className="fb-label">Which tool is this about?</div>
            <TargetSelect value={form.target} onChange={(v) => setForm((f) => ({ ...f, target: v }))} />
          </div>
          <div className="fb-field">
            <div className="fb-label">{form.type === 'bug' ? 'What broke?' : 'What would you like?'}</div>
            <input
              className="fb-input"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder={form.type === 'bug' ? 'e.g. Compress PDF fails on landscape pages' : 'e.g. Merge directly from a URL'}
              onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
            />
          </div>
          <div className="fb-field">
            <div className="fb-label">Detail (optional)</div>
            <textarea
              className="fb-textarea" rows="3"
              value={form.desc}
              onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))}
              placeholder="Steps to reproduce, or why it matters."
            />
          </div>
          <div className="btn-row" style={{ marginTop: 2 }}>
            <button className="btn btn-primary" disabled={!form.title.trim()} onClick={submit}>Submit</button>
            <span className="btn-note mono">filed under {window.targetLabel(form.target)} — mock</span>
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { FeedbackPanel });
