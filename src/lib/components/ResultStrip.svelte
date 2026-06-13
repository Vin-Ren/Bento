<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import type { Cat } from '$lib/tools/types';
  import { chainTargets } from '$lib/tools';
  import { bench } from '$lib/bench/store.svelte';
  import { download } from '$lib/utils/download';

  let {
    name,
    meta,
    cat,
    blob,
    onUse
  }: {
    name: string;
    meta?: string;
    cat: Cat | null;
    /** The real output bytes (filed to the bench by the caller, or via onUse). */
    blob: Blob;
    /** Live tools defer bench capture to here — called when the user acts on the result. */
    onUse?: () => void;
  } = $props();

  let menuOpen = $state(false);
  const targets = $derived(chainTargets(cat));

  async function chainTo(toolId: string) {
    menuOpen = false;
    onUse?.();
    const file = new File([blob], name, { type: blob.type });
    bench.pending = { toolId, file };
    await goto(`${base}/t/${toolId}`);
  }

  function downloadResult() {
    onUse?.();
    download(blob, name);
  }
</script>

<div class="result">
  <div>
    <div class="res-main">{name} <span style="opacity:0.55">ready</span></div>
    {#if meta}<div class="mono">{meta}</div>{/if}
  </div>
  <div class="res-btns">
    {#if targets.length > 0}
      <div class="res-chain">
        <button class="btn" onclick={() => (menuOpen = !menuOpen)}>
          {menuOpen ? 'send to ▲' : 'send to →'}
        </button>
        {#if menuOpen}
          <div class="res-chain-pop">
            {#each targets as t (t.id)}
              <button class="res-chain-opt mono" onclick={() => chainTo(t.id)}>{t.name}</button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    <button class="btn" onclick={downloadResult}>↓ Download</button>
  </div>
</div>
