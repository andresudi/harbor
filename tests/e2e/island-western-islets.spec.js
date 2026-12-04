import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('western flying fish leap once per approach', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await snap(page)).flyingFish).toBe(0);

  const approach = async () => {
    expect(await page.evaluate(() => window.placeBoat(-73, 8))).toBe(true);
    await advance(page, 600);
    expect((await snap(page)).flyingFish).toBe(2);
  };
  await approach();
  await advance(page, 2400);
  expect((await snap(page)).flyingFish).toBe(0);
  await advance(page, 600);
  expect((await snap(page)).flyingFish).toBe(0);

  expect(await page.evaluate(() => window.placeBoat(-54, 12))).toBe(true);
  await advance(page, 100);
  await approach();
});

test('flying fish stay hidden with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-73, 8))).toBe(true);
  await advance(page, 600);
  expect((await snap(page)).flyingFish).toBe(0);
});
