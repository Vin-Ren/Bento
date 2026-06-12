import { test, expect } from '@playwright/test';

test.describe('QR generator (bespoke text-in tool)', () => {
  test('renders a live preview and downloads a PNG', async ({ page }) => {
    await page.goto('/t/qr-generate');
    await expect(page.getByRole('heading', { name: 'QR Code' })).toBeVisible();

    const canvas = page.locator('canvas.qr-canvas');
    await expect(canvas).toBeVisible();

    await page.locator('textarea.qr-text').fill('https://bento.vinren.id');

    // toCanvas() sizes the canvas to the chosen export size - proof it rendered.
    await expect
      .poll(async () => canvas.evaluate((c: HTMLCanvasElement) => c.width), { timeout: 10_000 })
      .toBe(512);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download image/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('qr.png');
  });

  test('selecting a logo forces error-correction H', async ({ page }) => {
    await page.goto('/t/qr-generate');
    await page.locator('textarea.qr-text').fill('https://example.com');
    // H is normally not active at default M; the L/M/Q buttons disable once a logo
    // is set. We assert the H segment is the active one after enabling a logo by
    // toggling the control via its file input.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
      'base64'
    );
    await page.locator('.qr-logo input[type="file"]').setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: png
    });
    // Scope to the error-correction segmented group (there are now several).
    const eccRow = page.locator('.ctrl-row', { has: page.getByText('Error correction') });
    await expect(eccRow.locator('.qr-seg-btn.on')).toHaveText('H');
  });
});
