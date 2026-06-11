<script lang="ts">
  let {
    w,
    h,
    onChange
  }: {
    w: number;
    h: number;
    onChange: (key: 'w' | 'h', v: number) => void;
  } = $props();
</script>

<div class="dim-row">
  <input
    class="ctrl-text dim"
    type="number"
    value={w}
    aria-label="Width in pixels"
    oninput={(e) => onChange('w', Number(e.currentTarget.value))}
  />
  <span class="dim-x mono">×</span>
  <input
    class="ctrl-text dim"
    type="number"
    value={h}
    aria-label="Height in pixels"
    oninput={(e) => onChange('h', Number(e.currentTarget.value))}
  />
  <span class="dim-x mono">px</span>
</div>
