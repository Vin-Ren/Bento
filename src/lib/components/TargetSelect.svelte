<script lang="ts">
  import { TARGET_OPTIONS } from '$lib/catalog';

  let { value, onChange }: { value: string; onChange: (v: string) => void } = $props();

  let open = $state(false);
  let q = $state('');
  let root = $state<HTMLElement | null>(null);

  const opts = $derived(
    TARGET_OPTIONS.filter((o) =>
      `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())
    )
  );
  const current = $derived(TARGET_OPTIONS.find((o) => o.value === value) ?? TARGET_OPTIONS[0]);

  $effect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (root && !root.contains(e.target as Node)) open = false;
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  });
</script>

<div class="tsel" bind:this={root}>
  <button
    type="button"
    class="tsel-btn"
    onclick={() => {
      open = !open;
      q = '';
    }}
  >
    <span class="tsel-cur">{current.label}</span>
    <span class="tsel-sub mono"
      >{current.value === 'general' ? 'app-wide / new tool' : current.sub}</span
    >
    <span class="tsel-caret mono">{open ? '▲' : '▼'}</span>
  </button>
  {#if open}
    <div class="tsel-pop">
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="tsel-search"
        autofocus
        bind:value={q}
        placeholder="Search tools…"
        spellcheck="false"
      />
      <div class="tsel-list">
        {#if opts.length === 0}<div class="tsel-empty mono">no match</div>{/if}
        {#each opts as o (o.value)}
          <button
            type="button"
            class="tsel-opt"
            class:on={o.value === value}
            onclick={() => {
              onChange(o.value);
              open = false;
            }}
          >
            <span class="tsel-opt-l">{o.label}</span>
            <span class="tsel-opt-s mono">{o.sub}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>
