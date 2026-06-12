<script lang="ts">
  import type { ToolUIProps } from '../types';
  import type QRCodeType from 'qrcode';
  import { decodeBitmap } from '../_shared/canvas';
  import { download } from '$lib/utils/download';

  let { spec }: ToolUIProps = $props();

  type Ecc = 'L' | 'M' | 'Q' | 'H';
  const MAX_LOGO = 0.25; // logo never covers more than 25% — keeps it scannable

  // ── editable state ──
  let text = $state('https://');
  let ecc = $state<Ecc>('M');
  let fg = $state('#111111');
  let bg = $state('#ffffff');
  let transparent = $state(false);
  let size = $state(512);
  let margin = $state(2);
  let logoFile = $state<File | null>(null);
  let logoScale = $state(0.2);

  // ── runtime ──
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let error = $state<string | null>(null);
  let toast = $state<string | null>(null);
  let QR: typeof QRCodeType | null = $state(null);
  let logoBitmap = $state<ImageBitmap | null>(null);

  // With a logo on top, force the highest error correction so the occluded
  // modules can still be recovered by a scanner.
  const effEcc = $derived<Ecc>(logoFile ? 'H' : ecc);
  const light = $derived(transparent ? '#00000000' : bg);

  // Lazy-load the encoder once.
  $effect(() => {
    import('qrcode').then((m) => {
      QR = m.default;
    });
  });

  // Decode the logo (if any) to a bitmap for compositing.
  $effect(() => {
    const f = logoFile;
    if (!f) {
      logoBitmap = null;
      return;
    }
    let cancelled = false;
    decodeBitmap(f)
      .then((b) => {
        if (!cancelled) logoBitmap = b;
      })
      .catch(() => {
        if (!cancelled) error = 'Could not read that logo image.';
      });
    return () => {
      cancelled = true;
    };
  });

  // Re-render the preview whenever anything changes. Read every dependency up
  // front (synchronously) so the effect tracks them across the async draw.
  $effect(() => {
    const o = {
      text: text.trim(),
      ecc: effEcc,
      fg,
      light,
      size,
      margin,
      scale: Math.min(MAX_LOGO, logoScale)
    };
    void logoBitmap;
    void QR;
    draw(o);
  });

  async function draw(o: {
    text: string;
    ecc: Ecc;
    fg: string;
    light: string;
    size: number;
    margin: number;
    scale: number;
  }) {
    if (!QR || !canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!o.text) {
      canvasEl.width = o.size;
      canvasEl.height = o.size;
      ctx?.clearRect(0, 0, o.size, o.size);
      error = null;
      return;
    }
    try {
      await QR.toCanvas(canvasEl, o.text, {
        errorCorrectionLevel: o.ecc,
        margin: o.margin,
        width: o.size,
        color: { dark: o.fg, light: o.light }
      });
      if (logoBitmap && ctx) {
        const s = canvasEl.width;
        const box = Math.round(s * o.scale);
        const pad = Math.round(box * 0.12);
        // Light backing so the logo reads cleanly over dark modules.
        ctx.fillStyle = transparent ? '#ffffff' : bg;
        ctx.beginPath();
        ctx.roundRect((s - box) / 2 - pad, (s - box) / 2 - pad, box + pad * 2, box + pad * 2, pad);
        ctx.fill();
        const scale = Math.min(box / logoBitmap.width, box / logoBitmap.height);
        const lw = logoBitmap.width * scale;
        const lh = logoBitmap.height * scale;
        ctx.drawImage(logoBitmap, (s - lw) / 2, (s - lh) / 2, lw, lh);
      }
      error = null;
    } catch (e) {
      error = e instanceof Error ? e.message : 'Could not generate the QR code.';
    }
  }

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => (toast = null), 1800);
  }

  function pickLogo(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    logoFile = input.files?.[0] ?? null;
    input.value = '';
  }

  function canvasBlob(): Promise<Blob | null> {
    return new Promise((res) => canvasEl?.toBlob((b) => res(b), 'image/png'));
  }

  async function downloadPng() {
    const blob = await canvasBlob();
    if (blob) download(blob, 'qr.png');
  }

  async function copyImage() {
    const blob = await canvasBlob();
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      flash('Copied to clipboard');
    } catch {
      flash('Copy not supported — use download');
    }
  }

  function fileToDataUrl(f: File): Promise<string> {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = () => rej(new Error('read failed'));
      r.readAsDataURL(f);
    });
  }

  async function downloadSvg() {
    if (!QR || !text.trim()) return;
    let svg = await QR.toString(text.trim(), {
      type: 'svg',
      errorCorrectionLevel: effEcc,
      margin,
      color: { dark: fg, light }
    });
    // Embed the logo as a centered <image> so the vector export matches the preview.
    if (logoFile) {
      const m = /viewBox="0 0 (\d+(?:\.\d+)?) /.exec(svg);
      const n = m ? parseFloat(m[1]) : 0;
      if (n) {
        const box = n * Math.min(MAX_LOGO, logoScale);
        const x = (n - box) / 2;
        const pad = box * 0.12;
        const dataUrl = await fileToDataUrl(logoFile);
        const overlay =
          `<rect x="${x - pad}" y="${x - pad}" width="${box + pad * 2}" height="${box + pad * 2}" rx="${pad}" fill="${transparent ? '#ffffff' : bg}"/>` +
          `<image x="${x}" y="${x}" width="${box}" height="${box}" href="${dataUrl}" preserveAspectRatio="xMidYMid meet"/>`;
        svg = svg.replace('</svg>', overlay + '</svg>');
      }
    }
    download(new Blob([svg], { type: 'image/svg+xml' }), 'qr.svg');
  }
</script>

<div class="qr">
  <div class="qr-grid">
    <!-- controls -->
    <div class="ctrl-panel qr-controls">
      <div class="ctrl-row stack">
        <div class="ctrl-label">Link or text</div>
        <div class="ctrl-field">
          <textarea
            class="ctrl-text qr-text"
            rows="2"
            bind:value={text}
            placeholder="https://example.com"
            spellcheck="false"
          ></textarea>
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">
          Error correction<span class="ctrl-hint mono">damage tolerance</span>
        </div>
        <div class="ctrl-field">
          <div class="qr-seg">
            {#each ['L', 'M', 'Q', 'H'] as level (level)}
              <button
                type="button"
                class="qr-seg-btn"
                class:on={effEcc === level}
                disabled={!!logoFile && level !== 'H'}
                onclick={() => (ecc = level as Ecc)}>{level}</button
              >
            {/each}
          </div>
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">Colors</div>
        <div class="ctrl-field qr-colors">
          <label class="qr-color"
            ><input type="color" bind:value={fg} aria-label="Foreground color" /><span class="mono"
              >fg</span
            ></label
          >
          <label class="qr-color" class:dim={transparent}
            ><input
              type="color"
              bind:value={bg}
              disabled={transparent}
              aria-label="Background color"
            /><span class="mono">bg</span></label
          >
          <label class="qr-check mono"
            ><input type="checkbox" bind:checked={transparent} /> transparent</label
          >
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">Size<span class="ctrl-hint mono">{size}px</span></div>
        <div class="ctrl-field">
          <input class="qr-range" type="range" min="128" max="1024" step="64" bind:value={size} />
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">Quiet margin<span class="ctrl-hint mono">{margin}</span></div>
        <div class="ctrl-field">
          <input class="qr-range" type="range" min="0" max="8" step="1" bind:value={margin} />
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">
          Center logo<span class="ctrl-hint mono">forces ECC&nbsp;H</span>
        </div>
        <div class="ctrl-field qr-logo">
          {#if logoFile}
            <span class="qr-logo-name mono">{logoFile.name}</span>
            <button type="button" class="qr-mini mono" onclick={() => (logoFile = null)}
              >remove</button
            >
          {:else}
            <label class="qr-mini mono qr-logo-add"
              >+ add image<input type="file" accept="image/*" hidden onchange={pickLogo} /></label
            >
          {/if}
        </div>
      </div>

      {#if logoFile}
        <div class="ctrl-row">
          <div class="ctrl-label">
            Logo size<span class="ctrl-hint mono">{Math.round(logoScale * 100)}%</span>
          </div>
          <div class="ctrl-field">
            <input
              class="qr-range"
              type="range"
              min="0.1"
              max="0.25"
              step="0.01"
              bind:value={logoScale}
            />
          </div>
        </div>
      {/if}
    </div>

    <!-- live preview -->
    <figure class="qr-preview" aria-label={`${spec.name} preview`}>
      <div class="qr-canvas-wrap" class:checker={transparent}>
        <canvas bind:this={canvasEl} class="qr-canvas"></canvas>
      </div>
      {#if error}
        <figcaption class="qr-err mono">{error}</figcaption>
      {:else}
        <figcaption class="qr-cap mono">{effEcc} · {size}px{logoFile ? ' · logo' : ''}</figcaption>
      {/if}
    </figure>
  </div>

  <div class="btn-row qr-actions">
    <button class="btn btn-primary" onclick={downloadPng} disabled={!!error || !text.trim()}
      >↓ Download image</button
    >
    <button class="btn" onclick={copyImage} disabled={!!error || !text.trim()}>⧉ Copy</button>
    <button class="btn" onclick={downloadSvg} disabled={!!error || !text.trim()}>↓ SVG</button>
    {#if toast}<span class="qr-toast mono">{toast}</span>{/if}
  </div>
</div>

<style>
  .qr-grid {
    display: grid;
    grid-template-columns: 1fr minmax(220px, 280px);
    gap: 26px;
    align-items: start;
  }
  .qr-controls {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .qr-text {
    width: 100%;
    resize: vertical;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 13px;
  }
  .qr-seg {
    display: inline-flex;
    border: var(--border);
  }
  .qr-seg-btn {
    appearance: none;
    background: var(--surface);
    border: none;
    border-right: var(--border);
    color: var(--ink);
    font: inherit;
    font-size: 12px;
    padding: 6px 14px;
    cursor: pointer;
  }
  .qr-seg-btn:last-child {
    border-right: none;
  }
  .qr-seg-btn.on {
    background: var(--ink);
    color: var(--cream);
  }
  .qr-seg-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
  .qr-colors {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .qr-color {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--muted);
  }
  .qr-color.dim {
    opacity: 0.4;
  }
  .qr-color input[type='color'] {
    width: 30px;
    height: 24px;
    padding: 0;
    border: var(--border);
    background: none;
    cursor: pointer;
  }
  .qr-check {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: var(--muted);
    cursor: pointer;
  }
  .qr-range {
    width: 100%;
  }
  .qr-logo {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .qr-logo-name {
    font-size: 11px;
    max-width: 14ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .qr-mini {
    appearance: none;
    background: transparent;
    border: var(--border);
    color: var(--ink);
    font-size: 11px;
    padding: 4px 10px;
    cursor: pointer;
  }
  .qr-preview {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .qr-canvas-wrap {
    border: var(--border);
    padding: 12px;
    display: flex;
    background: var(--surface);
  }
  .qr-canvas-wrap.checker {
    background-image:
      linear-gradient(45deg, #ddd 25%, transparent 25%),
      linear-gradient(-45deg, #ddd 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #ddd 75%),
      linear-gradient(-45deg, transparent 75%, #ddd 75%);
    background-size: 16px 16px;
    background-position:
      0 0,
      0 8px,
      8px -8px,
      -8px 0;
  }
  .qr-canvas {
    width: 100%;
    height: auto;
    image-rendering: pixelated;
    display: block;
  }
  .qr-cap {
    font-size: 11px;
    color: var(--muted);
    text-align: center;
  }
  .qr-err {
    font-size: 11px;
    color: #b4291f;
    text-align: center;
  }
  .qr-actions {
    margin-top: 22px;
    align-items: center;
    gap: 10px;
  }
  .qr-toast {
    font-size: 11px;
    color: var(--muted);
  }
  @media (max-width: 620px) {
    .qr-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
