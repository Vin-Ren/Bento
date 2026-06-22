<script lang="ts">
  import { untrack } from 'svelte';
  import { PDFDocument } from 'pdf-lib';
  import type { ToolResult, ToolUIProps } from '../types';
  import FileDropZone from '$lib/components/FileDropZone.svelte';
  import ResultStrip from '$lib/components/ResultStrip.svelte';
  import MediaPreview from '$lib/components/MediaPreview.svelte';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';
  import { formatSize } from '$lib/utils/formatSize';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  interface Entry {
    file: File;
    pages: number | null;
  }

  let items = $state<Entry[]>(
    untrack(() => (initialFile ? [{ file: initialFile, pages: null }] : []))
  );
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

  const totalSize = $derived(items.reduce((s, e) => s + e.file.size, 0));
  const totalPages = $derived(items.reduce((s, e) => s + (e.pages ?? 0), 0));

  async function countPages(entry: Entry) {
    try {
      const doc = await PDFDocument.load(await entry.file.arrayBuffer(), {
        ignoreEncryption: true
      });
      entry.pages = doc.getPageCount();
    } catch {
      entry.pages = null;
    }
  }

  function add(incoming: File[]) {
    result = null;
    error = null;
    const fresh = incoming.map((file) => ({ file, pages: null }) as Entry);
    items = [...items, ...fresh];
    fresh.forEach(countPages);
  }
  function remove(i: number) {
    result = null;
    items = items.filter((_, idx) => idx !== i);
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    result = null;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    items = next;
  }

  async function run() {
    busy = true;
    error = null;
    result = null;
    progress = -1;
    status = 'Merging…';
    try {
      const files = items.map((e) => e.file);
      const r = await process(
        { file: files[0], files },
        {
          values: {},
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
      error = e instanceof Error ? e.message : 'Merge failed.';
      status = `Error: ${error}`;
    } finally {
      busy = false;
      progress = 0;
    }
  }
</script>

<div class="fade-in">
  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  <FileDropZone
    label="Drop PDFs here, or click to add"
    sub="combined top → bottom"
    accept={spec.accept}
    multiple
    onAdd={add}
  />

  {#if items.length > 0}
    <div class="filelist">
      {#each items as e, i (e.file.name + i)}
        <div class="filerow">
          <span class="fr-idx mono">{String(i + 1).padStart(2, '0')}</span>
          <span class="fr-name">{e.file.name}</span>
          {#if e.pages !== null}<span class="fr-pages mono">{e.pages}p</span>{/if}
          <span class="fr-size mono">{formatSize(e.file.size)}</span>
          <div class="fr-btns">
            <button
              class="icon-btn"
              disabled={i === 0}
              onclick={() => move(i, -1)}
              title="Move up"
              aria-label="Move {e.file.name} up">↑</button
            >
            <button
              class="icon-btn"
              disabled={i === items.length - 1}
              onclick={() => move(i, 1)}
              title="Move down"
              aria-label="Move {e.file.name} down">↓</button
            >
            <button
              class="icon-btn"
              onclick={() => remove(i)}
              title="Remove"
              aria-label="Remove {e.file.name}">×</button
            >
          </div>
        </div>
      {/each}
    </div>
  {/if}

  <div class="btn-row">
    <button class="btn btn-primary" disabled={items.length < 2 || busy} onclick={run}>
      {busy ? 'Merging…' : `Merge ${items.length} file${items.length === 1 ? '' : 's'}`}
    </button>
    <span class="btn-note mono">
      {items.length < 2
        ? 'add at least two files'
        : `${formatSize(totalSize)}${totalPages ? ` · ${totalPages} pages` : ''} · order top → bottom`}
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
    <div class="merge-result-viz">
      <MediaPreview blob={result.blob} cat={result.cat} name={result.name} label="result" />
    </div>
    <ResultStrip name={result.name} meta={result.meta} blob={result.blob} />
  {/if}
</div>

<style>
  .fr-pages {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 10px;
    color: var(--cream);
    background: var(--ink);
    padding: 2px 6px;
  }
  .merge-result-viz {
    margin-top: 26px;
    margin-bottom: 14px;
  }
</style>
