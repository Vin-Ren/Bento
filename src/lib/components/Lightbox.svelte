<script lang="ts">
  let {
    open = $bindable(),
    src,
    alt = 'preview'
  }: {
    open: boolean;
    src: string | null;
    alt?: string;
  } = $props();

  let scale = $state(1);
  let tx = $state(0);
  let ty = $state(0);
  let dialogEl = $state<HTMLElement | null>(null);
  let drag: { x: number; y: number; ox: number; oy: number } | null = null;

  const MIN = 1;
  const MAX = 8;
  const clamp = (n: number) => Math.max(MIN, Math.min(MAX, n));

  function reset() {
    scale = 1;
    tx = 0;
    ty = 0;
  }

  function close() {
    open = false;
    reset();
  }

  $effect(() => {
    if (open) {
      reset();
      dialogEl?.focus();
    }
  });

  function zoomBy(factor: number) {
    const next = clamp(scale * factor);
    if (next === 1) {
      tx = 0;
      ty = 0;
    }
    scale = next;
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }

  function onPointerDown(e: PointerEvent) {
    if (scale <= 1) return;
    drag = { x: e.clientX, y: e.clientY, ox: tx, oy: ty };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (!drag) return;
    tx = drag.ox + (e.clientX - drag.x);
    ty = drag.oy + (e.clientY - drag.y);
  }
  function onPointerUp() {
    drag = null;
  }

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') close();
    else if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(1 / 1.25);
    else if (e.key === '0') reset();
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if open && src}
  <div
    bind:this={dialogEl}
    class="lb"
    role="dialog"
    aria-modal="true"
    aria-label="Zoomable preview"
    tabindex="-1"
  >
    <div class="lb-bar">
      <button class="lb-btn mono" onclick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">−</button>
      <span class="lb-pct mono">{Math.round(scale * 100)}%</span>
      <button class="lb-btn mono" onclick={() => zoomBy(1.25)} aria-label="Zoom in">+</button>
      <button class="lb-btn mono" onclick={reset} aria-label="Reset zoom">reset</button>
      <button class="lb-btn mono" onclick={close} aria-label="Close">✕</button>
    </div>

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="lb-stage"
      class:grab={scale > 1}
      onwheel={onWheel}
      ondblclick={() => (scale > 1 ? reset() : zoomBy(2.5))}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
    >
      <img
        {src}
        {alt}
        draggable="false"
        style="transform: translate({tx}px, {ty}px) scale({scale})"
      />
    </div>
    <p class="lb-hint mono">
      scroll or +/− to zoom · double-click to toggle · drag to pan · esc to close
    </p>
  </div>
{/if}

<style>
  .lb {
    position: fixed;
    inset: 0;
    z-index: 90;
    background: rgba(26, 26, 26, 0.86);
    display: flex;
    flex-direction: column;
    outline: none;
  }
  .lb-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    justify-content: flex-end;
    padding: 12px 16px;
    border-bottom: 2px solid rgba(244, 242, 238, 0.25);
  }
  .lb-pct {
    color: var(--cream);
    font-size: 12px;
    min-width: 48px;
    text-align: center;
  }
  .lb-btn {
    appearance: none;
    background: transparent;
    border: 2px solid var(--cream);
    color: var(--cream);
    font-size: 13px;
    line-height: 1;
    padding: 7px 11px;
    cursor: pointer;
    transition:
      background 110ms,
      color 110ms;
  }
  .lb-btn:hover {
    background: var(--cream);
    color: var(--ink);
  }
  .lb-stage {
    flex: 1;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: zoom-in;
    touch-action: none;
  }
  .lb-stage.grab {
    cursor: grab;
  }
  .lb-stage img {
    max-width: 92vw;
    max-height: 80vh;
    object-fit: contain;
    transform-origin: center;
    user-select: none;
    /* checker so transparent PNGs read clearly */
    background-color: #fff;
    background-image:
      linear-gradient(45deg, #e4e1da 25%, transparent 25%),
      linear-gradient(-45deg, #e4e1da 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #e4e1da 75%),
      linear-gradient(-45deg, transparent 75%, #e4e1da 75%);
    background-size: 16px 16px;
    background-position:
      0 0,
      0 8px,
      8px -8px,
      -8px 0;
  }
  .lb-hint {
    color: rgba(244, 242, 238, 0.6);
    font-size: 10.5px;
    text-align: center;
    padding: 10px;
  }
</style>
