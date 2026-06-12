<script lang="ts">
  import type { ToolUIProps } from '../types';
  import type QRCodeType from 'qrcode';
  import { decodeBitmap } from '../_shared/canvas';
  import { download } from '$lib/utils/download';

  let { spec }: ToolUIProps = $props();

  type Ecc = 'L' | 'M' | 'Q' | 'H';
  const MAX_LOGO = 0.25; // logo never covers more than 25% — keeps it scannable

  // ── style presets ── each sets the full colour/gradient/frame combo at once.
  interface Preset {
    name: string;
    fg: string;
    bg: string;
    grad?: [string, string];
    frame?: string;
  }
  const PRESETS: Preset[] = [
    { name: 'Bento', fg: '#1a1a1a', bg: '#f4f2ee' },
    { name: 'Classic', fg: '#000000', bg: '#ffffff' },
    { name: 'Midnight', fg: '#e8e8e8', bg: '#15171c' },
    { name: 'Sunset', fg: '#e52e71', bg: '#ffffff', grad: ['#ff8a00', '#e52e71'] },
    { name: 'Ocean', fg: '#1a3fb0', bg: '#ffffff', grad: ['#13b0a5', '#1a3fb0'] },
    { name: 'Framed', fg: '#1a1a1a', bg: '#ffffff', frame: '#1a1a1a' }
  ];

  // ── editable state (defaults to the site palette) ──
  let text = $state('https://');
  let ecc = $state<Ecc>('M');
  let fg = $state('#1a1a1a');
  let bg = $state('#f4f2ee');
  let transparent = $state(false);
  let useGradient = $state(false);
  let gradFrom = $state('#ff8a00');
  let gradTo = $state('#e52e71');
  let frameOn = $state(false);
  let frameColor = $state('#1a1a1a');
  let size = $state(512);
  let margin = $state(2);
  let logoFile = $state<File | null>(null);
  let logoScale = $state(0.2);
  // Opaque quiet-zone behind the logo. Off → the logo's own transparency shows the
  // modules through (good for cut-out / transparent-PNG logos).
  let logoBackdrop = $state(true);

  // ── runtime ──
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let error = $state<string | null>(null);
  let toast = $state<string | null>(null);
  let QR: typeof QRCodeType | null = $state(null);
  let logoBitmap = $state<ImageBitmap | null>(null);

  // A logo forces ECC-H so the occluded modules still recover.
  const effEcc = $derived<Ecc>(logoFile ? 'H' : ecc);
  const light = $derived(transparent && !frameOn ? '#00000000' : bg);
  const activePreset = $derived(
    PRESETS.find(
      (p) =>
        p.fg === fg &&
        p.bg === bg &&
        !!p.grad === useGradient &&
        (!p.grad || (p.grad[0] === gradFrom && p.grad[1] === gradTo)) &&
        !!p.frame === frameOn
    )?.name ?? null
  );

  function applyPreset(p: Preset) {
    fg = p.fg;
    bg = p.bg;
    transparent = false;
    useGradient = !!p.grad;
    if (p.grad) {
      gradFrom = p.grad[0];
      gradTo = p.grad[1];
    }
    frameOn = !!p.frame;
    if (p.frame) frameColor = p.frame;
  }

  $effect(() => {
    import('qrcode').then((m) => {
      QR = m.default;
    });
  });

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

  // Re-render on any change. Read every dependency synchronously so the effect
  // tracks them across the async draw.
  $effect(() => {
    const o = {
      text: text.trim(),
      ecc: effEcc,
      fg,
      bg,
      transparent,
      useGradient,
      gradFrom,
      gradTo,
      frameOn,
      frameColor,
      size,
      margin,
      scale: Math.min(MAX_LOGO, logoScale),
      backdrop: logoBackdrop
    };
    void logoBitmap;
    void QR;
    draw(o);
  });

  type DrawOpts = {
    text: string;
    ecc: Ecc;
    fg: string;
    bg: string;
    transparent: boolean;
    useGradient: boolean;
    gradFrom: string;
    gradTo: string;
    frameOn: boolean;
    frameColor: string;
    size: number;
    margin: number;
    scale: number;
    backdrop: boolean;
  };

  async function draw(o: DrawOpts) {
    if (!QR || !canvasEl) return;
    if (!o.text) {
      const ctx = canvasEl.getContext('2d');
      ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
      error = null;
      return;
    }
    try {
      // 1. Render the modules to an offscreen canvas as black-on-transparent (an
      //    alpha mask we can fill with any colour or gradient).
      const off = document.createElement('canvas');
      await QR.toCanvas(off, o.text, {
        errorCorrectionLevel: o.ecc,
        margin: o.margin,
        width: o.size,
        color: { dark: '#000000', light: '#00000000' }
      });

      const pad = o.frameOn ? Math.round(o.size * 0.08) : 0;
      const total = o.size + pad * 2;
      canvasEl.width = total;
      canvasEl.height = total;
      const ctx = canvasEl.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, total, total);

      // 2. Background + frame band.
      if (o.frameOn) {
        ctx.fillStyle = o.frameColor;
        ctx.fillRect(0, 0, total, total);
      }
      if (!o.transparent) {
        ctx.fillStyle = o.bg;
        ctx.fillRect(pad, pad, o.size, o.size);
      }

      // 3. Foreground fill (solid or gradient) masked by the module alpha.
      const fill = document.createElement('canvas');
      fill.width = o.size;
      fill.height = o.size;
      const fctx = fill.getContext('2d')!;
      if (o.useGradient) {
        const g = fctx.createLinearGradient(0, 0, o.size, o.size);
        g.addColorStop(0, o.gradFrom);
        g.addColorStop(1, o.gradTo);
        fctx.fillStyle = g;
      } else {
        fctx.fillStyle = o.fg;
      }
      fctx.fillRect(0, 0, o.size, o.size);
      fctx.globalCompositeOperation = 'destination-in';
      fctx.drawImage(off, 0, 0);
      ctx.drawImage(fill, pad, pad);

      // 4. Centre logo.
      if (logoBitmap) {
        const box = Math.round(o.size * o.scale);
        const lpad = Math.round(box * 0.12);
        const cx = pad + o.size / 2;
        const cy = pad + o.size / 2;
        // Quiet backdrop (skipped when honouring the logo's own transparency).
        if (o.backdrop) {
          ctx.fillStyle = o.transparent ? '#ffffff' : o.bg;
          ctx.beginPath();
          ctx.roundRect(
            cx - box / 2 - lpad,
            cy - box / 2 - lpad,
            box + lpad * 2,
            box + lpad * 2,
            lpad
          );
          ctx.fill();
        }
        const sc = Math.min(box / logoBitmap.width, box / logoBitmap.height);
        const lw = logoBitmap.width * sc;
        const lh = logoBitmap.height * sc;
        ctx.drawImage(logoBitmap, cx - lw / 2, cy - lh / 2, lw, lh);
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

  async function buildSvg(): Promise<string> {
    if (!QR) return '';
    const darkColor = useGradient ? '#000000' : fg;
    let svg = await QR.toString(text.trim(), {
      type: 'svg',
      errorCorrectionLevel: effEcc,
      margin,
      color: { dark: darkColor, light }
    });
    const vb = /viewBox="0 0 (\d+(?:\.\d+)?) /.exec(svg);
    const n = vb ? parseFloat(vb[1]) : 0;

    if (useGradient) {
      const defs = `<defs><linearGradient id="qrg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${gradFrom}"/><stop offset="1" stop-color="${gradTo}"/></linearGradient></defs>`;
      svg = svg.replace(new RegExp(`fill="${darkColor}"`, 'g'), 'fill="url(#qrg)"');
      svg = svg.replace(/(<svg[^>]*>)/, `$1${defs}`);
    }

    if (logoFile && n) {
      const box = n * Math.min(MAX_LOGO, logoScale);
      const x = (n - box) / 2;
      const p = box * 0.12;
      const dataUrl = await fileToDataUrl(logoFile);
      const backdrop = logoBackdrop
        ? `<rect x="${x - p}" y="${x - p}" width="${box + p * 2}" height="${box + p * 2}" rx="${p}" fill="${transparent ? '#ffffff' : bg}"/>`
        : '';
      const overlay =
        backdrop +
        `<image x="${x}" y="${x}" width="${box}" height="${box}" href="${dataUrl}" preserveAspectRatio="xMidYMid meet"/>`;
      svg = svg.replace('</svg>', overlay + '</svg>');
    }

    if (frameOn && n) {
      const fp = n * 0.08;
      const t = n + fp * 2;
      const inner = svg.replace(/<svg[^>]*>/, '').replace('</svg>', '');
      svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" width="${t}" height="${t}">` +
        `<rect width="${t}" height="${t}" fill="${frameColor}"/>` +
        `<rect x="${fp}" y="${fp}" width="${n}" height="${n}" fill="${bg}"/>` +
        `<g transform="translate(${fp} ${fp})">${inner}</g></svg>`;
    }
    return svg;
  }

  async function downloadSvg() {
    if (!QR || !text.trim()) return;
    const svg = await buildSvg();
    if (svg) download(new Blob([svg], { type: 'image/svg+xml' }), 'qr.svg');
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

      <div class="ctrl-row stack">
        <div class="ctrl-label">Preset</div>
        <div class="ctrl-field qr-presets">
          {#each PRESETS as p (p.name)}
            <button
              type="button"
              class="qr-preset"
              class:on={activePreset === p.name}
              onclick={() => applyPreset(p)}
            >
              <span
                class="qr-swatch"
                style="background:{p.grad
                  ? `linear-gradient(135deg, ${p.grad[0]}, ${p.grad[1]})`
                  : p.fg}; outline:2px solid {p.bg}"
              ></span>
              {p.name}
            </button>
          {/each}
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
        <div class="ctrl-label">Foreground</div>
        <div class="ctrl-field qr-colors">
          {#if useGradient}
            <label class="qr-color"
              ><input type="color" bind:value={gradFrom} aria-label="Gradient start" /><span
                class="mono">from</span
              ></label
            >
            <label class="qr-color"
              ><input type="color" bind:value={gradTo} aria-label="Gradient end" /><span
                class="mono">to</span
              ></label
            >
          {:else}
            <label class="qr-color"
              ><input type="color" bind:value={fg} aria-label="Foreground color" /><span
                class="mono">fg</span
              ></label
            >
          {/if}
          <label class="qr-check mono"
            ><input type="checkbox" bind:checked={useGradient} /> gradient</label
          >
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">Background</div>
        <div class="ctrl-field qr-colors">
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
          <label class="qr-check mono"><input type="checkbox" bind:checked={frameOn} /> frame</label
          >
          {#if frameOn}
            <label class="qr-color"
              ><input type="color" bind:value={frameColor} aria-label="Frame color" /></label
            >
          {/if}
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
        <div class="ctrl-label">Center logo<span class="ctrl-hint mono">forces&nbsp;H</span></div>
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
          <div class="ctrl-field qr-logo-size">
            <input
              class="qr-range"
              type="range"
              min="0.1"
              max="0.25"
              step="0.01"
              bind:value={logoScale}
            />
            <label class="qr-check mono"
              ><input type="checkbox" bind:checked={logoBackdrop} /> backdrop</label
            >
          </div>
        </div>
      {/if}
    </div>

    <!-- live preview -->
    <figure class="qr-preview" aria-label={`${spec.name} preview`}>
      <div class="qr-canvas-wrap" class:checker={transparent && !frameOn}>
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
    grid-template-columns: minmax(0, 1fr) minmax(190px, 240px);
    gap: 24px;
    align-items: start;
  }
  .qr-controls {
    display: flex;
    flex-direction: column;
    gap: 15px;
    min-width: 0;
  }
  .qr-controls .ctrl-field {
    min-width: 0;
  }
  .qr-text {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 13px;
  }
  .qr-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .qr-preset {
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--surface);
    border: var(--border);
    color: var(--ink);
    font: inherit;
    font-size: 11px;
    padding: 4px 9px;
    cursor: pointer;
  }
  .qr-preset.on {
    background: var(--ink);
    color: var(--cream);
  }
  .qr-swatch {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    flex: none;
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
    flex-wrap: wrap;
    gap: 12px;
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
  .qr-logo-size {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .qr-logo-size .qr-range {
    flex: 1;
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
    min-width: 0;
    position: sticky;
    top: 16px;
  }
  .qr-canvas-wrap {
    border: var(--border);
    padding: 12px;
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
    display: block;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: auto;
    image-rendering: pixelated;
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
    .qr-preview {
      position: static;
    }
  }
</style>
