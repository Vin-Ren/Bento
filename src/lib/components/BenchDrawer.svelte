<script lang="ts">
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { bench } from '$lib/bench/store.svelte';
  import { chainTargets } from '$lib/tools';
  import { download } from '$lib/utils/download';

  let menuFor = $state<string | null>(null);
  let drawerEl = $state<HTMLElement | null>(null);
  let tabEl = $state<HTMLButtonElement | null>(null);

  const open = $derived(bench.drawerOpen);
  const items = $derived(bench.items);

  $effect(() => {
    if (!open) menuFor = null;
  });

  // Focus management: when the drawer opens, focus it; on close, return to tab.
  $effect(() => {
    if (open && drawerEl) {
      const first = drawerEl.querySelector<HTMLElement>('button, [href], input');
      first?.focus();
    }
  });

  // Prevent body scroll on mobile when the drawer is open.
  $effect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  });

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      bench.setOpen(false);
      tabEl?.focus();
      return;
    }
    if (e.key === 'Tab' && drawerEl) {
      const focusable = Array.from(
        drawerEl.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input')
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  async function downloadItem(id: string, name: string) {
    const blob = await bench.getBlob(id);
    if (blob) download(blob, name);
  }

  async function chainTo(toolId: string, itemId: string) {
    menuFor = null;
    const item = items.find((i) => i.id === itemId);
    if (!item) return;
    const ok = await bench.chain(toolId, item);
    if (ok) await goto(`${base}/t/${toolId}`);
  }
</script>

<svelte:window onkeydown={onKeydown} />

<button
  bind:this={tabEl}
  class="bench-tab"
  class:hidden={open}
  onclick={() => bench.toggle()}
  title="Open the bench"
  aria-label="Open the bench, {items.length} items"
>
  <span class="bench-tab-word mono">BENCH</span>
  <span class="bench-tab-count mono">{items.length}</span>
</button>

<!-- Backdrop: closes the drawer when tapping outside (critical on mobile). -->
<div
  class="bench-overlay"
  class:visible={open}
  aria-hidden="true"
  onclick={() => bench.setOpen(false)}
></div>

<div
  bind:this={drawerEl}
  class="bench-drawer"
  class:open
  aria-hidden={!open}
  role="dialog"
  aria-modal="true"
  aria-label="The Bench"
>
  <div class="bench-head">
    <span class="bench-title">The Bench</span>
    <div class="bench-head-btns">
      {#if items.length > 0}
        <button class="bench-clear mono" onclick={() => bench.clear()}>clear</button>
      {/if}
      <button class="bench-close" onclick={() => bench.setOpen(false)} title="Close">×</button>
    </div>
  </div>
  <p class="bench-sub mono">Every output lands here - send one straight into the next tool.</p>
  <p class="bench-nb mono">items are kept for this tab only and will clear when you close it.</p>

  {#if items.length === 0}
    <div class="bench-empty mono">
      Nothing on the bench yet.<br />
      Run any tool and its result shows up here, ready to chain.
    </div>
  {:else}
    <div class="bench-list">
      {#each items as it (it.id)}
        {@const targets = chainTargets(it.cat)}
        {@const menuOpen = menuFor === it.id}
        <div class="bench-item" class:menu-open={menuOpen}>
          <div class="bench-item-top">
            <span class="bench-tag mono">{(it.cat || 'file').toUpperCase()}</span>
            {#if it.fromTool}<span class="bench-from mono">from {it.fromTool}</span>{/if}
            <button class="bench-x" onclick={() => bench.remove(it.id)} title="Remove">×</button>
          </div>
          <div class="bench-name">{it.name}</div>
          <div class="bench-meta mono">{it.meta}</div>
          <div class="bench-actions">
            {#if targets.length > 0}
              <div class="bench-send">
                <button
                  class="bench-act mono"
                  class:on={menuOpen}
                  onclick={() => (menuFor = menuOpen ? null : it.id)}>send to →</button
                >
                {#if menuOpen}
                  <div class="bench-menu">
                    {#each targets as t (t.id)}
                      <button class="bench-menu-opt mono" onclick={() => chainTo(t.id, it.id)}
                        >{t.name}</button
                      >
                    {/each}
                  </div>
                {/if}
              </div>
            {:else}
              <span class="bench-act muted mono">single file only</span>
            {/if}
            <button
              class="bench-act mono"
              disabled={!it.hasBlob}
              onclick={() => downloadItem(it.id, it.name)}
            >
              download
            </button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>
