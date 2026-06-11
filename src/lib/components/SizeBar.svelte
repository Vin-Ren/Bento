<script lang="ts">
  import { formatSize } from '$lib/utils/formatSize';

  let { inputBytes, outputBytes }: { inputBytes: number; outputBytes: number } = $props();

  const max = $derived(Math.max(inputBytes, outputBytes, 1));
  const delta = $derived(inputBytes > 0 ? Math.round((1 - outputBytes / inputBytes) * 100) : 0);
  const grew = $derived(outputBytes > inputBytes);
</script>

<div class="sizebar">
  <div class="sb-row">
    <span class="sb-tag mono">in</span>
    <div class="sb-track">
      <div class="sb-fill in" style="width:{(inputBytes / max) * 100}%"></div>
    </div>
    <span class="sb-val mono">{formatSize(inputBytes)}</span>
  </div>
  <div class="sb-row">
    <span class="sb-tag mono">out</span>
    <div class="sb-track">
      <div class="sb-fill out" style="width:{(outputBytes / max) * 100}%"></div>
    </div>
    <span class="sb-val mono">{formatSize(outputBytes)}</span>
  </div>
  <div class="sb-delta mono" class:grew>
    {grew ? '+' : '−'}{Math.abs(delta)}% {grew ? 'larger' : 'smaller'}
  </div>
</div>

<style>
  .sizebar {
    border: var(--border);
    background: var(--surface);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sb-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .sb-tag {
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
    width: 26px;
  }
  .sb-track {
    flex: 1;
    height: 12px;
    background: #efece6;
    border: 1px solid var(--ink);
  }
  .sb-fill {
    height: 100%;
  }
  .sb-fill.in {
    background: var(--divider);
  }
  .sb-fill.out {
    background: var(--ink);
  }
  .sb-val {
    font-size: 11px;
    color: var(--ink);
    min-width: 64px;
    text-align: right;
  }
  .sb-delta {
    font-size: 11px;
    letter-spacing: 0.04em;
    color: var(--state-shipped);
  }
  .sb-delta.grew {
    color: var(--state-bug);
  }
</style>
