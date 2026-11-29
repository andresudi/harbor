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
    // Several headless WebKit pages drawing the island at once starve each other of the GPU
    // and miss the 5 s load wait; one at a time they all load in well under a second.
    { name: 'iphone', use: { ...devices['iPhone 13'] }, testMatch: /island.*\.spec\.js/, workers: 1 },
    { name: 'desktop', use: { ...gpu, viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...gpu, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
