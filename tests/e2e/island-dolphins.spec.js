// Cross-browser checks and visual craft captures for Feature: Dolphin Pod.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('dolphin pod renders cleanly within triangle and draw-call budgets with zero console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await setSail(page, '?quality=high');
  await advance(page, 100);
  const s = await snap(page);
  expect(s.dolphins).toMatchObject({ state: 'idle', armed: true, leaps: 0, bellLeaps: 0, count: 3 });
  expect(s.dolphins.peakY).toBeGreaterThan(0.8);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('approaching triggers one sync leap with re-arm, Ring bell triggers a bonus leap, and sailing over ducks dolphins underwater', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await snap(page)).dolphins).toMatchObject({ state: 'idle', armed: true, leaps: 0, bellLeaps: 0 });

  // Jump within 15 u trigger radius of (49.5, 13.5) -> triggers celebratory sync leap #1.
  expect(await page.evaluate(() => window.placeBoat(39, 13.5))).toBe(true);
  await advance(page, 950);
  const leaping = await snap(page);
  expect(leaping.dolphins.state).toBe('sync');
  expect(leaping.dolphins.leaps).toBe(1);
  expect(leaping.dolphins.peakY).toBeGreaterThan(2.2);

  // Finish sync while still inside 22 u re-arm radius: returns to idle, stays disarmed.
  await advance(page, 2100);
  const settled = await snap(page);
  expect(settled.dolphins).toMatchObject({ state: 'idle', armed: false, leaps: 1, bellLeaps: 0 });

  // Ring bell within 22 u (at 17.5 u west) while proximity is disarmed: triggers bonus sync leap!
  expect(await page.evaluate(() => window.placeBoat(32, 13.5))).toBe(true);
  await page.getByRole('button', { name: 'Ring bell' }).click();
  await advance(page, 950);
  const bellLeap = await snap(page);
  expect(bellLeap.dolphins.state).toBe('sync');
  expect(bellLeap.dolphins.bellLeaps).toBe(1);
  expect(bellLeap.dolphins.leaps).toBe(2);
  expect(bellLeap.dolphins.peakY).toBeGreaterThan(2.2);

  // Let bell leap settle, sail outside 22 u -> re-arms.
  await advance(page, 2100);
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  await advance(page, 150);
  expect((await snap(page)).dolphins.armed).toBe(true);

  // Park at the pod center (49.5, 13.5), within <= 5.5 u of the inner oval, and verify hull avoidance ducks dolphins under water.
  expect(await page.evaluate(() => window.placeBoat(49.5, 13.5))).toBe(true);
  await advance(page, 500);
  expect((await snap(page)).dolphins.minY).toBeLessThan(-1.5);
});

test('reduced motion holds all three dolphins in a static arch and ignores approach and bell', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(39, 12))).toBe(true);
  await page.getByRole('button', { name: 'Ring bell' }).click();
  await advance(page, 1500);
  const s = await snap(page);
  expect(s.dolphins).toMatchObject({ state: 'idle', leaps: 0, bellLeaps: 0, count: 3 });
  expect(s.dolphins.peakY).toBeGreaterThan(1.5);
  expect(s.dolphins.minY).toBeGreaterThan(0.8);
});

test('captures desktop and mobile visual craft shots of the dolphin pod', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  await setSail(page, '?quality=high');
  await page.evaluate(() => document.activeElement?.blur());

  // 1. Wide offshore panorama matching Andre's live screenshot & Opsi 1 reference.
  expect(await page.evaluate(() => window.placeBoat(0, 52))).toBe(true);
  await advance(page, 300);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/dolphins-wide-${info.project.name}.png`, animations: 'disabled' });

  // 2. Centered close-up parked 20 u south (outside 15 u proximity trigger, inside 22 u bell radius).
  expect(await page.evaluate(() => window.placeBoat(49.5, 33.5))).toBe(true);
  await advance(page, 250);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/dolphins-closeup-${info.project.name}.png`, animations: 'disabled' });

  // 3. Synchronized triad celebratory leap triggered by Ring bell right in front of the boat!
  await page.getByRole('button', { name: 'Ring bell' }).click();
  await advance(page, 1050);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/dolphins-sync-${info.project.name}.png`, animations: 'disabled' });
});
