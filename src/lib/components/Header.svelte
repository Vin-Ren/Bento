<script lang="ts">
  import { base } from '$app/paths';
  import { goto } from '$app/navigation';
  import { PORTFOLIO_URL } from '$lib/config';

  let { inWork = false, atFeedback = false }: { inWork?: boolean; atFeedback?: boolean } = $props();
</script>

<div class="tb-home">
  {#if inWork}
    <div style="display:flex;align-items:center;gap:14px">
      <button class="tb-back" onclick={() => goto(`${base}/`)}>← tools</button>
      <span class="tb-wordmark" style="opacity:0.38;font-size:11px"
        >Bento<span class="dot">.</span></span
      >
    </div>
  {:else}
    <span class="tb-wordmark">Bento<span class="dot">.</span></span>
  {/if}
  <div style="display:flex;align-items:center;gap:16px">
    <span class="tb-meta">
      <a class="tb-meta-link" href={PORTFOLIO_URL} target="_blank" rel="noopener">my</a> personal bento
      of tools
    </span>
    {#if !atFeedback}
      <a class="tb-back" href="{base}/feedback">Feedback</a>
    {/if}
  </div>
</div>

<style>
  .tb-meta-link {
    color: inherit;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
    transition: color 120ms;
  }
  .tb-meta-link:hover {
    color: var(--ink);
    text-decoration: underline solid;
  }
</style>
