import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePng, makeWav } from './fixtures';

// Heavy media tools load a ~32 MB wasm engine (ffmpeg) or encode frame-by-frame
// (gif). Give them room. These tests are the regression guard for the bug where
// the ffmpeg Web Worker was blocked by COEP and load() hung forever.
test.describe.configure({ timeout: 120_000 });

type UploadFile = { name: string; mimeType: string; buffer: Buffer };

/** Upload files, run the tool, and assert a downloadable result (not a hang). */
async function runTool(page: Page, action: RegExp, files: UploadFile[]) {
  await page.locator('input[type="file"]').setInputFiles(files);
  await expect(page.locator('.file-chip')).toBeVisible();
  await page.getByRole('button', { name: action }).first().click();

  const result = page.locator('.result');
  const err = page.locator('.tool-error');
  let shown = false;
  await expect(result.or(err))
    .toBeVisible({ timeout: 100_000 })
    .then(() => (shown = true))
    .catch(() => {});
  if (await err.isVisible().catch(() => false)) {
    throw new Error('Tool errored: ' + (await err.innerText()));
  }
  expect(shown, 'a result appeared (engine did not hang)').toBe(true);
  return result;
}

test('GIF Maker turns images into an animated GIF', async ({ page }) => {
  await page.goto('/t/gif-make');
  await expect(page.getByRole('heading', { name: 'GIF Maker' })).toBeVisible();

  const result = await runTool(page, /Make GIF/, [
    { name: 'a.png', mimeType: 'image/png', buffer: makePng(16, [200, 60, 60, 255]) },
    { name: 'b.png', mimeType: 'image/png', buffer: makePng(16, [60, 200, 120, 255]) }
  ]);
  await expect(result).toContainText('.gif');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download/ }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.gif$/);
});

test('Audio Editor processes a clip through the ffmpeg engine', async ({ page }) => {
  await page.goto('/t/aud-edit');
  await expect(page.getByRole('heading', { name: 'Audio Editor' })).toBeVisible();

  const result = await runTool(page, /Export/, [
    { name: 'tone.wav', mimeType: 'audio/wav', buffer: makeWav() }
  ]);
  // Default format is MP3.
  await expect(result).toContainText('.mp3');
});

// Video needs a real clip; build one with the system ffmpeg if present, else skip.
let clip: Buffer | null = null;
try {
  const dir = mkdtempSync(join(tmpdir(), 'bento-e2e-'));
  const out = join(dir, 'clip.mp4');
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=duration=1:size=128x96:rate=10',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-t',
      '1',
      out
    ],
    { stdio: 'ignore' }
  );
  clip = readFileSync(out);
} catch {
  clip = null;
}

test('Compress Video shrinks a clip with H.264', async ({ page }) => {
  test.skip(!clip, 'system ffmpeg not available to generate a test clip');
  await page.goto('/t/vid-compress');
  await expect(page.getByRole('heading', { name: 'Compress Video' })).toBeVisible();

  const result = await runTool(page, /^Compress$/, [
    { name: 'clip.mp4', mimeType: 'video/mp4', buffer: clip! }
  ]);
  await expect(result).toContainText('.mp4');
});
