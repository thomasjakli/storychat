import { defineConfig } from '@playwright/test';
const baseURL = `http://127.0.0.1:${process.env.STORYCHAT_PREVIEW_PORT || 8808}`;
export default defineConfig({
  testDir: './browser-tests',
  workers: 1,
  timeout: 30000,
  outputDir: './data/browser-tests',
  reporter: 'list',
  use: {
    baseURL,
    headless: true,
    launchOptions:
      process.platform === 'win32'
        ? { executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' }
        : {},
  },
  webServer: {
    command: `"${process.execPath}" scripts/preview-modernization.mjs`,
    url: `${baseURL}/health`,
    reuseExistingServer: !process.env.CI,
  },
});
