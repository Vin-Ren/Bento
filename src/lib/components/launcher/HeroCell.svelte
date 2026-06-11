<script lang="ts">
  import { CATS, PRESENT_CATS, SPECS } from '$lib/tools';
  import { SUGGESTED } from '$lib/catalog';
  import type { Cat } from '$lib/tools/types';

  let {
    query = $bindable(),
    catFilter,
    setCatFilter,
    searchEl = $bindable()
  }: {
    query: string;
    catFilter: Cat | null;
    setCatFilter: (c: Cat | null) => void;
    searchEl?: HTMLInputElement | null;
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
  <div class="search-wrap">
    <span class="search-glyph mono">/</span>
    <input
      bind:this={searchEl}
      class="search-input"
      bind:value={query}
      placeholder="Search tools"
      autocomplete="off"
      spellcheck="false"
      aria-label="Search tools"
    />
    <span class="search-hint mono">
      <kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> open
    </span>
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
