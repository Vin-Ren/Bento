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

  // If the tool has a pwaUrl, intercept left-clicks to check for an installed
  // PWA and deep-link into it. Middle-click / right-click / keyboard open the
  // default href (external URL) via normal browser behaviour.
  async function handleClick(e: MouseEvent) {
    if (!tool.pwaUrl || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    let target = tool.external ?? tool.pwaUrl;
    // Open the window synchronously while still inside the user-gesture handler so
    // mobile browsers don't block it as a popup. Then update the URL after the async
    // installed-app check (or close it on error). Do NOT pass 'noopener' here:
    // it makes window.open return null, leaving the blank tab stranded.
    const win = window.open('', '_blank');
    if ('getInstalledRelatedApps' in navigator) {
      try {
        const apps = await (
          navigator as Navigator & {
            getInstalledRelatedApps: () => Promise<
              { platform: string; url?: string; id?: string }[]
            >;
          }
        ).getInstalledRelatedApps();
        if (
          apps.some(
            (a) => a.url?.includes('splice.vinren.id') || a.id?.includes('splice.vinren.id')
          )
        ) {
          target = tool.pwaUrl;
        }
      } catch {
        // unsupported or denied - fall through to external URL
      }
    }
    if (win) win.location.href = target;
    else window.open(target, '_blank', 'noopener'); // fallback if opener was blocked
  }
</script>

<a
  class="cell flagship"
  class:active
  {href}
  target={external ? '_blank' : undefined}
  rel={external ? 'noopener' : undefined}
  data-tool={tool.id}
  onmouseenter={hover}
  onfocus={prefetch}
  onclick={tool.pwaUrl ? handleClick : undefined}
>
  <div class="flag-text">
    <div class="cell-top">
      <span class="cell-kicker">{cat.label}</span>
      <span class="cell-index">{String(index + 1).padStart(2, '0')}</span>
    </div>
    <div class="cell-divider"></div>
    <div class="cell-name flag-name">{tool.name}</div>
    {#if tool.brand}<div class="cell-brand mono">{tool.brand}</div>{/if}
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
