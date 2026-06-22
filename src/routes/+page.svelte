<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { SPECS, CATS, chainTargets } from '$lib/tools';
  import type { Cat, ToolSpec } from '$lib/tools/types';
  import { bench } from '$lib/bench/store.svelte';
  import { catFromMime } from '$lib/bench/media';
  import { search } from '$lib/nav/search.svelte';
  import HeroCell from '$lib/components/launcher/HeroCell.svelte';
  import FlagshipCell from '$lib/components/launcher/FlagshipCell.svelte';
  import ToolCell from '$lib/components/launcher/ToolCell.svelte';

  const COLS = 3; // density 'balanced' is locked

  let catFilter = $state<Cat | null>(null);
  let activeIdx = $state(0);

  const results = $derived.by(() => {
    const q = search.q.trim().toLowerCase();
    let list: ToolSpec[] = SPECS;
    if (catFilter) list = list.filter((t) => t.cat === catFilter);
    if (!q) return list;
    return list.filter((t) => `${t.name} ${t.desc} ${CATS[t.cat].label}`.toLowerCase().includes(q));
  });

  // Pre-split with original indices for keyboard nav when not searching/filtering.
  const indexed = $derived(results.map((t, i) => ({ t, i }) as const));
  const split = $derived(!search.q && !catFilter);
  const featured = $derived(split ? indexed.filter(({ t }) => t.flagship || t.featured) : indexed);
  const normal = $derived(split ? indexed.filter(({ t }) => !t.flagship && !t.featured) : []);

  $effect(() => {
    void search.q;
    void catFilter;
    activeIdx = 0;
  });

  function open(tool: ToolSpec) {
    if (tool.external) {
      const win = window.open(tool.external, '_blank');
      if (win) win.opener = null;
      return;
    }
    void goto(`${base}/t/${tool.id}`);
  }

  function keepInView() {
    requestAnimationFrame(() => {
      const el = document.querySelector('.cell.active');
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 20 || r.top < 90) {
        window.scrollBy({ top: r.top < 90 ? r.top - 110 : r.bottom - window.innerHeight + 30 });
      }
    });
  }

  async function onPaste(e: ClipboardEvent) {
    const tag = document.activeElement?.tagName;
    if (tag && ['INPUT', 'TEXTAREA'].includes(tag)) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const cat = catFromMime(item.type);
      if (!cat) continue;
      const file = item.getAsFile();
      if (!file) continue;
      const targets = chainTargets(cat);
      if (targets.length === 0) continue;
      e.preventDefault();
      bench.pending = { toolId: targets[0].id, file };
      await goto(`${base}/t/${targets[0].id}`);
      return;
    }
  }

  // Grid-only navigation. Global keys (/ focus, type-to-search, Escape) live in
  // the layout so they work on every page.
  function onKeydown(e: KeyboardEvent) {
    const tag = document.activeElement?.tagName;
    const inField =
      tag === 'TEXTAREA' || (tag === 'INPUT' && !document.activeElement?.matches('.hdr-search'));
    if (inField) return;
    const n = results.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? COLS : 1;
      activeIdx = Math.min(n - 1, Math.max(0, activeIdx) + step);
      keepInView();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const step = e.key === 'ArrowUp' ? COLS : 1;
      activeIdx = Math.max(0, activeIdx - step);
      keepInView();
    } else if (e.key === 'Enter') {
      if (results[activeIdx]) {
        e.preventDefault();
        open(results[activeIdx]);
      }
    }
  }
</script>

<svelte:head>
  <title>Bento - file tools that run in your browser</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} onpaste={onPaste} />

<!-- Featured / flagship section -->
<div class="bento">
  <HeroCell {catFilter} setCatFilter={(c) => (catFilter = c)} />

  {#if results.length === 0}
    <div class="bento-empty">
      <span class="mono">no tool matches &quot;{search.q}&quot; - try pdf, image, or compress</span>
    </div>
  {:else}
    {#each featured as { t: tool, i } (tool.id)}
      {#if tool.flagship}
        <FlagshipCell
          {tool}
          index={i}
          active={i === activeIdx}
          onHover={(idx) => (activeIdx = idx)}
        />
      {:else}
        <ToolCell {tool} index={i} active={i === activeIdx} onHover={(idx) => (activeIdx = idx)} />
      {/if}
    {/each}
  {/if}
</div>

<!-- All other tools, separated by a gap -->
{#if normal.length > 0}
  <div class="bento bento-rest">
    {#each normal as { t: tool, i } (tool.id)}
      <ToolCell {tool} index={i} active={i === activeIdx} onHover={(idx) => (activeIdx = idx)} />
    {/each}
  </div>
{/if}
