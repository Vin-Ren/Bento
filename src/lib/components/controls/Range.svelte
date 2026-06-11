<script lang="ts">
  let {
    value,
    min,
    max,
    step = 1,
    unit = '',
    label,
    onChange
  }: {
    value: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
    label?: string;
    onChange: (v: number) => void;
  } = $props();
</script>

<div class="range-wrap">
  <input
    class="range"
    type="range"
    {min}
    {max}
    {step}
    {value}
    aria-label={label}
    oninput={(e) => onChange(Number(e.currentTarget.value))}
  />
  <span class="range-val mono">{value}{unit}</span>
</div>
