<script lang="ts">
  import { base } from '$app/paths';
  import { goto } from '$app/navigation';
  import { PORTFOLIO_URL } from '$lib/config';
  import { search } from '$lib/nav/search.svelte';

  let { inWork = false, atFeedback = false }: { inWork?: boolean; atFeedback?: boolean } = $props();

  // Typing in the global search only makes sense on the grid (that's where
  // results render), so a keystroke from a tool/feedback page routes home. The
  // layout's afterNavigate skips its focus move while an input is active, so the
  // caret stays in this box and the rest of the query lands here.
  function onInput() {
    if (inWork) void goto(`${base}/`);
  }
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
  <div class="tb-home-right">
    <label class="hdr-search-wrap">
      <span class="hdr-search-glyph mono" aria-hidden="true">/</span>
      <input
        class="hdr-search"
        type="search"
        bind:value={search.q}
        oninput={onInput}
        placeholder="Search tools"
        autocomplete="off"
        spellcheck="false"
        aria-label="Search tools"
      />
    </label>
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
