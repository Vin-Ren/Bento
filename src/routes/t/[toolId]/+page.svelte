<script lang="ts">
  import { untrack } from 'svelte';
  import { SPEC_BY_ID, CATS, loadTool } from '$lib/tools';
  import type { ProcessFn, ToolUI } from '$lib/tools/types';
  import { bench } from '$lib/bench/store.svelte';
  import FeedbackModal from '$lib/components/FeedbackModal.svelte';
  import NextRail from '$lib/components/NextRail.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  const spec = $derived(SPEC_BY_ID[data.toolId]);

  let Comp = $state<ToolUI | null>(null);
  let process = $state<ProcessFn | null>(null);
  let loadError = $state<string | null>(null);
  let initialFile = $state<File | null>(null);
  let feedbackOpen = $state(false);

  // Re-run on every tool change - the /t/[toolId] page component is reused
  // across params, so this can't live in onMount (chaining merge → compress
  // would otherwise keep the previous tool's UI). untrack the bench read so
  // consuming the pending file doesn't re-trigger the effect.
  $effect(() => {
    const id = data.toolId;
    loadError = null;
    Comp = null;
    process = null;
    initialFile = untrack(() => bench.takePending(id));
    loadTool(id)
      .then((mod) => {
        if (data.toolId !== id) return null; // navigated away mid-load
        process = mod.process ?? null;
        return mod.load();
      })
      .then((c) => {
        if (c && data.toolId === id) Comp = c;
      })
      .catch((e) => (loadError = e instanceof Error ? e.message : 'Failed to load tool'));
  });
</script>

<svelte:head>
  <title>{spec ? `${spec.name} - Bento` : 'Bento'}</title>
</svelte:head>

<div class="panel">
  <div class="panel-head">
    <div class="panel-kicker">{spec ? `${CATS[spec.cat].label} tool` : 'Tool'}</div>
    <h1 class="panel-title" data-focus-target tabindex="-1" style="outline:none">
      {spec?.name ?? 'Tool'}
    </h1>
    <p class="panel-sub">{spec?.desc ?? ''}</p>
    {#if spec}
      <button class="tool-feedback mono" onclick={() => (feedbackOpen = true)}>
        ⚑ bug / request for {spec.name}
      </button>
    {/if}
  </div>
  <div class="panel-body">
    {#if loadError}
      <div class="tool-error" role="alert">
        <div class="tool-error-head">Could not load this tool</div>
        <div class="tool-error-msg">{loadError}</div>
      </div>
    {:else if Comp && process}
      {#key data.toolId}
        <Comp {spec} {process} {initialFile} />
      {/key}
    {:else}
      <p class="mono" style="color:var(--muted)">Loading…</p>
    {/if}
  </div>
</div>

{#if spec && !loadError}
  <NextRail {spec} />
{/if}

{#if spec}
  <FeedbackModal bind:open={feedbackOpen} target={spec.id} targetLabel={spec.name} />
{/if}

<style>
  .tool-feedback {
    appearance: none;
    background: transparent;
    border: 1px solid var(--divider);
    color: var(--muted);
    font-size: 11px;
    letter-spacing: 0.04em;
    padding: 5px 10px;
    margin-top: 14px;
    cursor: pointer;
    transition:
      background 110ms,
      color 110ms,
      border-color 110ms;
  }
  .tool-feedback:hover {
    background: var(--ink);
    color: var(--cream);
    border-color: var(--ink);
  }
</style>
