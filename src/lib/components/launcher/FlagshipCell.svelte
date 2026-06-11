<script lang="ts">
  import { base } from '$app/paths';
  import { CATS } from '$lib/tools';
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
</script>

<a
  class="cell flagship"
  class:active
  {href}
  target={external ? '_blank' : undefined}
  rel={external ? 'noopener' : undefined}
  data-tool={tool.id}
  onmouseenter={() => onHover(index)}
>
  <div class="flag-text">
    <div class="cell-top">
      <span class="cell-kicker">{cat.label}</span>
      <span class="cell-index">{String(index + 1).padStart(2, '0')}</span>
    </div>
    <div class="cell-divider"></div>
    <div class="cell-name flag-name">{tool.name}</div>
    <div class="cell-desc">{tool.desc}</div>
    <div class="cell-foot">
      <span class="cell-ext mono" class:is-external={external}
        >{external ? '↗ external' : 'open'}</span
      >
    </div>
  </div>
  <div class="flag-preview">
    <div class="flag-screen ph">
      <span class="flag-screen-tag mono">1080P / 00:15</span>
    </div>
    <div class="flag-clips">
      <span class="flag-clip" style="flex:3"></span>
      <span class="flag-clip" style="flex:2"></span>
      <span class="flag-clip" style="flex:4"></span>
      <span class="flag-clip" style="flex:2"></span>
    </div>
  </div>
</a>
