<script lang="ts">
  import type { SegOption } from '$lib/tools/types';

  let {
    value,
    options,
    onChange
  }: {
    value: string;
    options: SegOption[];
    onChange: (v: string) => void;
  } = $props();

  const norm = (o: SegOption) => (typeof o === 'string' ? { v: o, l: o } : o);
</script>

<div class="seg">
  {#each options as o (norm(o).v)}
    {@const opt = norm(o)}
    <button
      type="button"
      class="seg-btn"
      class:on={value === opt.v}
      aria-pressed={value === opt.v}
      onclick={() => onChange(opt.v)}>{opt.l}</button
    >
  {/each}
</div>
