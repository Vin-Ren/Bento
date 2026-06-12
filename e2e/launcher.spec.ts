import { test, expect } from '@playwright/test';

test.describe('launcher', () => {
  test('lists tools and has a sensible title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Bento/);
    const cells = page.locator('.cell');
    await expect(cells.first()).toBeVisible();
    expect(await cells.count()).toBeGreaterThan(10);
  });

  test('search filters the grid', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('Search tools').fill('compress');
    await expect(page.locator('.cell', { hasText: 'Compress PDF' })).toBeVisible();
    // A clearly non-matching tool drops out.
    await expect(page.locator('.cell', { hasText: 'Merge PDF' })).toHaveCount(0);
  });

  test('a no-match search shows the empty state', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('Search tools').fill('zzzznotatool');
    await expect(page.locator('.bento-empty')).toBeVisible();
  });

  test('category filter narrows to one type', async ({ page }) => {
    await page.goto('/');
    // toPass re-runs the click until it sticks - guards against the first-click
    // landing before Svelte hydration has wired the chip's handler.
    await expect(async () => {
      await page.getByRole('button', { name: 'image', exact: true }).click();
      await expect(page.locator('.cat-chip.on')).toHaveText('image');
    }).toPass({ timeout: 10_000 });
    await expect(page.locator('.cell', { hasText: 'Convert Image' })).toBeVisible();
    await expect(page.locator('.cell', { hasText: 'Merge PDF' })).toHaveCount(0);
  });

  test('featured tools render a marker', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.cell.featured').first()).toBeVisible();
    await expect(page.locator('.cell-feat').first()).toContainText('featured');
  });
});
