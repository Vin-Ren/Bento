<script lang="ts">
  import type { SegOption } from '$lib/tools/types';

  let {
    value,
    options,
    label,
    onChange
  }: {
    value: string;
    options: SegOption[];
    label?: string;
    onChange: (v: string) => void;
  } = $props();

  const norm = (o: SegOption) => (typeof o === 'string' ? { v: o, l: o } : o);
</script>

<select
  class="ctrl-select mono"
  {value}
  aria-label={label}
  onchange={(e) => onChange(e.currentTarget.value)}
>
  {#each options as o (norm(o).v)}
    {@const opt = norm(o)}
    <option value={opt.v}>{opt.l}</option>
  {/each}
</select>
