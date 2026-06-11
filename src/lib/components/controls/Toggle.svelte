<script lang="ts">
  let {
    value,
    label,
    onChange
  }: {
    value: boolean;
    label?: string;
    onChange: (v: boolean) => void;
  } = $props();
</script>

<button
  type="button"
  class="tgl"
  class:on={value}
  role="switch"
  aria-checked={value}
  aria-label={label}
  onclick={() => onChange(!value)}
>
  <span class="tgl-knob"></span>
</button>
