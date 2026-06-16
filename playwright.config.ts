import { defineConfig, devices } from '@playwright/test';

// E2E runs against the dev server by default (fast, no build). Set E2E_BASE_URL to
// point at a preview/production build instead.
//
// Browser: Playwright tries to use its bundled headless shell. On systems where
// that isn't supported (e.g. Ubuntu 26.04) set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
// to an installed Chromium/Chrome binary, e.g.:
//   PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/snap/bin/chromium npx playwright test
// or install Google Chrome: https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
const PORT = 5173;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

// Allow overriding the Chromium executable (useful on distros where Playwright's
// bundled shell isn't supported, e.g. Ubuntu 26.04).
// Example: PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/snap/bin/chromium npx playwright test
// The snap Chromium rejects some Playwright internal flags, so we strip the
// incompatible ones when using a custom binary.
const customExe = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const chromiumOverride = customExe
  ? {
      executablePath: customExe,
      // Newer system Chromium builds removed flags that Playwright's patched build exposes.
      ignoreDefaultArgs: ['--disable-field-trial-config', '--edge-skip-compat-layer-relaunch']
    }
  : {};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromiumOverride } }],
  // Don't manage a server when targeting an external base URL.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000
      }
});
