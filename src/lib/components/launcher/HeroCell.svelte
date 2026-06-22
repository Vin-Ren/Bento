<script lang="ts">
  import { CATS, PRESENT_CATS, SPECS } from '$lib/tools';
  import { SUGGESTED } from '$lib/catalog';
  import type { Cat } from '$lib/tools/types';

  let {
    catFilter,
    setCatFilter
  }: {
    catFilter: Cat | null;
    setCatFilter: (c: Cat | null) => void;
  } = $props();

  const total = SPECS.length;
</script>

<div class="hero">
  <div class="hero-row">
    <h1 class="hero-mark" data-focus-target tabindex="-1" style="outline:none">
      Bento<span class="dot">.</span>
    </h1>
    <div class="hero-tag mono">
      {String(total).padStart(2, '0')} TOOLS / GROWING<br />
      incoming {SUGGESTED.slice(0, 3).join(', ').toLowerCase()}
    </div>
  </div>
  <div class="hero-trust mono">
    <span class="hero-trust-dot" aria-hidden="true"></span>
    Runs entirely in your browser — files never leave your device, nothing is uploaded.
  </div>
  <div class="cat-filters">
    <button class="cat-chip mono" class:on={!catFilter} onclick={() => setCatFilter(null)}
      >all</button
    >
    {#each PRESENT_CATS as key (key)}
      <button
        class="cat-chip mono"
        class:on={catFilter === key}
        onclick={() => setCatFilter(catFilter === key ? null : key)}
        >{CATS[key].label.toLowerCase()}</button
      >
    {/each}
  </div>
</div>

<style>
  /* Privacy is Bento's headline promise — surface it up top, not only in the
     footer. Reuses the "shipped/safe" green from the state tokens. */
  .hero-trust {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-top: 2px;
    font-size: 11.5px;
    letter-spacing: 0.04em;
    line-height: 1.4;
    color: var(--muted);
  }
  .hero-trust-dot {
    width: 8px;
    height: 8px;
    flex: none;
    background: var(--state-shipped);
  }
</style>
