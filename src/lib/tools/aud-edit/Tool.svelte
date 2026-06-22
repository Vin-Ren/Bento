<script lang="ts">
  import { untrack, onDestroy } from 'svelte';
  import type { ToolResult, ToolUIProps } from '../types';
  import FileDropZone from '$lib/components/FileDropZone.svelte';
  import ResultStrip from '$lib/components/ResultStrip.svelte';
  import Seg from '$lib/components/controls/Seg.svelte';
  import Range from '$lib/components/controls/Range.svelte';
  import { bench } from '$lib/bench/store.svelte';
  import { current } from '$lib/bench/current.svelte';
  import { formatSize } from '$lib/utils/formatSize';
  import { ProgressEstimator, formatEta } from '$lib/utils/progressEstimator';

  let { spec, process, initialFile = null }: ToolUIProps = $props();

  // File
  let file = $state<File | null>(untrack(() => initialFile));

  // Processing
  let busy = $state(false);
  let progressVal = $state(0); // smoothed 0..1 bar value
  let eta = $state<number | null>(null); // smoothed seconds-to-completion
  let progressNote = $state('');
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

  // Smooth the raw fraction into a moving bar + ETA (shared with ToolScaffold).
  const estimator = new ProgressEstimator();
  let rafId = 0;
  function startProgressLoop() {
    cancelAnimationFrame(rafId);
    const frame = () => {
      const { progress, eta: e } = estimator.tick();
      progressVal = progress;
      eta = e;
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }
  function stopProgressLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  onDestroy(stopProgressLoop);

  // Controls
  let format = $state('mp3');
  let gain = $state(0);
  let fadeIn = $state(0);
  let fadeOut = $state(0);

  // Audio playback
  let audioEl = $state<HTMLAudioElement | null>(null);
  let audioUrl = $state<string | null>(null);
  let duration = $state(0);
  let currentTime = $state(0);
  let playing = $state(false);

  // Trim handles (seconds; trimEnd = 0 means "use end of clip")
  let trimStart = $state(0);
  let trimEnd = $state(0);

  // Waveform
  let waveformPeaks = $state<number[]>([]);
  let waveformLoading = $state(false);

  // DOM refs
  let timelineEl = $state<HTMLDivElement | null>(null);
  let canvasEl = $state<HTMLCanvasElement | null>(null);

  // Result blob URL managed by effect
  let resultUrl = $state<string | null>(null);

  // Fractions for timeline rendering (0..1)
  const startFrac = $derived(duration > 0 ? trimStart / duration : 0);
  const endFrac = $derived(trimEnd > 0 && duration > 0 ? trimEnd / duration : 1);
  const trimDuration = $derived((trimEnd > 0 ? trimEnd : duration) - trimStart);
  const fadeInFrac = $derived(
    trimDuration > 0 && fadeIn > 0 ? Math.min(fadeIn / trimDuration, 0.49) : 0
  );
  const fadeOutFrac = $derived(
    trimDuration > 0 && fadeOut > 0 ? Math.min(fadeOut / trimDuration, 0.49) : 0
  );
  const playFrac = $derived(duration > 0 ? currentTime / duration : 0);

  // Values forwarded to process()
  const processVals = $derived({
    format,
    gain,
    fadeIn,
    fadeOut,
    start: trimStart > 0 ? String(trimStart.toFixed(3)) : '',
    end: trimEnd > 0 ? String(trimEnd.toFixed(3)) : ''
  });

  // Load audio file
  $effect(() => {
    const f = file;
    if (!f) {
      audioUrl = null;
      duration = 0;
      waveformPeaks = [];
      result = null;
      return;
    }
    const url = URL.createObjectURL(f);
    audioUrl = url;
    trimStart = 0;
    trimEnd = 0;
    result = null;
    error = null;
    void decodeWaveform(f);
    return () => URL.revokeObjectURL(url);
  });

  // Manage result blob URL lifecycle
  $effect(() => {
    const r = result;
    if (!r) {
      resultUrl = null;
      return;
    }
    const url = URL.createObjectURL(r.blob);
    resultUrl = url;
    return () => URL.revokeObjectURL(url);
  });

  // Redraw whenever peaks, trim, fade, or playback position change
  $effect(() => {
    const canvas = canvasEl;
    const peaks = waveformPeaks;
    const sf = startFrac,
      ef = endFrac;
    const fi = fadeInFrac,
      fo = fadeOutFrac;
    const pf = playFrac;
    if (canvas) drawWaveform(canvas, peaks, sf, ef, fi, fo, pf);
  });

  async function decodeWaveform(f: File) {
    waveformLoading = true;
    waveformPeaks = [];
    let ac: AudioContext | null = null;
    try {
      const buf = await f.arrayBuffer();
      if (file !== f) return;
      ac = new AudioContext();
      const decoded = await ac.decodeAudioData(buf);
      if (file !== f) return;
      duration = decoded.duration;

      const raw = decoded.getChannelData(0);
      const N = 500;
      const bucket = Math.max(1, Math.floor(raw.length / N));
      const peaks: number[] = [];
      for (let i = 0; i < N; i++) {
        let max = 0;
        const s = i * bucket;
        const e = Math.min(s + bucket, raw.length);
        for (let j = s; j < e; j++) {
          const v = Math.abs(raw[j]);
          if (v > max) max = v;
        }
        peaks.push(max);
      }
      waveformPeaks = peaks;
    } catch {
      // No waveform peaks yet - timeline still works as a color bar
    } finally {
      if (file === f) waveformLoading = false;
      if (ac) void ac.close();
    }
  }

  function drawWaveform(
    canvas: HTMLCanvasElement,
    peaks: number[],
    sf: number,
    ef: number,
    fi: number,
    fo: number,
    pf: number
  ) {
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    const W = canvas.width,
      H = canvas.height;
    ctx2d.clearRect(0, 0, W, H);

    const n = peaks.length;
    if (n > 0) {
      const bw = W / n;
      const cy = H / 2;
      for (let i = 0; i < n; i++) {
        const frac = (i + 0.5) / n;
        const inTrim = frac >= sf && frac <= ef;
        const bh = Math.max(1, peaks[i] * H * 0.85);
        let alpha: number;
        if (!inTrim) {
          alpha = 0.12;
        } else {
          const pos = (frac - sf) / Math.max(0.0001, ef - sf);
          if (fi > 0 && pos < fi) {
            alpha = 0.12 + 0.88 * (pos / fi);
          } else if (fo > 0 && pos > 1 - fo) {
            alpha = 0.12 + 0.88 * ((1 - pos) / fo);
          } else {
            alpha = 1;
          }
        }
        ctx2d.fillStyle = `rgba(26,26,26,${alpha.toFixed(3)})`;
        ctx2d.fillRect(Math.floor(i * bw), cy - bh / 2, Math.max(1, bw - 0.5), bh);
      }
    } else {
      // No waveform peaks yet: draw a filled region for the trim zone
      ctx2d.fillStyle = 'rgba(26,26,26,0.10)';
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.fillStyle = 'rgba(26,26,26,0.22)';
      ctx2d.fillRect(sf * W, 0, (ef - sf) * W, H);
    }

    // Playback cursor
    if (pf > 0) {
      ctx2d.fillStyle = '#c0392b';
      ctx2d.fillRect(Math.round(pf * W) - 1, 0, 2, H);
    }
  }

  // Drag state
  type DragTarget = 'start' | 'end' | 'seek';
  let dragTarget = $state<DragTarget | null>(null);

  function tlFrac(e: PointerEvent): number {
    if (!timelineEl) return 0;
    const rect = timelineEl.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  }

  function onTimelinePointerDown(e: PointerEvent) {
    if (!timelineEl || duration === 0) return;
    e.preventDefault();
    const frac = tlFrac(e);
    // 14px hit area around each handle
    const hitR = 14 / timelineEl.getBoundingClientRect().width;

    if (Math.abs(frac - startFrac) < hitR) {
      dragTarget = 'start';
    } else if (Math.abs(frac - endFrac) < hitR) {
      dragTarget = 'end';
    } else {
      dragTarget = 'seek';
      if (audioEl) audioEl.currentTime = frac * duration;
    }
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp, { once: true });
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragTarget || duration === 0) return;
    const sec = tlFrac(e) * duration;
    const minGap = 0.25;
    if (dragTarget === 'start') {
      const max = (trimEnd > 0 ? trimEnd : duration) - minGap;
      trimStart = Math.max(0, Math.min(max, sec));
    } else if (dragTarget === 'end') {
      const raw = Math.max(trimStart + minGap, sec);
      trimEnd = raw >= duration * 0.99 ? 0 : Math.min(raw, duration);
    } else {
      if (audioEl) audioEl.currentTime = sec;
    }
  }

  function onPointerUp() {
    dragTarget = null;
    window.removeEventListener('pointermove', onPointerMove);
  }

  function togglePlay() {
    if (!audioEl) return;
    if (playing) {
      audioEl.pause();
    } else {
      const end = trimEnd > 0 ? trimEnd : duration;
      if (currentTime >= end - 0.1 || currentTime < trimStart) {
        audioEl.currentTime = trimStart;
      }
      void audioEl.play();
    }
  }

  function onTimeUpdate() {
    if (!audioEl) return;
    currentTime = audioEl.currentTime;
    // Enforce trim end during preview playback
    const end = trimEnd > 0 ? trimEnd : duration;
    if (playing && currentTime >= end - 0.05) {
      audioEl.pause();
      audioEl.currentTime = trimStart;
    }
  }

  function formatTime(s: number): string {
    if (!isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  function setFile(incoming: File[]) {
    result = null;
    error = null;
    file = incoming[0];
  }

  function replace() {
    if (audioEl) audioEl.pause();
    file = null;
    result = null;
    error = null;
  }

  let runSeq = 0;

  async function run() {
    if (!file) return;
    const seq = ++runSeq;
    busy = true;
    progressVal = 0;
    eta = null;
    progressNote = '';
    error = null;
    result = null;
    status = 'Working...';
    estimator.start();
    startProgressLoop();
    if (audioEl) audioEl.pause();

    try {
      const r = await process(
        { file, files: [file] },
        {
          values: processVals,
          onProgress: (f, note) => {
            if (seq !== runSeq) return;
            estimator.setRaw(f);
            if (note) progressNote = note;
          }
        }
      );
      if (seq !== runSeq) return;
      estimator.finish();
      progressVal = 1;
      eta = 0;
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
      if (seq !== runSeq) return;
      error = e instanceof Error ? e.message : 'Processing failed.';
      status = `Error: ${error}`;
    } finally {
      if (seq === runSeq) {
        busy = false;
        progressVal = 0;
        eta = null;
        stopProgressLoop();
      }
    }
  }
</script>

<div class="fade-in">
  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  {#if !file}
    <FileDropZone
      label="Drop an audio file, or click to add"
      accept={spec.accept}
      onAdd={setFile}
    />
  {:else}
    <!-- File chip -->
    <div class="file-chip">
      <span class="fc-dot mono">AUD</span>
      <span class="fc-name">{file.name}</span>
      <span class="fc-size mono">
        {duration > 0 ? formatTime(duration) : formatSize(file.size)}
      </span>
      <button type="button" class="fc-replace mono" onclick={replace}>replace</button>
    </div>

    <!-- Hidden audio element for playback -->
    {#if audioUrl}
      <audio
        bind:this={audioEl}
        src={audioUrl}
        preload="metadata"
        onloadedmetadata={() => {
          if (audioEl && !duration) duration = audioEl.duration;
        }}
        ontimeupdate={onTimeUpdate}
        onplay={() => (playing = true)}
        onpause={() => (playing = false)}
        onended={() => {
          playing = false;
          if (audioEl) audioEl.currentTime = trimStart;
        }}
        style="display:none"
      ></audio>
    {/if}

    <!-- Timeline -->
    {#if duration > 0 || waveformLoading}
      <div class="tl">
        <!-- Time labels -->
        <div class="tl-times mono">
          <span class="tl-t-cur">{formatTime(currentTime)}</span>
          <span class="tl-t-mid">
            {#if trimStart > 0 || trimEnd > 0}
              {formatTime(trimStart)} - {trimEnd > 0 ? formatTime(trimEnd) : formatTime(duration)}
              <span class="tl-t-muted">({formatTime(trimDuration)})</span>
            {:else}
              full clip
            {/if}
          </span>
          <span class="tl-t-total">{formatTime(duration)}</span>
        </div>

        <!-- Waveform bar -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          bind:this={timelineEl}
          class="tl-bar"
          class:tl-bar-drag={dragTarget === 'start' || dragTarget === 'end'}
          onpointerdown={onTimelinePointerDown}
        >
          <canvas bind:this={canvasEl} class="tl-canvas" width="800" height="80"></canvas>

          <!-- Trim region border -->
          <div
            class="tl-region"
            style="left:{startFrac * 100}%;width:{(endFrac - startFrac) * 100}%"
          ></div>

          <!-- Fade-in overlay -->
          {#if fadeIn > 0 && fadeInFrac > 0}
            <div
              class="tl-fade-in"
              style="left:{startFrac * 100}%;width:{(endFrac - startFrac) * fadeInFrac * 100}%"
            ></div>
          {/if}

          <!-- Fade-out overlay -->
          {#if fadeOut > 0 && fadeOutFrac > 0}
            <div
              class="tl-fade-out"
              style="left:{(startFrac + (endFrac - startFrac) * (1 - fadeOutFrac)) *
                100}%;width:{(endFrac - startFrac) * fadeOutFrac * 100}%"
            ></div>
          {/if}

          <!-- Trim start handle -->
          <div
            class="tl-handle tl-hl"
            style="left:{startFrac * 100}%"
            title="Drag to set trim start"
          ></div>

          <!-- Trim end handle -->
          <div
            class="tl-handle tl-hr"
            style="left:{endFrac * 100}%"
            title="Drag to set trim end"
          ></div>
        </div>

        <!-- Playback row -->
        <div class="tl-ctrl">
          <button class="tl-play mono" onclick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? '|| pause' : '> play'}
          </button>
          <span class="tl-hint mono">drag handles to trim - click to seek</span>
        </div>
      </div>
    {/if}

    <!-- Controls panel -->
    <div class="ctrl-panel">
      <div class="ctrl-row">
        <div class="ctrl-label">Format</div>
        <div class="ctrl-field">
          <Seg
            value={format}
            options={[
              { v: 'mp3', l: 'MP3' },
              { v: 'wav', l: 'WAV' },
              { v: 'm4a', l: 'M4A' },
              { v: 'ogg', l: 'OGG' }
            ]}
            onChange={(v) => (format = v)}
          />
        </div>
      </div>
      <div class="ctrl-row">
        <div class="ctrl-label">
          Gain<span class="ctrl-hint mono">louder / quieter</span>
        </div>
        <div class="ctrl-field">
          <Range
            value={gain}
            min={-20}
            max={20}
            step={1}
            unit="dB"
            label="Gain"
            onChange={(v) => (gain = v)}
          />
        </div>
      </div>
      <div class="ctrl-row">
        <div class="ctrl-label">Fade in</div>
        <div class="ctrl-field">
          <Range
            value={fadeIn}
            min={0}
            max={5}
            step={0.5}
            unit="s"
            label="Fade in"
            onChange={(v) => (fadeIn = v)}
          />
        </div>
      </div>
      <div class="ctrl-row">
        <div class="ctrl-label">Fade out</div>
        <div class="ctrl-field">
          <Range
            value={fadeOut}
            min={0}
            max={5}
            step={0.5}
            unit="s"
            label="Fade out"
            onChange={(v) => (fadeOut = v)}
          />
        </div>
      </div>
    </div>

    <div class="btn-row">
      <button class="btn btn-primary" disabled={busy} onclick={run}>
        {busy ? 'Working...' : 'Export'}
      </button>
      <span class="btn-note mono">
        {format.toUpperCase()}{gain !== 0 ? ` / ${gain > 0 ? '+' : ''}${gain} dB` : ''}
        {#if trimStart > 0 || trimEnd > 0}
          / {formatTime(trimDuration)}{/if}
      </span>
    </div>

    {#if busy}
      <div class="tool-status mono" aria-hidden="true">
        <span class="tool-status-note">{progressNote || 'Working…'}</span>
        <span class="tool-status-meta">
          {#if eta != null}<span class="tool-status-eta">{formatEta(eta)}</span>{/if}
          <span class="tool-status-pct">{Math.round(progressVal * 100)}%</span>
        </span>
      </div>
      <div class="tool-progress" aria-hidden="true">
        <div class="tool-progress-fill" style="width:{Math.round(progressVal * 100)}%"></div>
      </div>
    {/if}

    {#if error}
      <div class="tool-error" role="alert">
        <div class="tool-error-head">Failed</div>
        <div class="tool-error-msg">{error}</div>
        <div class="tool-error-retry">
          <button class="btn" onclick={run}>Try again</button>
        </div>
      </div>
    {/if}

    {#if result && resultUrl}
      <div class="res-section">
        <div class="res-label mono">result</div>
        <audio class="res-audio" src={resultUrl} controls preload="metadata"></audio>
      </div>
      <ResultStrip name={result.name} meta={result.meta} blob={result.blob} />
    {/if}
  {/if}
</div>

<style>
  /* ---- Timeline ---- */
  .tl {
    margin-top: 20px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tl-times {
    display: flex;
    align-items: center;
    font-size: 10.5px;
    color: var(--muted);
  }
  .tl-t-cur {
    min-width: 38px;
  }
  .tl-t-mid {
    flex: 1;
    text-align: center;
    color: var(--ink);
  }
  .tl-t-muted {
    color: var(--muted);
  }
  .tl-t-total {
    min-width: 38px;
    text-align: right;
  }

  .tl-bar {
    position: relative;
    height: 80px;
    border: 2px solid var(--ink);
    background: var(--surface);
    overflow: hidden;
    cursor: crosshair;
    user-select: none;
    touch-action: none;
  }
  .tl-bar.tl-bar-drag {
    cursor: ew-resize;
  }

  .tl-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  /* Trim zone border */
  .tl-region {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 2px solid var(--ink);
    border-right: 2px solid var(--ink);
    pointer-events: none;
  }

  /* Fade overlays */
  .tl-fade-in,
  .tl-fade-out {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: none;
    opacity: 0.28;
  }
  .tl-fade-in {
    background: linear-gradient(to right, #d4a000, transparent);
  }
  .tl-fade-out {
    background: linear-gradient(to left, #d4a000, transparent);
  }

  /* Trim handles */
  .tl-handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 4px;
    margin-left: -2px;
    background: var(--ink);
    cursor: ew-resize;
    z-index: 2;
    touch-action: none;
  }
  /* Grip diamond in the center of the handle */
  .tl-handle::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 10px;
    height: 22px;
    background: var(--ink);
    border: 2px solid var(--cream);
    border-radius: 2px;
  }

  /* Playback controls */
  .tl-ctrl {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .tl-play {
    appearance: none;
    background: var(--ink);
    color: var(--cream);
    border: none;
    font-size: 11px;
    letter-spacing: 0.04em;
    padding: 5px 14px;
    cursor: pointer;
  }
  .tl-play:hover {
    opacity: 0.82;
  }
  .tl-hint {
    font-size: 10px;
    color: var(--muted);
  }

  /* ---- Result ---- */
  .res-section {
    margin-top: 26px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .res-label {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .res-audio {
    width: 100%;
    display: block;
    border: 2px solid var(--ink);
    padding: 10px;
    background: var(--surface);
  }
</style>
