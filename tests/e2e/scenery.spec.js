import { test, expect } from '@playwright/test';
import { snap, advance, setSail } from './helpers.js';

test('every collider and landmark is drawn', async ({ page }) => {
  await setSail(page);
  const { landmarks } = await snap(page);
  for (const name of ['south-quay', 'west-headland', 'east-headland', 'west-tip', 'east-tip',
    'workshop-islet', 'workshop-pier', 'workshop', 'house', 'bridge', 'ship',
    'buoy-0', 'buoy-6', 'far-island-0', 'far-island-2']) expect(landmarks).toContain(name);
});

test('the ship crosses in front of the bridge', async ({ page }) => {
  await setSail(page);
  const a = (await snap(page)).ship.x;
  await advance(page, 2000);
  const b = (await snap(page)).ship.x; // 4 units/s; the live loop adds a little on top
  expect(b).toBeGreaterThan(a + 7.9);
  expect(b).toBeLessThan(a + 10);
});

test('reduced motion holds the ship still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page);
  await advance(page, 2000);
  expect((await snap(page)).ship.x).toBe(0);
});

test('capture the starting view for review', async ({ page }, testInfo) => {
  await setSail(page);
  await page.screenshot({ path: `artifacts/harbor-${testInfo.project.name}.png` });
});
