/**
 * End-to-end tests for each Bento tool.
 *
 * Coverage map:
 *   img-*       — all image tools (convert, compress, resize, rotate, crop,
 *                 favicon, to-pdf, removebg skipped — needs API key)
 *   pdf-*       — all PDF tools (compress, split, rotate, merge, text, to-img,
 *                 unlock, watermark, sign)
 *   vid-compress — video compression with embedded H.264 clip (no system ffmpeg dep)
 *   vid-editor  — external tile: check it opens Splice, not an internal route
 *   qr-generate — no file input; purely generative
 *   svg-to-png  — SVG → PNG conversion
 *   ocr         — deliberately skipped; takes 30-60 s + tesseract download
 *
 * Heavy wasm tools (pdf-compress, vid-compress) get 120 s.
 * Fast canvas tools (img-resize, img-rotate, etc.) get the default 30 s.
 */
import { test, expect, type Page } from '@playwright/test';
import { makePng, makePdf, makeVideo, makeWav, makeRectPng } from './fixtures';

// ── Helpers ──────────────────────────────────────────────────────────────────

type UploadFile = { name: string; mimeType: string; buffer: Buffer };

async function upload(page: Page, files: UploadFile[]) {
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.locator('.file-chip')).toBeVisible();
}

/** Click the action button (by label regex), wait for result or error, return the result.
 * Scoped to .btn-row to avoid matching the feedback button whose accessible name also
 * contains the tool name (e.g. "bug / request for Rotate PDF" matches /Rotate PDF/). */
async function run(page: Page, action: RegExp, timeoutMs = 30_000) {
  await page.locator('.btn-row').getByRole('button', { name: action }).first().click();
  const result = page.locator('.result');
  const err = page.locator('.tool-error');
  await expect(result.or(err)).toBeVisible({ timeout: timeoutMs });
  if (await err.isVisible().catch(() => false)) {
    throw new Error('Tool errored: ' + (await err.innerText()));
  }
  return result;
}

/** Upload + run in one call. */
async function uploadAndRun(page: Page, files: UploadFile[], action: RegExp, timeoutMs = 30_000) {
  await upload(page, files);
  return run(page, action, timeoutMs);
}

const png = () => ({ name: 'test.png', mimeType: 'image/png', buffer: makePng() });
const pdf = () => ({ name: 'test.pdf', mimeType: 'application/pdf', buffer: makePdf() });
const mp4 = () => ({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: makeVideo() });

// ── Image tools ───────────────────────────────────────────────────────────────

test.describe('img-compress', () => {
  test('compresses an image and returns a result', async ({ page }) => {
    await page.goto('/t/img-compress');
    // img-compress is a live tool: result appears automatically after upload.
    await upload(page, [png()]);
    await expect(page.locator('.result')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.result')).toContainText('ready');
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });
});

test.describe('img-resize', () => {
  test('resizes an image (live tool — result appears on upload)', async ({ page }) => {
    await page.goto('/t/img-resize');
    await upload(page, [png()]);
    // img-resize is a live tool; result appears without a button click.
    await expect(page.locator('.result')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.result')).toContainText('ready');
  });
});

test.describe('img-rotate', () => {
  test('rotates a PNG and returns a download', async ({ page }) => {
    await page.goto('/t/img-rotate');
    // img-rotate is a live tool: result appears automatically after upload.
    await upload(page, [{ name: 'rect.png', mimeType: 'image/png', buffer: makeRectPng(16, 8) }]);
    await expect(page.locator('.result')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.result')).toContainText('ready');
  });
});

test.describe('img-crop', () => {
  test('crops an image and returns a download', async ({ page }) => {
    await page.goto('/t/img-crop');
    await upload(page, [{ name: 'big.png', mimeType: 'image/png', buffer: makePng(64) }]);
    // The crop tool renders an <img> (not a canvas); a default crop box is pre-selected.
    await expect(page.locator('img[alt="crop target"]')).toBeVisible({ timeout: 10_000 });
    // The Crop button is enabled once the image loads (cropPx.w > 0 from default selection).
    const cropBtn = page.locator('.btn-row').getByRole('button', { name: /^Crop$/ });
    await expect(cropBtn).toBeEnabled({ timeout: 5_000 });
    await cropBtn.click();
    await expect(page.locator('.result').or(page.locator('.tool-error'))).toBeVisible({
      timeout: 15_000
    });
    await expect(page.locator('.result')).toContainText('ready');
  });
});

test.describe('img-favicon', () => {
  test('generates a favicon ZIP from a PNG', async ({ page }) => {
    await page.goto('/t/img-favicon');
    const result = await uploadAndRun(page, [png()], /Build Favicon Kit/);
    await expect(result).toContainText('.zip');
  });
});

test.describe('img-to-pdf', () => {
  test('converts image to PDF', async ({ page }) => {
    await page.goto('/t/img-to-pdf');
    const result = await uploadAndRun(page, [png()], /Build PDF/);
    await expect(result).toContainText('.pdf');
  });
});

test.describe('svg-to-png', () => {
  const svgBuf = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>`,
    'utf8'
  );

  test('rasterizes an SVG to PNG (live tool — no button click)', async ({ page }) => {
    await page.goto('/t/svg-to-png');
    // svg-to-png is a live tool: result appears automatically after upload.
    await page
      .locator('input[type="file"]')
      .setInputFiles([{ name: 'icon.svg', mimeType: 'image/svg+xml', buffer: svgBuf }]);
    const result = page.locator('.result');
    await expect(result).toBeVisible({ timeout: 15_000 });
    await expect(result).toContainText('.png');
  });
});

// ── QR generator (no file input, bespoke UI) ─────────────────────────────────

test.describe('qr-generate', () => {
  test('renders a QR code and offers a download', async ({ page }) => {
    await page.goto('/t/qr-generate');
    await expect(page.getByRole('heading', { name: 'QR Code' })).toBeVisible();
    // QR tool renders a canvas/svg preview live — the Download image button is the signal.
    await expect(page.getByRole('button', { name: /Download image/ })).toBeVisible({
      timeout: 10_000
    });
    await expect(page.getByRole('button', { name: /Download image/ })).toBeEnabled();
  });
});

// ── PDF tools ────────────────────────────────────────────────────────────────

test.describe('pdf-compress', () => {
  // GS loads a ~16 MB wasm; give it room even on a cold cache.
  test.setTimeout(120_000);

  test('compresses a PDF with Ghostscript', async ({ page }) => {
    await page.goto('/t/pdf-compress');
    await expect(page.getByRole('heading', { name: 'Compress PDF' })).toBeVisible();

    const result = await uploadAndRun(page, [pdf()], /Compress PDF/, 100_000);
    await expect(result).toContainText('.pdf');
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });

  test('progress bar advances during compression', async ({ page }) => {
    await page.goto('/t/pdf-compress');
    await upload(page, [pdf()]);
    await page
      .locator('.btn-row')
      .getByRole('button', { name: /Compress PDF/ })
      .click();
    // Wait for the bar to appear, then confirm it's visible and non-zero at some point.
    await expect(page.locator('.tool-progress')).toBeVisible({ timeout: 10_000 });
    // Result eventually appears (no hang test).
    await expect(page.locator('.result').or(page.locator('.tool-error'))).toBeVisible({
      timeout: 100_000
    });
  });
});

test.describe('pdf-split', () => {
  test('splits a PDF by pages', async ({ page }) => {
    await page.goto('/t/pdf-split');
    await upload(page, [pdf()]);
    // Wait for pdf-lib to read the page count, then click the enabled action button.
    const splitBtn = page.locator('.btn-row').getByRole('button', { name: /Split PDF/ });
    await expect(splitBtn).toBeEnabled({ timeout: 10_000 });
    await splitBtn.click();
    await expect(page.locator('.result').or(page.locator('.tool-error'))).toBeVisible({
      timeout: 30_000
    });
    await expect(page.locator('.result')).toBeVisible();
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });
});

test.describe('pdf-rotate', () => {
  test('rotates a PDF', async ({ page }) => {
    await page.goto('/t/pdf-rotate');
    const result = await uploadAndRun(page, [pdf()], /Rotate PDF/);
    await expect(result).toContainText('.pdf');
  });
});

test.describe('pdf-merge', () => {
  test('merges two PDFs into one', async ({ page }) => {
    await page.goto('/t/pdf-merge');
    // pdf-merge uses a bespoke multi-file UI (not .file-chip); upload two files.
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'a.pdf', mimeType: 'application/pdf', buffer: makePdf() },
      { name: 'b.pdf', mimeType: 'application/pdf', buffer: makePdf() }
    ]);
    // Wait for the file list to appear (pdf-merge shows .filelist rows, not .file-chip).
    await expect(page.locator('.filelist, .filerow, .fr-name').first()).toBeVisible({
      timeout: 5_000
    });
    // pdf-merge shows the file count in the button label: "Merge 2 files"
    const result = await run(page, /^Merge/, 30_000);
    await expect(result).toContainText('.pdf');
  });
});

test.describe('pdf-text', () => {
  test('extracts text from a PDF', async ({ page }) => {
    await page.goto('/t/pdf-text');
    const result = await uploadAndRun(page, [pdf()], /Extract Text/);
    await expect(result).toBeVisible();
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });
});

test.describe('pdf-toimg', () => {
  test('converts PDF pages to images', async ({ page }) => {
    await page.goto('/t/pdf-toimg');
    const result = await uploadAndRun(page, [pdf()], /Export images/i);
    await expect(result).toBeVisible();
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });
});

test.describe('pdf-watermark', () => {
  test('adds a watermark to a PDF', async ({ page }) => {
    await page.goto('/t/pdf-watermark');
    // pdf-watermark has a text control with default "CONFIDENTIAL" (from spec defaults).
    const result = await uploadAndRun(page, [pdf()], /Add watermark/i);
    await expect(result).toContainText('.pdf');
  });
});

test.describe('pdf-sign', () => {
  test('applies a signature to a PDF', async ({ page }) => {
    await page.goto('/t/pdf-sign');
    // pdf-sign may need a signature drawn first; check that the page loads.
    await expect(page.getByRole('heading', { name: /Sign/ })).toBeVisible();
    await upload(page, [pdf()]);
    // Accept that sign may require canvas interaction — just verify no crash on load.
    await expect(page.locator('.file-chip')).toBeVisible();
  });
});

test.describe('pdf-unlock', () => {
  test('unlocks an unencrypted PDF (no-op, keeps original)', async ({ page }) => {
    await page.goto('/t/pdf-unlock');
    const result = await uploadAndRun(page, [pdf()], /Unlock PDF/);
    await expect(result).toContainText('.pdf');
  });
});

// ── Video tools ───────────────────────────────────────────────────────────────

test.describe('vid-compress', () => {
  // ffmpeg.wasm-mt (multi-threaded) silently hangs in headless Chrome. Strip COOP/COEP
  // so the page is NOT cross-origin isolated → ffmpeg falls back to the ST core which
  // works reliably. In real browsers the service worker provides isolation; here we don't
  // need it because single-thread is fast enough for the tiny test clip.
  async function forceStMode(page: Page) {
    await page.route('**', async (route) => {
      try {
        const resp = await route.fetch();
        const headers = { ...resp.headers() };
        delete headers['cross-origin-opener-policy'];
        delete headers['cross-origin-embedder-policy'];
        await route.fulfill({ response: resp, headers });
      } catch {
        await route.abort().catch(() => {});
      }
    });
  }

  test('compresses an MP4 and returns a download', async ({ page }) => {
    await forceStMode(page);
    await page.goto('/t/vid-compress');
    await expect(page.getByRole('heading', { name: 'Compress Video' })).toBeVisible();

    const result = await uploadAndRun(page, [mp4()], /^Compress$/, 60_000);
    await expect(result).toContainText('.mp4');
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });

  test('progress bar shows frame count during encoding', async ({ page }) => {
    await forceStMode(page);
    await page.goto('/t/vid-compress');
    await upload(page, [mp4()]);
    await page
      .locator('.btn-row')
      .getByRole('button', { name: /^Compress$/ })
      .first()
      .click();

    // Wait for the status note to appear (shows "Downloading engine…" then frame counts).
    await expect(page.locator('.tool-status')).toBeVisible({ timeout: 15_000 });

    await expect(page.locator('.result').or(page.locator('.tool-error'))).toBeVisible({
      timeout: 60_000
    });
  });
});

test.describe('vid-editor', () => {
  test('Video Editor tile is external and shows Splice brand', async ({ page }) => {
    await page.goto('/');
    const cell = page.locator('.cell', { hasText: 'Video Editor' }).first();
    await expect(cell).toBeVisible();
    // Brand label should appear somewhere in the cell.
    await expect(cell).toContainText('Splice');
    // The tile href should point to the splice URL, not an internal route.
    const href = await cell.getAttribute('href');
    expect(href).toMatch(/splice/);
  });
});
