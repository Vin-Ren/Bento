<script lang="ts">
  import type { SampleFile } from '$lib/tools/types';

  let {
    label,
    sub,
    glyph = '[ + ]',
    accept,
    multiple = false,
    samples = [],
    onAdd
  }: {
    label: string;
    sub?: string;
    glyph?: string;
    accept?: string;
    multiple?: boolean;
    samples?: SampleFile[];
    onAdd: (files: File[]) => void;
  } = $props();

  let drag = $state(false);
  let input = $state<HTMLInputElement | null>(null);
  let loadingSample = $state(false);

  function emit(list: FileList | File[]) {
    const files = Array.from(list);
    if (files.length) onAdd(multiple ? files : [files[0]]);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    drag = false;
    if (e.dataTransfer?.files?.length) emit(e.dataTransfer.files);
  }

  async function loadSample(s: SampleFile) {
    loadingSample = true;
    try {
      const res = await fetch(s.url);
      const blob = await res.blob();
      onAdd([new File([blob], s.name, { type: blob.type })]);
    } catch {
      /* sample fetch failed — silently ignore, user can drop their own */
    } finally {
      loadingSample = false;
    }
  }
</script>

<div
  class="dropzone"
  class:drag
  role="button"
  tabindex="0"
  onclick={() => input?.click()}
  onkeydown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input?.click();
    }
  }}
  ondragover={(e) => {
    e.preventDefault();
    drag = true;
  }}
  ondragleave={() => (drag = false)}
  ondrop={onDrop}
>
  <div class="dz-glyph mono">{glyph}</div>
  <div class="dz-main">{label}</div>
  {#if sub}<div class="dz-sub mono">{sub}</div>{/if}
  <input
    bind:this={input}
    type="file"
    {accept}
    {multiple}
    hidden
    onchange={(e) => {
      if (e.currentTarget.files) emit(e.currentTarget.files);
      e.currentTarget.value = '';
    }}
  />
</div>

{#if samples.length}
  <div class="dz-samples">
    <span class="dz-samples-label mono">or try a sample</span>
    {#each samples as s (s.url)}
      <button
        type="button"
        class="dz-sample mono"
        disabled={loadingSample}
        onclick={() => loadSample(s)}
      >
        {s.name}
      </button>
    {/each}
  </div>
{/if}

<style>
  .dz-samples {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  .dz-samples-label {
    font-size: 10.5px;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .dz-sample {
    appearance: none;
    background: var(--surface);
    border: 1px solid var(--ink);
    color: var(--ink);
    font-size: 11px;
    letter-spacing: 0.03em;
    padding: 5px 10px;
    cursor: pointer;
    transition:
      background 110ms,
      color 110ms;
  }
  .dz-sample:hover:not(:disabled) {
    background: var(--ink);
    color: var(--cream);
  }
  .dz-sample:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
