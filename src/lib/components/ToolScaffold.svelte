<script lang="ts">
  import { untrack } from 'svelte';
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
  import { formatSize } from '$lib/utils/formatSize';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  // ~100 MB soft warning threshold (§R6 input guard).
  const SIZE_WARN = 100 * 1024 * 1024;

  let files = $state<File[]>(untrack(() => (initialFile ? [initialFile] : [])));
  let vals = $state<Record<string, unknown>>(untrack(() => ({ ...(spec.defaults ?? {}) })));
  let busy = $state(false);
  let progress = $state(0); // 0..1, -1 = indeterminate
  let result = $state<ToolResult | null>(null);
  let error = $state<string | null>(null);
  let status = $state(''); // aria-live text
  let committed = $state(false); // current result already filed to the bench?
  let runSeq = 0; // run token: ignore completions superseded by a newer run

  const file = $derived(files[0] ?? null);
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
    error = null;
    if (!keepPrev) result = null;
    progress = -1;
    status = 'Working…';
    try {
      const r = await process(
        { file, files },
        {
          values: vals,
          onProgress: (f, note) => {
            if (seq !== runSeq) return;
            progress = f;
            if (note) status = note;
          }
        }
      );
      if (seq !== runSeq) return; // superseded by a newer run
      result = r;
      committed = false;
      status = `${r.name} ready`;
      if (commit) await commitToBench();
    } catch (e) {
      if (seq !== runSeq) return;
      error = e instanceof Error ? e.message : 'Something went wrong.';
      result = null;
      status = `Error: ${error}`;
    } finally {
      if (seq === runSeq) {
        busy = false;
        progress = 0;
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
    <div class="file-chip">
      <span class="fc-dot mono">{spec.chipTag ?? 'FILE'}</span>
      <span class="fc-name">{file.name}</span>
      <span class="fc-size mono">{formatSize(file.size)}</span>
      <button type="button" class="fc-replace mono" onclick={replace}>replace</button>
    </div>

    {#if oversized}
      <p class="tool-warn">
        Large file (&gt;100 MB) - processing may be slow or run out of memory.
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
      <div class="tool-progress" class:indeterminate={progress < 0} aria-hidden="true">
        <div
          class="tool-progress-fill"
          style="width:{progress < 0 ? 35 : Math.round(progress * 100)}%"
        ></div>
      </div>
    {/if}

    {#if error}
      <div class="tool-error" role="alert">
        <div class="tool-error-head">Failed</div>
        <div class="tool-error-msg">{error}</div>
        <div class="tool-error-retry">
          <button class="btn" onclick={run}>Try again</button>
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
        cat={result.cat}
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
</style>
