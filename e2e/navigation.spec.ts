import { test, expect } from '@playwright/test';

test.describe('navigation & deep links', () => {
  test('clicking a tool opens its work column', async ({ page }) => {
    await page.goto('/');
    await page.locator('.cell', { hasText: 'Merge PDF' }).first().click();
    await expect(page).toHaveURL(/\/t\/pdf-merge\/?$/);
    await expect(page.getByRole('heading', { name: 'Merge PDF' })).toBeVisible();
  });

  // Regression guard for the clean-URL / refresh fix: a tool route must work as a
  // direct deep link, not only via client-side navigation from the launcher.
  test('deep-linking a tool route works', async ({ page }) => {
    await page.goto('/t/img-convert');
    await expect(page.getByRole('heading', { name: 'Convert Image' })).toBeVisible();
  });

  test('deep-linking the feedback route works', async ({ page }) => {
    await page.goto('/feedback');
    await expect(page.getByRole('heading', { name: /Bugs/ })).toBeVisible();
  });

  test('an unknown tool id 404s', async ({ page }) => {
    const res = await page.goto('/t/not-a-real-tool');
    // Prerendered 404 (or SvelteKit error page) - either way, not the tool.
    expect(res?.status()).toBeGreaterThanOrEqual(400);
  });
});
