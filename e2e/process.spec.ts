import { test, expect } from '@playwright/test';
import { tinyPng } from './fixtures';

test.describe('processing (client-side, no upload)', () => {
  test('Convert Image produces a downloadable result', async ({ page }) => {
    await page.goto('/t/img-convert');
    await expect(page.getByRole('heading', { name: 'Convert Image' })).toBeVisible();

    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: tinyPng() });
    await expect(page.locator('.file-chip')).toBeVisible();

    // Convert to JPG - headless Chromium can't always encode WebP/AVIF (the default).
    await page.getByRole('button', { name: 'JPG', exact: true }).click();
    await page.getByRole('button', { name: 'Convert', exact: true }).click();

    const result = page.locator('.result');
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result).toContainText('ready');
    await expect(page.getByRole('button', { name: /Download/ })).toBeVisible();
  });

  test('Image to PDF accepts an image and yields a PDF result', async ({ page }) => {
    await page.goto('/t/img-to-pdf');
    await expect(page.getByRole('heading', { name: 'Image to PDF' })).toBeVisible();

    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: tinyPng() });

    await page.getByRole('button', { name: 'Build PDF', exact: true }).click();

    const result = page.locator('.result');
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result).toContainText('.pdf');
  });

  test('the actual file download fires', async ({ page }) => {
    await page.goto('/t/img-convert');
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: tinyPng() });
    await page.getByRole('button', { name: 'JPG', exact: true }).click();
    await page.getByRole('button', { name: 'Convert', exact: true }).click();
    await expect(page.locator('.result')).toBeVisible({ timeout: 20_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.(webp|jpg|png|avif)$/);
  });
});
