<script lang="ts">
  import type { ToolUIProps } from '../types';
  import type QRCodeType from 'qrcode';
  import { decodeBitmap } from '../_shared/canvas';
  import { download } from '$lib/utils/download';

  let { spec }: ToolUIProps = $props();

  type Ecc = 'L' | 'M' | 'Q' | 'H';
  type DotStyle = 'square' | 'rounded' | 'dots';
  type EyeStyle = 'square' | 'rounded' | 'circle';
  const MAX_LOGO = 0.25; // logo never covers more than 25% - keeps it scannable

  // A clear rectangle in mask space whose modules are skipped (the logo quiet zone).
  type Excl = { x: number; y: number; w: number; h: number };

  // The three finder patterns sit in the top-left / top-right / bottom-left 7×7 corners.
  function isEye(r: number, c: number, count: number): boolean {
    return (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);
  }

  // Paint the module matrix as an alpha mask (black on transparent) so the fg fill /
  // gradient can be composited through it. Data dots and finder eyes get their shapes.
  function paintMask(
    octx: CanvasRenderingContext2D,
    m: { size: number; data: Uint8Array },
    px: number,
    margin: number,
    dot: DotStyle,
    eye: EyeStyle,
    excl: Excl | null
  ) {
    const count = m.size;
    octx.fillStyle = '#000';
    octx.beginPath();
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!m.data[r * count + c]) continue;
        if (isEye(r, c, count)) continue; // eyes drawn separately below
        const x = (margin + c) * px;
        const y = (margin + r) * px;
        if (excl) {
          const mx = x + px / 2;
          const my = y + px / 2;
          if (mx >= excl.x && mx <= excl.x + excl.w && my >= excl.y && my <= excl.y + excl.h)
            continue;
        }
        if (dot === 'dots') {
          octx.moveTo(x + px * 0.96, y + px / 2);
          octx.arc(x + px / 2, y + px / 2, px * 0.46, 0, 2 * Math.PI);
        } else if (dot === 'rounded') {
          octx.roundRect(x, y, px, px, px * 0.34);
        } else {
          octx.rect(x, y, px, px);
        }
      }
    }
    octx.fill();

    const eyes: [number, number][] = [
      [0, 0],
      [0, count - 7],
      [count - 7, 0]
    ];
    for (const [er, ec] of eyes) paintEye(octx, (margin + ec) * px, (margin + er) * px, px, eye);
  }

  // A finder eye = a 1-module-thick outer ring + a 3×3 centre dot, both shaped by `eye`.
  function paintEye(
    octx: CanvasRenderingContext2D,
    x: number,
    y: number,
    px: number,
    eye: EyeStyle
  ) {
    const s = 7 * px;
    octx.fillStyle = '#000';
    if (eye === 'circle') {
      octx.strokeStyle = '#000';
      octx.lineWidth = px;
      octx.beginPath();
      octx.arc(x + s / 2, y + s / 2, s / 2 - px / 2, 0, 2 * Math.PI);
      octx.stroke();
      octx.beginPath();
      octx.arc(x + s / 2, y + s / 2, 1.5 * px, 0, 2 * Math.PI);
      octx.fill();
    } else {
      const r = eye === 'rounded' ? px * 1.75 : 0;
      octx.beginPath();
      octx.roundRect(x, y, s, s, r);
      octx.roundRect(x + px, y + px, s - 2 * px, s - 2 * px, Math.max(0, r - px));
      octx.fill('evenodd');
      octx.beginPath();
      octx.roundRect(x + 2 * px, y + 2 * px, 3 * px, 3 * px, eye === 'rounded' ? px * 0.9 : 0);
      octx.fill();
    }
  }

  // SVG path `d` for a rounded rectangle (r clamped to half-extent). r=w/2 → a circle.
  function rrPath(x: number, y: number, w: number, h: number, r: number): string {
    r = Math.min(r, w / 2, h / 2);
    const f = (n: number) => +n.toFixed(3);
    return (
      `M${f(x + r)},${f(y)}h${f(w - 2 * r)}a${f(r)},${f(r)} 0 0 1 ${f(r)},${f(r)}` +
      `v${f(h - 2 * r)}a${f(r)},${f(r)} 0 0 1 ${f(-r)},${f(r)}h${f(-(w - 2 * r))}` +
      `a${f(r)},${f(r)} 0 0 1 ${f(-r)},${f(-r)}v${f(-(h - 2 * r))}a${f(r)},${f(r)} 0 0 1 ${f(r)},${f(-r)}z`
    );
  }

  // SVG for one finder eye (7×7 module block at x,y): evenodd ring + centre dot.
  function svgEye(x: number, y: number, eye: EyeStyle): string {
    const outerR = eye === 'circle' ? 3.5 : eye === 'rounded' ? 1.75 : 0;
    const innerR = Math.max(0, outerR - 1);
    const centerR = eye === 'circle' ? 1.5 : eye === 'rounded' ? 0.9 : 0;
    return (
      `<path fill-rule="evenodd" d="${rrPath(x, y, 7, 7, outerR)} ${rrPath(x + 1, y + 1, 5, 5, innerR)}"/>` +
      `<path d="${rrPath(x + 2, y + 2, 3, 3, centerR)}"/>`
    );
  }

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
  // Module styling: data-dot shape + finder-eye (the three big corner squares) shape.
  let dotStyle = $state<DotStyle>('square');
  let eyeStyle = $state<EyeStyle>('square');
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
      dot: dotStyle,
      eye: eyeStyle,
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
    dot: DotStyle;
    eye: EyeStyle;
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
      // 1. Read the raw module matrix and paint it to an offscreen alpha mask with
      //    the chosen dot/eye shapes (black on transparent → fill via composite).
      const m = QR.create(o.text, { errorCorrectionLevel: o.ecc }).modules as {
        size: number;
        data: Uint8Array;
      };
      const dim = m.size + o.margin * 2;
      const px = o.size / dim;

      // Logo geometry + the quiet-zone rectangle whose modules we skip, so the
      // logo island reads cleanly instead of colliding with half-drawn modules.
      let logoGeom: { lw: number; lh: number; lpad: number } | null = null;
      let excl: Excl | null = null;
      if (logoBitmap) {
        const box = o.size * o.scale;
        const sc = Math.min(box / logoBitmap.width, box / logoBitmap.height);
        const lw = logoBitmap.width * sc;
        const lh = logoBitmap.height * sc;
        const lpad = box * 0.12;
        logoGeom = { lw, lh, lpad };
        const half = (gap: number) => ({
          x: o.size / 2 - lw / 2 - gap,
          y: o.size / 2 - lh / 2 - gap,
          w: lw + gap * 2,
          h: lh + gap * 2
        });
        excl = half(o.backdrop ? lpad + px * 0.5 : px * 0.3);
      }

      const off = document.createElement('canvas');
      off.width = o.size;
      off.height = o.size;
      paintMask(off.getContext('2d')!, m, px, o.margin, o.dot, o.eye, excl);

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

      // 4. Centre logo. The backdrop hugs the logo's actual (aspect-fitted) size,
      //    and the logo is clipped to a rounded rect so its edges read smoothly.
      if (logoBitmap && logoGeom) {
        const { lw, lh, lpad } = logoGeom;
        const cx = pad + o.size / 2;
        const cy = pad + o.size / 2;
        if (o.backdrop) {
          ctx.fillStyle = o.transparent ? '#ffffff' : o.bg;
          ctx.beginPath();
          ctx.roundRect(cx - lw / 2 - lpad, cy - lh / 2 - lpad, lw + lpad * 2, lh + lpad * 2, lpad);
          ctx.fill();
        }
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2, cy - lh / 2, lw, lh, Math.min(lw, lh) * 0.12);
        ctx.clip();
        ctx.drawImage(logoBitmap, cx - lw / 2, cy - lh / 2, lw, lh);
        ctx.restore();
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
      flash('Copy not supported - use download');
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

  // Build the SVG from the same matrix + shapes as the canvas, so the download
  // matches the live preview (custom dots/eyes, logo backdrop + clip, frame).
  async function buildSvg(): Promise<string> {
    if (!QR) return '';
    const m = QR.create(text.trim(), { errorCorrectionLevel: effEcc }).modules as {
      size: number;
      data: Uint8Array;
    };
    const count = m.size;
    const dim = count + margin * 2;
    const fillColor = useGradient ? 'url(#qrg)' : fg;

    // Logo geometry (in module units) + the quiet-zone rect (skipped modules).
    let logoSvg = '';
    let excl: Excl | null = null;
    if (logoFile) {
      const box = dim * Math.min(MAX_LOGO, logoScale);
      let lw = box;
      let lh = box;
      if (logoBitmap) {
        const sc = Math.min(box / logoBitmap.width, box / logoBitmap.height);
        lw = logoBitmap.width * sc;
        lh = logoBitmap.height * sc;
      }
      const lpad = box * 0.12;
      const lx = dim / 2 - lw / 2;
      const ly = dim / 2 - lh / 2;
      const gap = logoBackdrop ? lpad + 0.5 : 0.3;
      excl = { x: lx - gap, y: ly - gap, w: lw + gap * 2, h: lh + gap * 2 };
      const dataUrl = await fileToDataUrl(logoFile);
      const backdrop = logoBackdrop
        ? `<path d="${rrPath(lx - lpad, ly - lpad, lw + lpad * 2, lh + lpad * 2, lpad)}" fill="${transparent ? '#ffffff' : bg}"/>`
        : '';
      logoSvg =
        backdrop +
        `<clipPath id="qrlogoclip"><path d="${rrPath(lx, ly, lw, lh, Math.min(lw, lh) * 0.12)}"/></clipPath>` +
        `<image x="${lx}" y="${ly}" width="${lw}" height="${lh}" href="${dataUrl}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qrlogoclip)"/>`;
    }

    let shapes = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!m.data[r * count + c]) continue;
        if (isEye(r, c, count)) continue;
        const x = margin + c;
        const y = margin + r;
        if (excl) {
          const mx = x + 0.5;
          const my = y + 0.5;
          if (mx >= excl.x && mx <= excl.x + excl.w && my >= excl.y && my <= excl.y + excl.h)
            continue;
        }
        if (dotStyle === 'dots') shapes += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.46"/>`;
        else if (dotStyle === 'rounded') shapes += `<path d="${rrPath(x, y, 1, 1, 0.34)}"/>`;
        else shapes += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
      }
    }
    const eyes: [number, number][] = [
      [0, 0],
      [0, count - 7],
      [count - 7, 0]
    ];
    for (const [er, ec] of eyes) shapes += svgEye(margin + ec, margin + er, eyeStyle);

    // userSpaceOnUse so the gradient spans the whole code (matches the canvas).
    const defs = useGradient
      ? `<defs><linearGradient id="qrg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${dim}" y2="${dim}"><stop offset="0" stop-color="${gradFrom}"/><stop offset="1" stop-color="${gradTo}"/></linearGradient></defs>`
      : '';
    const bgRect = transparent ? '' : `<rect width="${dim}" height="${dim}" fill="${bg}"/>`;
    let svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim * 8}" height="${dim * 8}">` +
      `${defs}${bgRect}<g fill="${fillColor}">${shapes}</g>${logoSvg}</svg>`;

    if (frameOn) {
      const fp = dim * 0.08;
      const t = dim + fp * 2;
      const inner = svg.replace(/<svg[^>]*>/, '').replace('</svg>', '');
      svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" width="${t * 8}" height="${t * 8}">` +
        `<rect width="${t}" height="${t}" fill="${frameColor}"/>` +
        `<rect x="${fp}" y="${fp}" width="${dim}" height="${dim}" fill="${bg}"/>` +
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
        <div class="ctrl-label">Module shape<span class="ctrl-hint mono">data dots</span></div>
        <div class="ctrl-field">
          <div class="qr-seg">
            {#each [['square', 'Square'], ['rounded', 'Rounded'], ['dots', 'Dots']] as [v, l] (v)}
              <button
                type="button"
                class="qr-seg-btn"
                class:on={dotStyle === v}
                onclick={() => (dotStyle = v as DotStyle)}>{l}</button
              >
            {/each}
          </div>
        </div>
      </div>

      <div class="ctrl-row">
        <div class="ctrl-label">Corner eyes<span class="ctrl-hint mono">finder squares</span></div>
        <div class="ctrl-field">
          <div class="qr-seg">
            {#each [['square', 'Square'], ['rounded', 'Rounded'], ['circle', 'Circle']] as [v, l] (v)}
              <button
                type="button"
                class="qr-seg-btn"
                class:on={eyeStyle === v}
                onclick={() => (eyeStyle = v as EyeStyle)}>{l}</button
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
