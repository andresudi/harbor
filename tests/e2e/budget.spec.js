// The webServer has already built dist/. What a visitor waits for before sailing is the budget;
// the exhibits load after the harbor is on screen and have their own, smaller cap.
import { test, expect } from '@playwright/test';
import { bundleSets, gzipKB } from './bundle.js';

test('the JavaScript a visitor waits for before sailing stays within 250 kB gzipped', () => {
  const { startup, exhibits } = bundleSets();
  expect(exhibits.size).toBeGreaterThanOrEqual(6);
  for (const file of exhibits) expect(startup.has(file), file).toBe(false);
  expect(gzipKB(startup)).toBeLessThanOrEqual(250);
});

// 41.73 kB after the exhibit polish: each file compresses on its own, so more than as part of
// the world did. The cap covers only the background download, not the wait before sailing.
test('the exhibits, loaded after the harbor, stay within 55 kB gzipped together', () => {
  expect(gzipKB(bundleSets().exhibits)).toBeLessThanOrEqual(55);
});

test('every JavaScript file is counted as start-up or as an exhibit', () => {
  const { startup, exhibits, all } = bundleSets();
  for (const file of all) expect(startup.has(file) || exhibits.has(file), file).toBe(true);
});
