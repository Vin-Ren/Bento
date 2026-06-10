// launcher.jsx — the bento landing. Allowed to break 720px.
const { useRef, useEffect } = React;

function HeroCell({ query, setQuery, total, suggested, searchRef, catFilter, setCatFilter }) {
  const cats = Object.entries(window.CATS);
  return (
    <div className="hero">
      <div className="hero-row">
        <div className="hero-mark">ToolBento<span className="dot">.</span></div>
        <div className="hero-tag mono">
          {String(total).padStart(2, '0')} TOOLS / GROWING<br />
          incoming {suggested.slice(0, 3).join(', ').toLowerCase()}
        </div>
      </div>
      <div className="search-wrap">
        <span className="search-glyph mono">/</span>
        <input
          ref={searchRef}
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search tools"
          autoComplete="off"
          spellCheck="false"
        />
        <span className="search-hint mono">
          <kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> open
        </span>
      </div>
      <div className="cat-filters">
        <button
          className={'cat-chip mono' + (!catFilter ? ' on' : '')}
          onClick={() => setCatFilter(null)}
        >all</button>
        {cats.map(([key, cat]) => (
          <button
            key={key}
            className={'cat-chip mono' + (catFilter === key ? ' on' : '')}
            onClick={() => setCatFilter(catFilter === key ? null : key)}
          >{cat.label.toLowerCase()}</button>
        ))}
      </div>
    </div>
  );
}

function FlagshipCell({ tool, index, active, onOpen, onHover }) {
  const cat = window.CATS[tool.cat];
  return (
    <button
      className={'cell flagship' + (active ? ' active' : '')}
      onClick={() => onOpen(tool)}
      onMouseEnter={() => onHover(index)}
      data-tool={tool.id}
    >
      <div className="flag-text">
        <div className="cell-top">
          <span className="cell-kicker">{cat.label}</span>
          <span className="cell-index">{String(index + 1).padStart(2, '0')}</span>
        </div>
        <div className="cell-divider" />
        <div className="cell-name flag-name">{tool.name}</div>
        <div className="cell-desc">{tool.desc}</div>
        <div className="cell-foot"><span className="cell-ext mono">open</span></div>
      </div>
      <div className="flag-preview">
        <div className="flag-screen ph">
          <span className="flag-screen-tag mono">1080P / 00:15</span>
        </div>
        <div className="flag-clips">
          <span className="flag-clip" style={{ flex: 3 }} />
          <span className="flag-clip" style={{ flex: 2 }} />
          <span className="flag-clip" style={{ flex: 4 }} />
          <span className="flag-clip" style={{ flex: 2 }} />
        </div>
      </div>
    </button>
  );
}

function ToolCell({ tool, index, active, onOpen, onHover }) {
  const cat = window.CATS[tool.cat];
  return (
    <button
      className={'cell' + (tool.span ? ' span2' : '') + (active ? ' active' : '')}
      onClick={() => onOpen(tool)}
      onMouseEnter={() => onHover(index)}
      data-tool={tool.id}
    >
      <div className="cell-top">
        <span className="cell-kicker">{cat.label}</span>
        <span className="cell-index">{String(index + 1).padStart(2, '0')}</span>
      </div>
      <div className="cell-divider" />
      <div className="cell-name">{tool.name}</div>
      <div className="cell-desc">{tool.desc}</div>
      <div className="cell-foot"><span className="cell-ext mono">open</span></div>
    </button>
  );
}

function Launcher({ query, setQuery, catFilter, setCatFilter, results, activeIdx, setActiveIdx, onOpen, searchRef }) {
  return (
    <div className="bento">
      <HeroCell
        query={query}
        setQuery={setQuery}
        catFilter={catFilter}
        setCatFilter={setCatFilter}
        total={window.TOOLS.length}
        suggested={window.SUGGESTED}
        searchRef={searchRef}
      />
      {results.length === 0 ? (
        <div className="bento-empty">
          <span className="mono">no tool matches “{query}” — try “pdf”, “image”, or “compress”</span>
        </div>
      ) : (
        results.map((tool, i) => (
          tool.flagship
            ? <FlagshipCell key={tool.id} tool={tool} index={i} active={i === activeIdx} onOpen={onOpen} onHover={setActiveIdx} />
            : <ToolCell key={tool.id} tool={tool} index={i} active={i === activeIdx} onOpen={onOpen} onHover={setActiveIdx} />
        ))
      )}
    </div>
  );
}

Object.assign(window, { Launcher });
