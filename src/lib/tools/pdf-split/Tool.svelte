<script lang="ts">
  import { untrack } from 'svelte';
  import { PDFDocument } from 'pdf-lib';
  import type { ToolResult, ToolUIProps } from '../types';
  import FileDropZone from '$lib/components/FileDropZone.svelte';
  import ResultStrip from '$lib/components/ResultStrip.svelte';
  import Seg from '$lib/components/controls/Seg.svelte';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';
  import { formatSize } from '$lib/utils/formatSize';
  import { parseRanges } from '../_shared/ranges';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  let file = $state<File | null>(untrack(() => initialFile));
  let pageCount = $state(0);
  let mode = $state('range');
  let range = $state('1-3, 8, 12-14');
  let busy = $state(false);
  let progress = $state(0);
  let result = $state<ToolResult | null>(null);

  // Surface the result so the page-level "Next" rail can carry it forward. It's
  // already filed to the bench on produce, so commit is a no-op.
  $effect(() => {
    if (result)
      current.set({
        name: result.name,
        cat: result.cat,
        blob: result.blob,
        commit: async () => {}
      });
    else current.clear();
    return () => current.clear();
  });
  let error = $state<string | null>(null);
  let status = $state('');

  // group index per 1-based page (which output file it lands in), -1 = excluded.
  const groups = $derived.by(() => {
    const g = new Array(pageCount).fill(-1);
    if (pageCount === 0) return g;
    if (mode === 'each') return g.map((_, i) => i);
    try {
      parseRanges(range, pageCount).forEach(([a, b], gi) => {
        for (let p = a; p <= b; p++) g[p - 1] = gi;
      });
    } catch {
      /* mid-typing - leave unhighlighted */
    }
    return g;
  });
  const fileCount = $derived(
    mode === 'each' ? pageCount : new Set(groups.filter((x) => x >= 0)).size
  );
  const rangeValid = $derived(mode === 'each' || groups.some((x) => x >= 0));

  async function setFile(files: File[]) {
    result = null;
    error = null;
    file = files[0];
    pageCount = 0;
    try {
      const doc = await PDFDocument.load(await files[0].arrayBuffer(), { ignoreEncryption: true });
      pageCount = doc.getPageCount();
    } catch {
      error = 'Could not read this PDF - is it valid and unencrypted?';
    }
  }

  async function run() {
    if (!file) return;
    busy = true;
    error = null;
    result = null;
    progress = -1;
    status = 'Splitting…';
    try {
      const r = await process(
        { file, files: [file] },
        {
          values: { mode, range },
          onProgress: (f, n) => {
            progress = f;
            if (n) status = n;
          }
        }
      );
      result = r;
      status = `${r.name} ready`;
      await bench.add({
        name: r.name,
        meta: r.meta,
        cat: r.cat,
        size: r.blob.size,
        fromTool: spec.name,
        fromToolId: spec.id,
        blob: r.blob
      });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Split failed.';
      status = `Error: ${error}`;
    } finally {
      busy = false;
      progress = 0;
    }
  }
</script>

<div class="fade-in">
  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  {#if !file}
    <FileDropZone
      label="Drop a PDF to split, or click to add"
      accept={spec.accept}
      onAdd={setFile}
    />
  {:else}
    <div class="file-chip">
      <span class="fc-dot mono">PDF</span>
      <span class="fc-name">{file.name}</span>
      <span class="fc-size mono">{formatSize(file.size)}{pageCount ? ` · ${pageCount}p` : ''}</span>
      <button
        type="button"
        class="fc-replace mono"
        onclick={() => {
          file = null;
          result = null;
          error = null;
        }}>replace</button
      >
    </div>

    <div class="ctrl-panel">
      <div class="ctrl-row">
        <div class="ctrl-label">Split by</div>
        <div class="ctrl-field">
          <Seg
            value={mode}
            options={[
              { v: 'range', l: 'Ranges' },
              { v: 'each', l: 'Each page' }
            ]}
            onChange={(v) => {
              mode = v;
              result = null;
            }}
          />
        </div>
      </div>
      {#if mode === 'range'}
        <div class="ctrl-row stack">
          <div class="ctrl-label">Pages <span class="ctrl-hint mono">e.g. 1-3, 8</span></div>
          <div class="ctrl-field">
            <input
              class="ctrl-text"
              bind:value={range}
              placeholder="1-3, 8, 12-14"
              oninput={() => (result = null)}
            />
          </div>
        </div>
      {/if}
    </div>

    {#if pageCount > 0}
      <div class="split-viz">
        <div class="split-viz-head mono">
          {pageCount} pages → <strong>{fileCount}</strong> file{fileCount === 1 ? '' : 's'}
        </div>
        <div class="page-grid-viz">
          {#each groups as g, i (i)}
            <div class="pg-tile" class:on={g >= 0} data-group={g >= 0 ? g % 6 : undefined}>
              <span class="pg-num mono">{i + 1}</span>
              {#if g >= 0}<span class="pg-file mono">f{g + 1}</span>{/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <div class="btn-row">
      <button
        class="btn btn-primary"
        disabled={busy || !rangeValid || pageCount === 0}
        onclick={run}
      >
        {busy ? 'Splitting…' : 'Split PDF'}
      </button>
      <span class="btn-note mono">
        {pageCount === 0
          ? 'reading…'
          : !rangeValid
            ? 'enter a valid range'
            : `${fileCount} file${fileCount === 1 ? '' : 's'} → zipped`}
      </span>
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
        <div class="tool-error-retry"><button class="btn" onclick={run}>Try again</button></div>
      </div>
    {/if}

    {#if result}
      <ResultStrip name={result.name} meta={result.meta} blob={result.blob} />
    {/if}
  {/if}
</div>

<style>
  .split-viz {
    margin-top: 22px;
    border: var(--border);
    background: var(--surface);
    padding: 14px;
  }
  .split-viz-head {
    font-size: 11px;
    color: var(--muted);
    letter-spacing: 0.04em;
    margin-bottom: 12px;
  }
  .split-viz-head strong {
    color: var(--ink);
    font-weight: 600;
  }
  .page-grid-viz {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
    gap: 6px;
  }
  .pg-tile {
    aspect-ratio: 0.77;
    border: 2px solid var(--divider);
    background: var(--surface);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    position: relative;
  }
  .pg-tile.on {
    border-color: var(--ink);
  }
  .pg-num {
    font-size: 11px;
    color: var(--muted);
  }
  .pg-tile.on .pg-num {
    color: var(--ink);
  }
  .pg-file {
    font-size: 8px;
    letter-spacing: 0.06em;
    color: var(--cream);
    background: var(--ink);
    padding: 0 4px;
  }
  /* group accents (cycled) - subtle left bar to distinguish output files */
  .pg-tile[data-group='0'] {
    box-shadow: inset 3px 0 0 var(--state-bug);
  }
  .pg-tile[data-group='1'] {
    box-shadow: inset 3px 0 0 var(--state-feature);
  }
  .pg-tile[data-group='2'] {
    box-shadow: inset 3px 0 0 var(--state-progress);
  }
  .pg-tile[data-group='3'] {
    box-shadow: inset 3px 0 0 var(--state-shipped);
  }
  .pg-tile[data-group='4'] {
    box-shadow: inset 3px 0 0 var(--ink);
  }
  .pg-tile[data-group='5'] {
    box-shadow: inset 3px 0 0 var(--muted);
  }
</style>
