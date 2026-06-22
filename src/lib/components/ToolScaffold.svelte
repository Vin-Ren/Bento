<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import type { ToolResult, ToolUIProps } from '$lib/tools/types';
  import FileDropZone from './FileDropZone.svelte';
  import ResultStrip from './ResultStrip.svelte';
  import MediaPreview from './MediaPreview.svelte';
  import TextPreview from './TextPreview.svelte';
  import SizeBar from './SizeBar.svelte';
  import Seg from './controls/Seg.svelte';
  import Range from './controls/Range.svelte';
  import Select from './controls/Select.svelte';
  import Toggle from './controls/Toggle.svelte';
  import DimRow from './controls/DimRow.svelte';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';
  import { formatSize } from '$lib/utils/formatSize';
  import { ProgressEstimator, formatEta } from '$lib/utils/progressEstimator';
  import { stagePrefix } from '$lib/utils/videoProgress';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  // ~100 MB soft warning threshold (§R6 input guard).
  const SIZE_WARN = 100 * 1024 * 1024;
  // ~20 MB threshold for the mobile performance hint (ST core is single-threaded).
  const MOBILE_SIZE_WARN = 20 * 1024 * 1024;
  const isMobile =
    typeof navigator !== 'undefined' &&
    (/Mobi|Android/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);

  let files = $state<File[]>(untrack(() => (initialFile ? [initialFile] : [])));
  let vals = $state<Record<string, unknown>>(untrack(() => ({ ...(spec.defaults ?? {}) })));
  let busy = $state(false);
  let progress = $state(0); // smoothed 0..1 bar value (driven by the estimator)
  let eta = $state<number | null>(null); // smoothed seconds-to-completion
  let result = $state<ToolResult | null>(null);
  let error = $state<string | null>(null);
  let status = $state(''); // aria-live text + current stage shown by the progress UI
  let log = $state<string[]>([]); // per-run stage log (heavy tools only)
  let committed = $state(false); // current result already filed to the bench?
  let hasRun = $state(false); // any run started this session (gates the first-run engine hint)
  let logEl = $state<HTMLDivElement | undefined>(); // log scroll container
  let runSeq = 0; // run token: ignore completions superseded by a newer run
  let lastLoggedStage = ''; // tracks the last stage prefix we wrote to the log

  // Smooths the raw (sometimes gappy) fraction into a moving bar + stable ETA, and
  // creeps when a stage reports no number. Driven by a rAF loop while busy.
  const estimator = new ProgressEstimator();
  let rafId = 0;
  function startProgressLoop() {
    cancelAnimationFrame(rafId);
    const frame = () => {
      const { progress: p, eta: e } = estimator.tick();
      progress = p;
      eta = e;
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }
  function stopProgressLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  onDestroy(stopProgressLoop);

  // Surface the current result so the page-level "Next" rail can carry it into
  // the next tool. Clear it when this tool unmounts (navigation / tool switch).
  $effect(() => {
    if (result) {
      current.set({
        name: result.name,
        cat: result.cat,
        blob: result.blob,
        commit: commitToBench
      });
    } else {
      current.clear();
    }
  });
  onDestroy(() => current.clear());

  // Append a timestamped line to the run log. Heavy engines (ffmpeg/ghostscript/OCR)
  // move through distinct stages — load → process → finalize — so a short log gives a
  // sense of *what* is happening, not just that something is.
  function logLine(msg: string) {
    const t = new Date().toLocaleTimeString([], { hour12: false });
    log.push(`${t}  ${msg}`);
  }

  // Keep the log scrolled to the newest line as it grows.
  $effect(() => {
    void log.length;
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
  });

  // Heavy WASM engines fetch a sizeable core/model on first use; flag those so the
  // initial wait reads as a one-time download, not a hang. (live tools are all light.)
  const HEAVY = new Set(['pdf-compress', 'ocr', 'img-removebg', 'vid-compress', 'aud-edit']);
  const isHeavy = $derived(HEAVY.has(spec.id));

  const file = $derived(files[0] ?? null);
  const showFirstRun = $derived(isHeavy && !!files[0] && !hasRun && !busy && !result && !error);
  const oversized = $derived(files.some((f) => f.size > SIZE_WARN));
  const fileIsImage = $derived(
    !!file && (file.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif)$/i.test(file.name))
  );
  const fileIsPdf = $derived(
    !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name))
  );
  const fileIsVideo = $derived(
    !!file &&
      (file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|avi|ogv)$/i.test(file.name))
  );
  const fileIsAudio = $derived(
    !!file &&
      !fileIsVideo &&
      (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i.test(file.name))
  );
  const mobileHeavy = $derived(isMobile && !!file && file.size > MOBILE_SIZE_WARN && fileIsVideo);
  // Multi-file tools (merge) manage their own list - skip the scaffold preview.
  const filePreviewable = $derived(
    !spec.multiple && (fileIsImage || fileIsPdf || fileIsVideo || fileIsAudio)
  );
  const resultIsImage = $derived(result?.cat === 'img');
  const resultIsPdf = $derived(result?.cat === 'pdf');
  const resultIsText = $derived(
    !!result &&
      result.cat === null &&
      (/\.(txt|md|markdown|csv|json|text)$/i.test(result.name) ||
        result.blob.type.startsWith('text/'))
  );
  const showSizeBar = $derived(!!result && !!file && !spec.multiple && result.cat !== null);

  // Live preview for rotate tools: the input turns as you pick angle/flip.
  const ctrlKeys = $derived(new Set((spec.controls ?? []).map((c) => c.key)));
  const isRotateTool = $derived(ctrlKeys.has('angle'));
  const liveSpin = $derived(isRotateTool ? (((Number(vals.angle) || 0) % 360) + 360) % 360 : 0);
  const liveFlipH = $derived(ctrlKeys.has('flip') && vals.flip === 'h');
  const liveFlipV = $derived(ctrlKeys.has('flip') && vals.flip === 'v');

  function reset() {
    result = null;
    error = null;
  }

  function setVal(key: string, value: unknown) {
    // Live tools keep the last preview on screen while recomputing (no flash);
    // button tools wipe it so the result always reflects the current settings.
    if (spec.live) error = null;
    else reset();
    const next = { ...vals, [key]: value };
    vals = spec.derive ? { ...next, ...spec.derive(key, value, next) } : next;
  }

  function addFiles(incoming: File[]) {
    reset();
    files = spec.multiple ? [...files, ...incoming] : [incoming[0]];
  }

  function replace() {
    files = [];
    reset();
  }

  let dragIdx = $state<number | null>(null);

  function dragStart(e: DragEvent, i: number) {
    dragIdx = i;
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  function dragOver(e: DragEvent, i: number) {
    e.preventDefault();
    if (dragIdx === null || dragIdx === i) return;
    const next = [...files];
    const [item] = next.splice(dragIdx, 1);
    next.splice(i, 0, item);
    files = next;
    dragIdx = i;
  }

  function dragDrop(e: DragEvent) {
    e.preventDefault();
  }

  function dragEnd() {
    dragIdx = null;
  }

  // Keyboard-accessible reordering for the multi-file list (drag is mouse-only).
  function moveFile(from: number, to: number) {
    if (to < 0 || to >= files.length) return;
    const next = [...files];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    files = next;
  }

  function removeFile(i: number) {
    const next = files.filter((_, idx) => idx !== i);
    files = next;
    if (next.length === 0) reset();
  }

  /** File the current result onto the bench, once (guarded against re-download). */
  async function commitToBench() {
    if (committed || !result) return;
    committed = true;
    await bench.add({
      name: result.name,
      meta: result.meta,
      cat: result.cat,
      size: result.blob.size,
      fromTool: spec.name,
      fromToolId: spec.id,
      blob: result.blob
    });
  }

  // keepPrev: hold the previous preview visible during a live recompute.
  async function execute(commit: boolean, keepPrev = false) {
    if (!file) return;
    const seq = ++runSeq;
    busy = true;
    hasRun = true;
    error = null;
    if (!keepPrev) result = null;
    status = 'Working…';
    estimator.start();
    progress = 0;
    eta = null;
    startProgressLoop();
    // Reset the log per run; only heavy (non-live) tools accumulate one — live tools
    // re-run on every keystroke and have nothing worth logging.
    if (!spec.live) {
      log = [];
      lastLoggedStage = '';
    }
    try {
      const r = await process(
        { file, files },
        {
          values: vals,
          onProgress: (f, note) => {
            if (seq !== runSeq) return;
            // Feed the raw fraction to the estimator (the rAF loop renders it); -1 lets
            // it creep so the bar never sits dead.
            estimator.setRaw(f);
            // Update status for every note so the UI shows live frame counts.
            // Only write to the log when the stage NAME changes (not every frame
            // update like "Compressing… frame 5 / 100") so the log stays concise.
            if (note && note !== status) {
              status = note;
              if (!spec.live) {
                const stage = stagePrefix(note);
                if (stage !== lastLoggedStage) {
                  logLine(note);
                  lastLoggedStage = stage;
                }
              }
            }
          }
        }
      );
      if (seq !== runSeq) return; // superseded by a newer run
      estimator.finish();
      progress = 1;
      eta = 0;
      result = r;
      committed = false;
      status = `${r.name} ready`;
      if (!spec.live) logLine(`Done · ${r.meta}`);
      if (commit) await commitToBench();
    } catch (e) {
      if (seq !== runSeq) return;
      error = e instanceof Error ? e.message : 'Something went wrong.';
      result = null;
      status = `Error: ${error}`;
      if (!spec.live) logLine(`Error: ${error}`);
    } finally {
      if (seq === runSeq) {
        busy = false;
        progress = 0;
        eta = null;
        stopProgressLoop();
      }
    }
  }

  // Explicit button (heavy tools): run, then file straight to the bench.
  const run = () => execute(true);

  // Live tools: debounce-run on file/control changes; bench capture deferred to
  // an explicit Download / Send-to (commitToBench via ResultStrip).
  $effect(() => {
    if (!spec.live) return;
    void files; // track input + control changes
    void vals;
    if (!file) return;
    const t = setTimeout(() => void execute(false, true), 200);
    return () => clearTimeout(t);
  });
</script>

<div class="fade-in">
  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  {#if !file}
    <FileDropZone
      label={spec.drop?.label ?? `Drop a file, or click to add`}
      sub={spec.drop?.sub}
      glyph={spec.drop?.glyph}
      accept={spec.accept}
      multiple={spec.multiple}
      samples={spec.samples ?? []}
      onAdd={addFiles}
    />
  {:else}
    <div class="file-chip{spec.multiple && files.length > 1 ? ' file-chip-summary' : ''}">
      <span class="fc-dot mono">{spec.chipTag ?? 'FILE'}</span>
      {#if spec.multiple && files.length > 1}
        <span class="fc-name">{files.length} files</span>
        <span class="fc-size mono">{formatSize(files.reduce((s, f) => s + f.size, 0))}</span>
      {:else}
        <span class="fc-name">{file.name}</span>
        <span class="fc-size mono">{formatSize(file.size)}</span>
      {/if}
      <button type="button" class="fc-replace mono" onclick={replace}>replace</button>
    </div>

    {#if spec.multiple}
      <div class="file-stack{files.length > 1 ? ' has-list' : ''}">
        {#if files.length > 1}
          <div class="file-list" role="list">
            {#each files as f, i (f.name + f.size + i)}
              <div
                class="fl-row{dragIdx === i ? ' fl-dragging' : ''}"
                role="listitem"
                draggable="true"
                ondragstart={(e) => dragStart(e, i)}
                ondragover={(e) => dragOver(e, i)}
                ondrop={dragDrop}
                ondragend={dragEnd}
              >
                <span class="fl-handle mono" aria-hidden="true">⠿</span>
                <span class="fl-name">{f.name}</span>
                <span class="fl-size mono">{formatSize(f.size)}</span>
                <button
                  type="button"
                  class="fl-move mono"
                  onclick={() => moveFile(i, i - 1)}
                  disabled={i === 0}
                  aria-label="Move {f.name} up">↑</button
                >
                <button
                  type="button"
                  class="fl-move mono"
                  onclick={() => moveFile(i, i + 1)}
                  disabled={i === files.length - 1}
                  aria-label="Move {f.name} down">↓</button
                >
                <button
                  type="button"
                  class="fl-remove mono"
                  onclick={() => removeFile(i)}
                  aria-label="Remove {f.name}">×</button
                >
              </div>
            {/each}
          </div>
        {/if}
        <FileDropZone
          label="Drop more files to add"
          accept={spec.accept}
          multiple={true}
          samples={[]}
          onAdd={addFiles}
        />
      </div>
    {/if}

    {#if oversized}
      <p class="tool-warn">
        Large file (&gt;100 MB) - processing may be slow or run out of memory.
      </p>
    {/if}

    {#if mobileHeavy}
      <p class="tool-warn">
        Large video on mobile - processing will be slow. For best performance, use a laptop or
        desktop.
      </p>
    {/if}

    {#if filePreviewable && !result}
      <div class="tool-preview">
        {#if fileIsImage}
          <MediaPreview
            blob={file}
            cat="img"
            name={file.name}
            label={isRotateTool ? 'preview' : 'input'}
            spin={liveSpin}
            flipH={liveFlipH}
            flipV={liveFlipV}
          />
        {:else if fileIsVideo}
          <MediaPreview blob={file} cat="vid" name={file.name} label="input" />
        {:else if fileIsAudio}
          <MediaPreview blob={file} name={file.name} label="input" />
        {:else}
          <MediaPreview blob={file} cat="pdf" name={file.name} label="input" />
        {/if}
      </div>
    {/if}

    {#if spec.controls?.length}
      <div class="ctrl-panel">
        {#each spec.controls as c (c.key)}
          <div class="ctrl-row" class:stack={c.stack}>
            <div class="ctrl-label">
              {c.label}{#if c.hint}<span class="ctrl-hint mono">{c.hint}</span>{/if}
            </div>
            <div class="ctrl-field">
              {#if c.type === 'seg'}
                <Seg
                  value={vals[c.key] as string}
                  options={c.options}
                  onChange={(v) => setVal(c.key, v)}
                />
              {:else if c.type === 'select'}
                <Select
                  value={vals[c.key] as string}
                  options={c.options}
                  label={c.label}
                  onChange={(v) => setVal(c.key, v)}
                />
              {:else if c.type === 'range'}
                <Range
                  value={vals[c.key] as number}
                  min={c.min}
                  max={c.max}
                  step={c.step}
                  unit={c.unit}
                  label={c.label}
                  onChange={(v) => setVal(c.key, v)}
                />
              {:else if c.type === 'toggle'}
                <Toggle value={!!vals[c.key]} label={c.label} onChange={(v) => setVal(c.key, v)} />
              {:else if c.type === 'text'}
                <input
                  class="ctrl-text"
                  value={(vals[c.key] as string) ?? ''}
                  placeholder={c.placeholder}
                  aria-label={c.label}
                  oninput={(e) => setVal(c.key, e.currentTarget.value)}
                />
              {:else if c.type === 'dim'}
                <DimRow
                  w={vals.w as number}
                  h={vals.h as number}
                  onChange={(k, v) => setVal(k, v)}
                />
              {/if}
            </div>
          </div>
        {/each}
      </div>
    {/if}

    {#if showFirstRun}
      <p class="tool-firstrun">
        <span class="tool-firstrun-glyph" aria-hidden="true">⬇</span>
        <span
          >First run downloads this tool’s processing engine. After that it’s cached and runs fully
          offline — even with no connection.</span
        >
      </p>
    {/if}

    <div class="btn-row">
      {#if !spec.live}
        <button class="btn btn-primary" disabled={busy} onclick={run}>
          {busy ? 'Working…' : (spec.action ?? 'Run')}
        </button>
      {/if}
      <span class="btn-note mono"
        >{busy && spec.live
          ? 'updating…'
          : spec.note
            ? spec.note(vals)
            : formatSize(file.size)}</span
      >
    </div>

    {#if busy}
      <div class="tool-status mono" aria-hidden="true">
        <span class="tool-status-note">{status}</span>
        <span class="tool-status-meta">
          {#if eta != null}<span class="tool-status-eta">{formatEta(eta)}</span>{/if}
          <span class="tool-status-pct">{Math.round(progress * 100)}%</span>
        </span>
      </div>
      <div class="tool-progress" aria-hidden="true">
        <div class="tool-progress-fill" style="width:{Math.round(progress * 100)}%"></div>
      </div>
    {/if}

    <!-- Per-run stage log for heavy engines: a short narrative the user can expand to
         see what a long compress/OCR/remove-bg is actually doing. -->
    {#if !spec.live && log.length}
      <details class="tool-log" open>
        <summary class="tool-log-summary mono">Log</summary>
        <div class="tool-log-body mono" bind:this={logEl}>
          {#each log as line}
            <div class="tool-log-line">{line}</div>
          {/each}
        </div>
      </details>
    {/if}

    {#if error}
      <div class="tool-error" role="alert">
        <div class="tool-error-head">Failed</div>
        <div class="tool-error-msg">{error}</div>
        <div class="tool-error-retry">
          <button class="btn" onclick={run}>Try again</button>
        </div>
        <div class="tool-error-hint">
          Still broken? Try the <strong>reset</strong> button at the bottom of the page to clear cached
          state, then reload.
        </div>
      </div>
    {/if}

    {#if result}
      <div class="tool-result-viz">
        {#if (resultIsImage && fileIsImage) || (resultIsPdf && fileIsPdf)}
          <div class="ba-grid">
            <MediaPreview
              blob={file}
              cat={resultIsPdf ? 'pdf' : 'img'}
              name={file.name}
              label="before"
            />
            <span class="ba-arrow mono">→</span>
            <MediaPreview blob={result.blob} cat={result.cat} name={result.name} label="after" />
          </div>
        {:else if resultIsText}
          <TextPreview blob={result.blob} name={result.name} label="result" />
        {:else}
          <MediaPreview blob={result.blob} cat={result.cat} name={result.name} label="result" />
        {/if}
        {#if showSizeBar}
          <SizeBar inputBytes={file.size} outputBytes={result.blob.size} />
        {/if}
      </div>
      <ResultStrip
        name={result.name}
        meta={result.meta}
        blob={result.blob}
        onUse={spec.live ? commitToBench : undefined}
      />
    {/if}
  {/if}
</div>

<style>
  .tool-preview {
    margin-top: 22px;
  }
  .tool-result-viz {
    margin-top: 26px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .ba-grid {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .ba-grid > :global(.mp) {
    flex: 1;
    min-width: 0;
  }
  .ba-arrow {
    font-size: 18px;
    color: var(--muted);
    flex: none;
  }
  /* Stack before/after vertically on narrow screens. */
  @media (max-width: 560px) {
    .ba-grid {
      flex-direction: column;
      align-items: stretch;
    }
    .ba-grid > :global(.mp) {
      width: 100%;
    }
    .ba-arrow {
      transform: rotate(90deg);
      align-self: center;
    }
  }

  /* Keyboard-accessible move controls on each multi-file row. */
  .fl-move {
    appearance: none;
    background: none;
    border: none;
    color: var(--muted);
    font-family: 'IBM Plex Mono', monospace;
    font-size: 13px;
    line-height: 1;
    padding: 2px 5px;
    cursor: pointer;
  }
  .fl-move:hover:not(:disabled) {
    color: var(--ink);
  }
  .fl-move:disabled {
    opacity: 0.3;
    cursor: default;
  }
</style>
