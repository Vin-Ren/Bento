<script lang="ts">
  import { base } from '$app/paths';
  import { CATS, loadTool } from '$lib/tools';
  import type { ToolSpec } from '$lib/tools/types';

  let {
    tool,
    index,
    active,
    onHover
  }: {
    tool: ToolSpec;
    index: number;
    active: boolean;
    onHover: (i: number) => void;
  } = $props();

  const cat = $derived(CATS[tool.cat]);
  const href = $derived(tool.external ?? `${base}/t/${tool.id}`);
  const external = $derived(!!tool.external);

  // Warm the tool's lazy chunk on intent so opening it is instant.
  function prefetch() {
    if (!external) loadTool(tool.id).catch(() => {});
  }

  function hover() {
    onHover(index);
    prefetch();
  }
</script>

<a
  class="cell"
  class:span2={tool.span === 2}
  class:featured={tool.featured}
  class:active
  {href}
  target={external ? '_blank' : undefined}
  rel={external ? 'noopener' : undefined}
  data-tool={tool.id}
  onmouseenter={hover}
  onfocus={prefetch}
>
  <div class="cell-top">
    <span class="cell-kicker">{cat.label}</span>
    {#if tool.featured}<span class="cell-feat mono">★ featured</span>{/if}
    <span class="cell-index">{String(index + 1).padStart(2, '0')}</span>
  </div>
  <div class="cell-divider"></div>
  <div class="cell-name">{tool.name}</div>
  <div class="cell-desc">{tool.desc}</div>
  <div class="cell-foot">
    <span class="cell-ext mono" class:is-external={external}
      >{external ? '↗ external' : 'open'}</span
    >
  </div>
</a>
