<script lang="ts">
  import { onMount } from 'svelte';

  const BASE = import.meta.env.BASE_URL;

  interface EngineSpec {
    id: string;
    label: string;
    desc: string;
    approxMB: string;
    files: string[];
  }

  const ENGINES: EngineSpec[] = [
    {
      id: 'video',
      label: 'Video',
      desc: 'FFmpeg — compress, trim, convert',
      approxMB: '~55 MB',
      files: [
        `${BASE}ffmpeg/mt/ffmpeg-core.js`,
        `${BASE}ffmpeg/mt/ffmpeg-core.wasm`,
        `${BASE}ffmpeg/mt/ffmpeg-core.worker.js`,
        `${BASE}ffmpeg/st/ffmpeg-core.js`,
        `${BASE}ffmpeg/st/ffmpeg-core.wasm`
      ]
    },
    {
      id: 'pdf',
      label: 'PDF compress',
      desc: 'Ghostscript — deep PDF compression',
      approxMB: '~30 MB',
      files: [
        `${BASE}gs/gs.wasm`,
        `${BASE}gs/gs.js`,
        `${BASE}gs/gs.mjs`,
        `${BASE}gs/browser.js`
      ]
    },
    {
      id: 'ocr',
      label: 'OCR',
      desc: 'Tesseract — read text from images',
      approxMB: '~35 MB',
      files: [
        `${BASE}tesseract/worker.min.js`,
        `${BASE}tesseract/core/tesseract-core-lstm.wasm`,
        `${BASE}tesseract/core/tesseract-core-simd-lstm.wasm`,
        `${BASE}tesseract/lang/eng.traineddata.gz`
      ]
    }
  ];

  interface Preset {
    id: string;
    label: string;
    desc: string;
    engines: string[];
  }

  const PRESETS: Preset[] = [
    {
      id: 'video-pdf',
      label: 'Video + PDF',
      desc: 'Most-used heavy engines (~85 MB)',
      engines: ['video', 'pdf']
    },
    {
      id: 'all',
      label: 'Everything',
      desc: 'All engines including OCR (~120 MB)',
      engines: ['video', 'pdf', 'ocr']
    }
  ];

  type EngineStatus = 'idle' | 'checking' | 'cached' | 'loading' | 'done' | 'error';

  let statuses = $state<Record<string, EngineStatus>>({
    video: 'checking',
    pdf: 'checking',
    ocr: 'checking'
  });
  let progress = $state<Record<string, number>>({});
  let open = $state(false);
  let anyLoading = $derived(Object.values(statuses).some((s) => s === 'loading'));

  onMount(async () => {
    if (!('caches' in window)) {
      for (const eng of ENGINES) statuses[eng.id] = 'idle';
      return;
    }
    await Promise.all(
      ENGINES.map(async (eng) => {
        const proxy = eng.files.find((f) => f.endsWith('.wasm')) ?? eng.files[0];
        const hit = await caches.match(proxy);
        statuses[eng.id] = hit ? 'cached' : 'idle';
      })
    );
  });

  async function downloadEngine(eng: EngineSpec) {
    if (statuses[eng.id] === 'loading' || statuses[eng.id] === 'cached') return;
    statuses[eng.id] = 'loading';
    progress[eng.id] = 0;
    let done = 0;
    let hasError = false;
    for (const url of eng.files) {
      try {
        await fetch(url);
      } catch {
        hasError = true;
      }
      done++;
      progress[eng.id] = done / eng.files.length;
    }
    statuses[eng.id] = hasError ? 'error' : 'done';
  }

  async function downloadPreset(preset: Preset) {
    const targets = ENGINES.filter(
      (e) => preset.engines.includes(e.id) && statuses[e.id] !== 'cached' && statuses[e.id] !== 'done'
    );
    await Promise.all(targets.map(downloadEngine));
  }

  function statusLabel(s: EngineStatus): string {
    if (s === 'checking') return '...';
    if (s === 'cached') return 'cached';
    if (s === 'loading') return 'loading';
    if (s === 'done') return 'done';
    if (s === 'error') return 'error';
    return 'download';
  }

  function isReady(s: EngineStatus): boolean {
    return s === 'cached' || s === 'done';
  }
</script>

<div class="pl-wrap">
  <button
    class="pl-toggle mono"
    class:active={open}
    onclick={() => (open = !open)}
    aria-expanded={open}
  >
    <span class="pl-toggle-icon">{open ? '−' : '↓'}</span>
    pre-cache engines
  </button>

  {#if open}
    <div class="pl-panel">
      <p class="pl-hint mono">
        Download heavy engines now so tools open instantly — everything stays in your browser.
      </p>

      <div class="pl-preset-row">
        {#each PRESETS as preset (preset.id)}
          {@const allReady = preset.engines.every((id) => isReady(statuses[id]))}
          <button
            class="pl-preset mono"
            class:all-ready={allReady}
            disabled={anyLoading || allReady}
            onclick={() => downloadPreset(preset)}
          >
            <span class="pl-preset-label">{preset.label}</span>
            <span class="pl-preset-desc">{allReady ? '✓ cached' : preset.desc}</span>
          </button>
        {/each}
      </div>

      <div class="pl-engines">
        {#each ENGINES as eng (eng.id)}
          {@const s = statuses[eng.id]}
          <div class="pl-engine" class:ready={isReady(s)}>
            <div class="pl-engine-info">
              <span class="pl-engine-label mono">{eng.label}</span>
              <span class="pl-engine-desc">{eng.desc}</span>
              <span class="pl-engine-size mono">{eng.approxMB}</span>
            </div>
            {#if s === 'loading'}
              <div class="pl-bar">
                <div class="pl-bar-fill" style="width:{Math.round((progress[eng.id] ?? 0) * 100)}%"></div>
              </div>
            {:else}
              <button
                class="pl-eng-btn mono"
                class:ready={isReady(s)}
                disabled={s === 'checking' || isReady(s)}
                onclick={() => downloadEngine(eng)}
              >
                {statusLabel(s)}
              </button>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .pl-wrap {
    border-top: 1px solid var(--divider);
  }

  .pl-toggle {
    appearance: none;
    background: none;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    font-size: 11px;
    letter-spacing: 0.06em;
    color: var(--muted);
    transition: color 110ms;
  }
  .pl-toggle:hover,
  .pl-toggle.active {
    color: var(--ink);
  }
  .pl-toggle-icon {
    font-size: 13px;
    line-height: 1;
    width: 14px;
    text-align: center;
  }

  .pl-panel {
    padding: 0 0 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .pl-hint {
    font-size: 11px;
    color: var(--muted);
    line-height: 1.5;
  }

  .pl-preset-row {
    display: flex;
    gap: 0;
    border: var(--border);
  }

  .pl-preset {
    flex: 1;
    appearance: none;
    background: var(--surface);
    border: none;
    border-right: var(--border);
    cursor: pointer;
    text-align: left;
    padding: 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    transition:
      background 110ms,
      color 110ms;
  }
  .pl-preset:last-child {
    border-right: none;
  }
  .pl-preset:hover:not(:disabled) {
    background: var(--ink);
    color: var(--cream);
  }
  .pl-preset:hover:not(:disabled) .pl-preset-desc {
    color: var(--cream);
  }
  .pl-preset:disabled {
    cursor: default;
  }
  .pl-preset.all-ready {
    background: #f0f5f0;
    color: var(--ink);
  }
  .pl-preset-label {
    font-size: 12px;
    letter-spacing: 0.06em;
  }
  .pl-preset-desc {
    font-size: 10px;
    color: var(--muted);
    letter-spacing: 0.03em;
  }
  .pl-preset.all-ready .pl-preset-desc {
    color: var(--state-shipped);
  }

  .pl-engines {
    display: flex;
    flex-direction: column;
    border: var(--border);
  }

  .pl-engine {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--divider);
    background: var(--surface);
    transition: background 110ms;
  }
  .pl-engine:last-child {
    border-bottom: none;
  }
  .pl-engine.ready {
    background: #f8faf8;
  }

  .pl-engine-info {
    flex: 1;
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
  }
  .pl-engine-label {
    font-size: 11px;
    letter-spacing: 0.08em;
    flex-shrink: 0;
  }
  .pl-engine-desc {
    font-size: 12px;
    font-weight: 300;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pl-engine-size {
    font-size: 10px;
    color: var(--muted);
    flex-shrink: 0;
    margin-left: auto;
  }

  .pl-bar {
    width: 80px;
    flex-shrink: 0;
    height: 4px;
    background: var(--divider);
    border: 1px solid var(--ink);
  }
  .pl-bar-fill {
    height: 100%;
    background: var(--ink);
    transition: width 80ms ease;
  }

  .pl-eng-btn {
    flex-shrink: 0;
    appearance: none;
    cursor: pointer;
    border: 1px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    font-size: 10px;
    letter-spacing: 0.06em;
    padding: 5px 10px;
    transition:
      background 110ms,
      color 110ms;
  }
  .pl-eng-btn:hover:not(:disabled) {
    background: var(--ink);
    color: var(--cream);
  }
  .pl-eng-btn:disabled {
    cursor: default;
  }
  .pl-eng-btn.ready {
    border-color: var(--state-shipped);
    color: var(--state-shipped);
    background: transparent;
  }

  @media (max-width: 640px) {
    .pl-preset-row {
      flex-direction: column;
    }
    .pl-preset {
      border-right: none;
      border-bottom: var(--border);
    }
    .pl-preset:last-child {
      border-bottom: none;
    }
    .pl-engine-desc {
      display: none;
    }
  }
</style>
