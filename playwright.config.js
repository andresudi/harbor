import { defineConfig, devices } from '@playwright/test';

// Headless Chromium draws WebGL on the CPU (SwiftShader) unless told otherwise: the island
// then runs at 2-5 fps and every load outlasts the test timeouts. On a Mac, use its GPU.
const gpu = process.platform === 'darwin'
  ? { launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } }
  : {};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'line',
  use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium' },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
  },
  projects: [
    // The device descriptor only names WebKit as its default; the top-level browserName wins
    // unless the project sets it again.
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'webkit' }, testMatch: /(island|stage2|water).*\.spec\.js/ },
    { name: 'desktop', use: { ...gpu, viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...gpu, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
