<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { chainTargets } from '$lib/tools';
  import type { Cat, ToolSpec } from '$lib/tools/types';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';

  let { spec }: { spec: ToolSpec } = $props();

  // The declared output type ('archive' isn't chainable, so it reads as terminal).
  const produced = $derived<Cat | null>(
    spec.produces && spec.produces !== 'archive' ? spec.produces : null
  );

  // With a live result, offer where its actual bytes can go; before then, show
  // the same downstream tools as plain navigation. Never suggest this tool itself.
  const hasResult = $derived(!!current.result);
  const targets = $derived(
    chainTargets(hasResult ? (current.result?.cat ?? null) : produced).filter(
      (t) => t.id !== spec.id
    )
  );

  async function go(toolId: string) {
    const r = current.result;
    if (r) {
      await r.commit(); // file the result to the bench before handing it on
      const file = new File([r.blob], r.name, { type: r.blob.type });
      bench.pending = { toolId, file };
    }
    await goto(`${base}/t/${toolId}`);
  }
</script>

{#if targets.length > 0}
  <nav class="next-rail" aria-label={hasResult ? 'Send result to another tool' : 'Related tools'}>
    <span class="next-rail-label mono">{hasResult ? 'Next →' : 'Related'}</span>
    <div class="next-rail-chips">
      {#each targets as t (t.id)}
        <button type="button" class="next-chip mono" onclick={() => go(t.id)}>{t.name}</button>
      {/each}
    </div>
  </nav>
{/if}
