import { test, expect, type Page } from '@playwright/test';
import { wideRectPng, makePdf, makeWav } from './fixtures';

// Every routable tool, with the kind of fixture it accepts so we can drive it to
// the controls state (where most overflow lives) without running heavy processing.
const TOOLS: { id: string; fixture?: 'png' | 'pdf' | 'wav' }[] = [
  { id: 'aud-edit', fixture: 'wav' },
  { id: 'gif-make', fixture: 'png' },
  { id: 'img-compress', fixture: 'png' },
  { id: 'img-convert', fixture: 'png' },
  { id: 'img-crop', fixture: 'png' },
  { id: 'img-favicon', fixture: 'png' },
  { id: 'img-removebg', fixture: 'png' },
  { id: 'img-resize', fixture: 'png' },
  { id: 'img-rotate', fixture: 'png' },
  { id: 'img-to-pdf', fixture: 'png' },
  { id: 'ocr', fixture: 'png' },
  { id: 'pdf-compress', fixture: 'pdf' },
  { id: 'pdf-merge', fixture: 'pdf' },
  { id: 'pdf-rotate', fixture: 'pdf' },
  { id: 'pdf-sign', fixture: 'pdf' },
  { id: 'pdf-split', fixture: 'pdf' },
  { id: 'pdf-text', fixture: 'pdf' },
  { id: 'pdf-toimg', fixture: 'pdf' },
  { id: 'pdf-unlock', fixture: 'pdf' },
  { id: 'pdf-watermark', fixture: 'pdf' },
  { id: 'qr-generate' },
  { id: 'svg-to-png' }
];

async function setFixture(page: Page, kind: 'png' | 'pdf' | 'wav') {
  const file =
    kind === 'pdf'
      ? { name: 'doc.pdf', mimeType: 'application/pdf', buffer: makePdf() }
      : kind === 'wav'
        ? { name: 'tone.wav', mimeType: 'audio/wav', buffer: makeWav() }
        : { name: 'rect.png', mimeType: 'image/png', buffer: wideRectPng() };
  await page.locator('input[type="file"]').first().setInputFiles(file);
}

/**
 * Real horizontal overflow = any in-flow content element whose right edge spills
 * past the viewport. Position:fixed/sticky chrome (the bench drawer/tab) is parked
 * off-canvas on purpose and clipped by `html { overflow-x: clip }`, so it's excluded.
 */
async function hasHorizontalOverflow(page: Page): Promise<{ over: boolean; offenders: string[] }> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') continue;
      if (el.closest('.bench-drawer, .bench-tab')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1) {
        const cls = (el.className && typeof el.className === 'string' ? el.className : '')
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .join('.');
        offenders.push(`${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}@${Math.round(r.right)}`);
      }
    }
    return { over: offenders.length > 0, offenders: Array.from(new Set(offenders)).slice(0, 8) };
  });
}

test.describe('mobile - no horizontal overflow (375px)', () => {
  test.use({ viewport: { width: 375, height: 720 } });

  test('launcher fits the viewport', async ({ page }) => {
    await page.goto('/');
    const { over, offenders } = await hasHorizontalOverflow(page);
    expect(over, `launcher overflows: ${offenders.join(', ')}`).toBe(false);
  });

  for (const tool of TOOLS) {
    test(`${tool.id} fits the viewport`, async ({ page }) => {
      await page.goto(`/t/${tool.id}`);
      // Wait for the tool UI (drop zone or bespoke live preview) to mount.
      await page.locator('.dropzone, .qr-grid').first().waitFor({ timeout: 15_000 });

      if (tool.fixture) {
        // setInputFiles works on the hidden input regardless of visibility.
        await setFixture(page, tool.fixture);
        // Controls render synchronously once a file is present.
        await expect(page.locator('.file-chip, .filelist').first()).toBeVisible({
          timeout: 10_000
        });
      }
      // Let any preview thumbnails settle.
      await page.waitForTimeout(400);

      const { over, offenders } = await hasHorizontalOverflow(page);
      expect(over, `${tool.id} overflows: ${offenders.join(', ')}`).toBe(false);
    });
  }
});

test.describe('functional - rotate actually rotates', () => {
  test('Rotate Image swaps dimensions on a 90° turn', async ({ page }) => {
    await page.goto('/t/img-rotate');
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'rect.png', mimeType: 'image/png', buffer: wideRectPng() });
    await expect(page.locator('.file-chip')).toBeVisible();

    // img-rotate is live: default angle 90° auto-runs, turning a 16×8 image into 8×16.
    const result = page.locator('.result');
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result).toContainText('8×16');
  });
});
