// bench.jsx — "The Bench": a side drawer that captures every output you create
// and lets you pipe a result straight into the next compatible tool (chaining).
// External store (lives on window) so any tool file can push without prop drilling.

/* ---- media inference + chaining helpers ---- */
function catFromName(name) {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif'].includes(ext)) return 'img';
  if (['mp4', 'mov', 'mkv', 'webm', 'm4v'].includes(ext)) return 'vid';
  return null; // zips, archives — not a single re-feedable file
}

// pull a trailing size token ("1.2 MB", "184 KB") out of a meta string -> bytes
function parseSize(meta, fallback) {
  const m = /([\d.]+)\s*(B|KB|MB|GB)\b/i.exec(meta || '');
  if (!m) return fallback || 0;
  const n = parseFloat(m[1]);
  const u = m[2].toUpperCase();
  const mult = u === 'GB' ? 1073741824 : u === 'MB' ? 1048576 : u === 'KB' ? 1024 : 1;
  return Math.round(n * mult);
}

// in-app tools that accept this media type as input
function chainTargets(cat) {
  if (!cat) return [];
  return window.TOOLS.filter((t) => t.cat === cat && !t.external);
}

/* ---- the store ---- */
const Bench = (() => {
  const KEY = 'toolbento.bench.v1';
  const subs = new Set();
  let chainHandler = null;
  let drawerOpen = false;
  let items = (() => {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) { return []; }
  })();

  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} };
  const emit = () => subs.forEach((f) => f());

  return {
    get items() { return items; },
    get drawerOpen() { return drawerOpen; },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    add(item) {
      const it = {
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        ts: Date.now(),
        cat: item.cat !== undefined ? item.cat : catFromName(item.name),
        ...item,
      };
      items = [it, ...items].slice(0, 20);
      save();
      emit(); // tab count increments — drawer stays closed until user opens it
    },
    remove(id) { items = items.filter((i) => i.id !== id); save(); emit(); },
    clear() { items = []; save(); emit(); },
    setOpen(v) { drawerOpen = !!v; emit(); },
    toggle() { drawerOpen = !drawerOpen; emit(); },
    setChainHandler(fn) { chainHandler = fn; },
    chain(toolId, item) {
      if (chainHandler) {
        chainHandler(toolId, { id: Date.now() + Math.random(), name: item.name, size: item.size || 0 });
      }
    },
  };
})();

function useBench() {
  const [, force] = React.useState(0);
  React.useEffect(() => Bench.subscribe(() => force((n) => n + 1)), []);
  return Bench;
}

/* ---- the drawer UI ---- */
function BenchDrawer() {
  const bench = useBench();
  const [menuFor, setMenuFor] = React.useState(null);
  const items = bench.items;
  const open = bench.drawerOpen;

  React.useEffect(() => { if (!open) setMenuFor(null); }, [open]);

  return (
    <React.Fragment>
      <button
        className={'bench-tab' + (open ? ' hidden' : '')}
        onClick={() => bench.toggle()}
        title="Open the bench"
      >
        <span className="bench-tab-word mono">BENCH</span>
        <span className="bench-tab-count mono">{items.length}</span>
      </button>

      <aside className={'bench-drawer' + (open ? ' open' : '')} aria-hidden={!open}>
        <div className="bench-head">
          <span className="bench-title">The Bench</span>
          <div className="bench-head-btns">
            {items.length > 0 && (
              <button className="bench-clear mono" onClick={() => bench.clear()}>clear</button>
            )}
            <button className="bench-close" onClick={() => bench.setOpen(false)} title="Close">×</button>
          </div>
        </div>
        <p className="bench-sub mono">Every output lands here — send one straight into the next tool.</p>
        <p className="bench-nb mono">items are kept for this tab only and will clear when you close it.</p>

        {items.length === 0 ? (
          <div className="bench-empty mono">
            Nothing on the bench yet.<br />
            Run any tool and its result shows up here, ready to chain.
          </div>
        ) : (
          <div className="bench-list">
            {items.map((it) => {
              const targets = chainTargets(it.cat);
              const menuOpen = menuFor === it.id;
              return (
                <div className={'bench-item' + (menuOpen ? ' menu-open' : '')} key={it.id}>
                  <div className="bench-item-top">
                    <span className="bench-tag mono">{(it.cat || 'file').toUpperCase()}</span>
                    {it.fromTool && <span className="bench-from mono">from {it.fromTool}</span>}
                    <button className="bench-x" onClick={() => bench.remove(it.id)} title="Remove">×</button>
                  </div>
                  <div className="bench-name">{it.name}</div>
                  <div className="bench-meta mono">{it.meta}</div>
                  <div className="bench-actions">
                    {targets.length > 0 ? (
                      <div className="bench-send">
                        <button
                          className={'bench-act mono' + (menuOpen ? ' on' : '')}
                          onClick={() => setMenuFor(menuOpen ? null : it.id)}
                        >send to →</button>
                        {menuOpen && (
                          <div className="bench-menu">
                            {targets.map((t) => (
                              <button
                                key={t.id}
                                className="bench-menu-opt mono"
                                onClick={() => { setMenuFor(null); bench.chain(t.id, it); }}
                              >{t.name}</button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="bench-act muted mono">single file only</span>
                    )}
                    <button
                      className="bench-act mono"
                      onClick={() => window.triggerDownload(it.name, 'ToolBento bench item — ' + it.name)}
                    >download</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </React.Fragment>
  );
}

Object.assign(window, { Bench, useBench, BenchDrawer, catFromName, parseSize, chainTargets });
