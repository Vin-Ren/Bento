// app.jsx — ToolBento root. Owns view state, keyboard nav, width shift, tweaks.
const { useState: useS, useEffect: useE, useRef: useR, useMemo } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "density": "balanced",
  "showIndex": true,
  "monoLabels": true
}/*EDITMODE-END*/;

function HomeBar({ inWork, atFeedback, onHome, onFeedback }) {
  return (
    <div className="tb-home">
      {inWork ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button className="tb-back" onClick={onHome}>← tools</button>
          <span className="tb-wordmark" style={{ opacity: 0.38, fontSize: 11 }}>ToolBento<span className="dot">.</span></span>
        </div>
      ) : (
        <span className="tb-wordmark">ToolBento<span className="dot">.</span></span>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <span className="tb-meta">my personal bento of tools</span>
        {!atFeedback && (
          <button className="tb-back" onClick={onFeedback}>Feedback</button>
        )}
      </div>
    </div>
  );
}

function WorkPanel({ openTool, atFeedback, initialFile }) {
  let kicker, title, sub, body;
  if (atFeedback) {
    kicker = 'Feedback';
    title = 'Bugs & Requests';
    sub = 'What is broken, and what to build next. Vote to push items up the list.';
    body = <window.FeedbackPanel />;
  } else {
    const cat = window.CATS[openTool.cat];
    kicker = cat.label + ' tool';
    title = openTool.name;
    sub = openTool.desc;
    const k = openTool.id + '-' + (initialFile ? initialFile.id : 'fresh');
    if (openTool.id === 'vid-editor') body = <window.VideoEditor key={k} />;
    else if (openTool.id === 'pdf-merge') body = <window.PdfMergeTool key={k} initialFile={initialFile} />;
    else if (window.SPECS[openTool.id]) body = <window.ToolScaffold key={k} spec={window.SPECS[openTool.id]} tool={openTool} initialFile={initialFile} />;
    else body = <window.StubTool tool={openTool} />;
  }
  return (
    <div className="panel">
      <div className="panel-head">
        <div className="panel-kicker">{kicker}</div>
        <h1 className="panel-title">{title}</h1>
        <p className="panel-sub">{sub}</p>
      </div>
      <div className="panel-body">{body}</div>
    </div>
  );
}

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [query, setQuery] = useS('');
  const [catFilter, setCatFilter] = useS(null);
  const [activeIdx, setActiveIdx] = useS(-1);
  const [openTool, setOpenTool] = useS(null);   // tool obj | null
  const [atFeedback, setAtFeedback] = useS(false);
  const [pendingFile, setPendingFile] = useS(null);  // file pre-loaded via chaining
  const searchRef = useR(null);
  const navedRef = useR(false);
  const hashInitRef = useR(false);

  const inWork = openTool !== null || atFeedback;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = window.TOOLS;
    if (catFilter) list = list.filter((tool) => tool.cat === catFilter);
    if (!q) return list;
    return list.filter((tool) => {
      const cat = window.CATS[tool.cat].label.toLowerCase();
      return (tool.name + ' ' + tool.desc + ' ' + cat).toLowerCase().includes(q);
    });
  }, [query, catFilter]);

  useE(() => { setActiveIdx(0); }, [query]);

  const open = (tool) => {
    if (tool.external) {
      window.open(tool.external, '_blank', 'noopener');
      return;
    }
    setPendingFile(null);
    setAtFeedback(false);
    setOpenTool(tool);
    window.scrollTo({ top: 0 });
  };
  const openWith = (toolId, file) => {
    const tool = window.TOOLS.find((t) => t.id === toolId);
    if (!tool) return;
    setPendingFile(file);
    setAtFeedback(false);
    setOpenTool(tool);
    window.Bench.setOpen(false);
    window.scrollTo({ top: 0 });
  };
  const goHome = () => { setPendingFile(null); setOpenTool(null); setAtFeedback(false); window.scrollTo({ top: 0 }); };
  const goFeedback = () => { setPendingFile(null); setOpenTool(null); setAtFeedback(true); window.scrollTo({ top: 0 }); };

  // let the bench drawer pipe an output into a tool
  useE(() => { window.Bench.setChainHandler(openWith); }, []);

  // global keyboard: launcher nav + type-to-search + escape
  useE(() => {
    const onKey = (e) => {
      if (inWork) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (window.Bench.drawerOpen) { window.Bench.setOpen(false); return; }
          if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
            document.activeElement.blur(); return;
          }
          goHome();
        }
        return;
      }
      const cols = t.density === 'restrained' ? 2 : t.density === 'generous' ? 4 : 3;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault(); navedRef.current = true;
        const step = e.key === 'ArrowDown' ? cols : 1;
        setActiveIdx((i) => i < 0 ? 0 : Math.min(results.length - 1, i + step));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault(); navedRef.current = true;
        const step = e.key === 'ArrowUp' ? cols : 1;
        setActiveIdx((i) => i < 0 ? 0 : Math.max(0, i - step));
      } else if (e.key === 'Enter') {
        if (results[activeIdx]) { e.preventDefault(); open(results[activeIdx]); }
      } else if (e.key === 'Escape') {
        if (window.Bench.drawerOpen) { window.Bench.setOpen(false); return; }
        if (query) { setQuery(''); }
      } else if (e.key === '/' && document.activeElement !== searchRef.current) {
        e.preventDefault(); searchRef.current && searchRef.current.focus();
      } else if (e.key.length === 1 && /\S/.test(e.key) && document.activeElement !== searchRef.current && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // start typing anywhere -> jump into search
        searchRef.current && searchRef.current.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inWork, results, activeIdx, query, t.density]);

  // keep active cell in view during keyboard nav
  useE(() => {
    if (inWork || !navedRef.current) return;
    const el = document.querySelector('.cell.active');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 20 || r.top < 90) {
        window.scrollBy({ top: r.top < 90 ? r.top - 110 : r.bottom - window.innerHeight + 30 });
      }
    }
  }, [activeIdx, inWork]);

  // hash routing — write current view to URL (skips first render; readHash effect below sets the ref)
  useE(() => {
    if (!hashInitRef.current) return;
    if (atFeedback) window.history.replaceState(null, '', '#/feedback');
    else if (openTool) window.history.replaceState(null, '', '#/' + openTool.id);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [openTool, atFeedback]);

  // hash routing — read on mount + listen for browser back/forward
  useE(() => {
    const applyHash = (hash) => {
      if (hash === '#/feedback') { setPendingFile(null); setAtFeedback(true); setOpenTool(null); }
      else if (hash.startsWith('#/')) {
        const id = hash.slice(2);
        const tool = window.TOOLS.find((t) => t.id === id && !t.external);
        if (tool) { setPendingFile(null); setOpenTool(tool); setAtFeedback(false); }
      } else { setPendingFile(null); setOpenTool(null); setAtFeedback(false); }
      window.scrollTo({ top: 0 });
    };
    hashInitRef.current = true;
    if (window.location.hash) applyHash(window.location.hash);
    const onHash = () => applyHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div
      className="tb-shell"
      data-density={t.density}
      style={{ '--show-index': t.showIndex ? '1' : '0' }}
    >
      <div className={'tb-stage ' + (inWork ? 'is-work' : 'is-launch')}>
        <HomeBar inWork={inWork} atFeedback={atFeedback} onHome={goHome} onFeedback={goFeedback} />

        {inWork ? (
          <WorkPanel openTool={openTool} atFeedback={atFeedback} initialFile={pendingFile} />
        ) : (
          <div className={t.monoLabels ? '' : 'no-mono-kicker'} data-hide-index={!t.showIndex}>
            <window.Launcher
              query={query} setQuery={setQuery}
              catFilter={catFilter} setCatFilter={setCatFilter}
              results={results}
              activeIdx={activeIdx} setActiveIdx={setActiveIdx}
              onOpen={open} searchRef={searchRef}
            />
          </div>
        )}

        <footer className="tb-footer">
          <span className="tb-foot-mark">ToolBento<span className="dot">.</span></span>
          <span className="tb-foot-note mono">a personal bench of file tools — every output is simulated</span>
        </footer>
      </div>

      <window.BenchDrawer />

      <TweaksPanel>
        <TweakSection label="Bento density" />
        <TweakRadio
          label="Landing width" value={t.density}
          options={['restrained', 'balanced', 'generous']}
          onChange={(v) => setTweak('density', v)}
        />
        <p className="tw-note">Restrained hugs the 720px work column; generous breaks wide — making the browse → work shift stronger.</p>
        <TweakSection label="Tile anatomy" />
        <TweakToggle label="Catalog index numbers" value={t.showIndex} onChange={(v) => setTweak('showIndex', v)} />
        <TweakToggle label="Mono category labels" value={t.monoLabels} onChange={(v) => setTweak('monoLabels', v)} />
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
