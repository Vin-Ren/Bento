<script lang="ts">
  import { untrack } from 'svelte';
  import type { ToolResult, ToolUIProps } from '../types';
  import FileDropZone from '$lib/components/FileDropZone.svelte';
  import ResultStrip from '$lib/components/ResultStrip.svelte';
  import MediaPreview from '$lib/components/MediaPreview.svelte';
  import Seg from '$lib/components/controls/Seg.svelte';
  import SizeBar from '$lib/components/SizeBar.svelte';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';
  import { formatSize } from '$lib/utils/formatSize';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
  }

  let file = $state<File | null>(untrack(() => initialFile));
  let url = $state<string | null>(null);
  let natW = $state(0);
  let natH = $state(0);
  let crop = $state<Rect>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  let aspect = $state('free');
  let imgEl = $state<HTMLImageElement | null>(null);

  let busy = $state(false);
  let result = $state<ToolResult | null>(null);

  // Surface the result so the page-level "Next" rail can carry it forward. It's
  // already filed to the bench on produce, so commit is a no-op.
  $effect(() => {
    if (result)
      current.set({
        name: result.name,
        cat: result.cat,
        blob: result.blob,
        commit: async () => {}
      });
    else current.clear();
    return () => current.clear();
  });
  let error = $state<string | null>(null);
  let status = $state('');

  const cropPx = $derived({
    w: Math.round(crop.w * natW),
    h: Math.round(crop.h * natH)
  });

  $effect(() => {
    const f = file;
    if (!f) {
      url = null;
      return;
    }
    const u = URL.createObjectURL(f);
    url = u;
    return () => URL.revokeObjectURL(u);
  });

  function setFile(files: File[]) {
    result = null;
    error = null;
    file = files[0];
    crop = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
  }

  function ratio(): number | null {
    if (aspect === '1') return 1;
    if (aspect === '16:9') return 16 / 9;
    if (aspect === '4:3') return 4 / 3;
    return null;
  }

  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

  // Enforce aspect (in source pixels) anchored at the rect's top-left, then clamp.
  function normalize(r: Rect): Rect {
    let { x, y, w, h } = r;
    const minN = 12 / Math.max(1, natW); // ~12px min
    w = Math.max(minN, w);
    h = Math.max(12 / Math.max(1, natH), h);
    const ar = ratio();
    if (ar && natW && natH) {
      // h_px = w_px / ar  → normalized
      h = (w * natW) / ar / natH;
    }
    x = clamp01(x);
    y = clamp01(y);
    if (x + w > 1) w = 1 - x;
    if (y + h > 1) {
      h = 1 - y;
      if (ar && natW && natH) w = (h * natH * ar) / natW;
    }
    return { x, y, w, h };
  }

  type Mode = 'move' | 'draw' | 'nw' | 'ne' | 'sw' | 'se';
  let drag: { mode: Mode; ox: number; oy: number; orig: Rect } | null = null;

  function pt(e: PointerEvent) {
    const rect = imgEl!.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height)
    };
  }

  function start(mode: Mode, e: PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const p = pt(e);
    drag = { mode, ox: p.x, oy: p.y, orig: { ...crop } };
    if (mode === 'draw') crop = { x: p.x, y: p.y, w: 0, h: 0 };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function onMove(e: PointerEvent) {
    if (!drag || !imgEl) return;
    const p = pt(e);
    const o = drag.orig;
    if (drag.mode === 'move') {
      const nx = clamp01(o.x + (p.x - drag.ox));
      const ny = clamp01(o.y + (p.y - drag.oy));
      crop = { ...o, x: Math.min(nx, 1 - o.w), y: Math.min(ny, 1 - o.h) };
    } else if (drag.mode === 'draw' || drag.mode === 'se') {
      const ax = drag.mode === 'draw' ? drag.ox : o.x;
      const ay = drag.mode === 'draw' ? drag.oy : o.y;
      crop = normalize({
        x: Math.min(ax, p.x),
        y: Math.min(ay, p.y),
        w: Math.abs(p.x - ax),
        h: Math.abs(p.y - ay)
      });
    } else {
      // corner resize anchored at the opposite corner
      const x2 = o.x + o.w;
      const y2 = o.y + o.h;
      let nx = o.x;
      let ny = o.y;
      let nw = o.w;
      let nh = o.h;
      if (drag.mode === 'nw') {
        nx = Math.min(p.x, x2);
        ny = Math.min(p.y, y2);
        nw = x2 - nx;
        nh = y2 - ny;
      } else if (drag.mode === 'ne') {
        ny = Math.min(p.y, y2);
        nw = Math.max(0, p.x - o.x);
        nh = y2 - ny;
      } else if (drag.mode === 'sw') {
        nx = Math.min(p.x, x2);
        nw = x2 - nx;
        nh = Math.max(0, p.y - o.y);
      }
      crop = normalize({ x: nx, y: ny, w: nw, h: nh });
    }
  }

  function onUp() {
    drag = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  }

  function reset() {
    result = null;
    crop = normalize({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  }

  async function run() {
    if (!file) return;
    busy = true;
    error = null;
    result = null;
    status = 'Cropping…';
    try {
      const r = await process(
        { file, files: [file] },
        {
          values: { crop },
          onProgress: (_f, n) => {
            if (n) status = n;
          }
        }
      );
      result = r;
      status = `${r.name} ready`;
      await bench.add({
        name: r.name,
        meta: r.meta,
        cat: r.cat,
        size: r.blob.size,
        fromTool: spec.name,
        fromToolId: spec.id,
        blob: r.blob
      });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Crop failed.';
      status = `Error: ${error}`;
    } finally {
      busy = false;
    }
  }
</script>

<div class="fade-in">
  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  {#if !file}
    <FileDropZone
      label="Drop an image to crop, or click to add"
      accept={spec.accept}
      onAdd={setFile}
    />
  {:else}
    <div class="file-chip">
      <span class="fc-dot mono">IMG</span>
      <span class="fc-name">{file.name}</span>
      <span class="fc-size mono">{natW && natH ? `${natW}×${natH}` : formatSize(file.size)}</span>
      <button
        type="button"
        class="fc-replace mono"
        onclick={() => {
          file = null;
          result = null;
        }}>replace</button
      >
    </div>

    <div class="ctrl-panel" style="margin-bottom:18px">
      <div class="ctrl-row">
        <div class="ctrl-label">Aspect ratio</div>
        <div class="ctrl-field">
          <Seg
            value={aspect}
            options={[
              { v: 'free', l: 'Free' },
              { v: '1', l: '1:1' },
              { v: '4:3', l: '4:3' },
              { v: '16:9', l: '16:9' }
            ]}
            onChange={(v) => {
              aspect = v;
              crop = normalize(crop);
              result = null;
            }}
          />
        </div>
      </div>
    </div>

    {#if url}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="crop-stage">
        <img
          bind:this={imgEl}
          src={url}
          alt="crop target"
          draggable="false"
          onload={() => {
            if (imgEl) {
              natW = imgEl.naturalWidth;
              natH = imgEl.naturalHeight;
            }
          }}
          onpointerdown={(e) => start('draw', e)}
        />
        <div
          class="crop-shade"
          style="clip-path: polygon(0 0,100% 0,100% 100%,0 100%, 0 {crop.y * 100}%, {(crop.x +
            crop.w) *
            100}% {crop.y * 100}%, {(crop.x + crop.w) * 100}% {(crop.y + crop.h) * 100}%, {crop.x *
            100}% {(crop.y + crop.h) * 100}%, {crop.x * 100}% {crop.y * 100}%, 0 {crop.y * 100}%)"
        ></div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="crop-box"
          style="left:{crop.x * 100}%;top:{crop.y * 100}%;width:{crop.w * 100}%;height:{crop.h *
            100}%"
          onpointerdown={(e) => start('move', e)}
        >
          <span class="crop-dim mono">{cropPx.w} × {cropPx.h}</span>
          <span class="crop-h nw" onpointerdown={(e) => start('nw', e)}></span>
          <span class="crop-h ne" onpointerdown={(e) => start('ne', e)}></span>
          <span class="crop-h sw" onpointerdown={(e) => start('sw', e)}></span>
          <span class="crop-h se" onpointerdown={(e) => start('se', e)}></span>
        </div>
      </div>
      <p class="crop-hint mono">
        drag a box on the image · drag corners to resize · drag inside to move
      </p>
    {/if}

    <div class="btn-row">
      <button class="btn btn-primary" disabled={busy || cropPx.w < 1} onclick={run}>
        {busy ? 'Cropping…' : 'Crop'}
      </button>
      <button class="btn" onclick={reset}>Reset</button>
      <span class="btn-note mono">{cropPx.w} × {cropPx.h} px</span>
    </div>

    {#if busy}
      <div class="tool-progress indeterminate" aria-hidden="true">
        <div class="tool-progress-fill"></div>
      </div>
    {/if}

    {#if error}
      <div class="tool-error" role="alert">
        <div class="tool-error-head">Failed</div>
        <div class="tool-error-msg">{error}</div>
        <div class="tool-error-retry"><button class="btn" onclick={run}>Try again</button></div>
      </div>
    {/if}

    {#if result}
      <div class="tool-result-viz">
        <MediaPreview blob={result.blob} cat="img" name={result.name} label="result" />
        <SizeBar inputBytes={file.size} outputBytes={result.blob.size} />
      </div>
      <ResultStrip name={result.name} meta={result.meta} blob={result.blob} />
    {/if}
  {/if}
</div>

<style>
  .crop-stage {
    position: relative;
    border: var(--border);
    background: var(--bg);
    line-height: 0;
    user-select: none;
    touch-action: none;
    max-height: 60vh;
    overflow: hidden;
    display: flex;
    justify-content: center;
  }
  .crop-stage img {
    max-width: 100%;
    max-height: 60vh;
    display: block;
    cursor: crosshair;
  }
  .crop-shade {
    position: absolute;
    inset: 0;
    background: rgba(26, 26, 26, 0.45);
    pointer-events: none;
  }
  .crop-box {
    position: absolute;
    border: 2px solid var(--cream);
    box-shadow: 0 0 0 1px var(--ink);
    cursor: move;
  }
  .crop-dim {
    position: absolute;
    top: 4px;
    left: 4px;
    font-size: 10px;
    background: var(--ink);
    color: var(--cream);
    padding: 1px 5px;
    line-height: 1.5;
  }
  .crop-h {
    position: absolute;
    width: 14px;
    height: 14px;
    background: var(--cream);
    border: 2px solid var(--ink);
  }
  .crop-h.nw {
    top: -8px;
    left: -8px;
    cursor: nwse-resize;
  }
  .crop-h.ne {
    top: -8px;
    right: -8px;
    cursor: nesw-resize;
  }
  .crop-h.sw {
    bottom: -8px;
    left: -8px;
    cursor: nesw-resize;
  }
  .crop-h.se {
    bottom: -8px;
    right: -8px;
    cursor: nwse-resize;
  }
  .crop-hint {
    font-size: 10.5px;
    color: var(--muted);
    margin-top: 8px;
  }
  .tool-result-viz {
    margin-top: 26px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
</style>
