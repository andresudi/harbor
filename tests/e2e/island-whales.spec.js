// Cross-browser checks and visual craft captures for Feature 1: Whale Family.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('whale family renders cleanly within triangle and draw-call budgets with zero console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await setSail(page, '?quality=high');
  await advance(page, 100);
  const s = await snap(page);
  expect(s.whales).toMatchObject({ state: 'idle', armed: true, dives: 0 });
  expect(s.whales.spoutScale).toBeGreaterThan(0.4);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('sailing close triggers one staggered dive and re-arms after leaving', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await snap(page)).whales).toMatchObject({ state: 'idle', armed: true, dives: 0 });

  // Jump within trigger radius of mother (-23.5, 17.5) -> triggers dive #1.
  expect(await page.evaluate(() => window.placeBoat(-15, 17.5))).toBe(true);
  await advance(page, 1300);
  const diving = await snap(page);
  expect(diving.whales.dives).toBe(1);
  expect(diving.whales.state).toBe('diving');
  expect(diving.whales.motherY).toBeLessThan(-0.5);

  // Finish the dive while still inside re-arm radius: returns to idle, stays disarmed.
  await advance(page, 4600);
  const settled = await snap(page);
  expect(settled.whales).toMatchObject({ state: 'idle', armed: false, dives: 1 });

  // Sail away beyond WHALE_REARM_RADIUS (20 u) -> re-arms; returning triggers dive #2.
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  await advance(page, 200);
  expect((await snap(page)).whales.armed).toBe(true);

  expect(await page.evaluate(() => window.placeBoat(-15, 17.5))).toBe(true);
  await advance(page, 300);
  expect((await snap(page)).whales).toMatchObject({ state: 'diving', dives: 2 });
});

test('reduced motion keeps the whale family surfaced and still when approached', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-15, 17.5))).toBe(true);
  await advance(page, 1500);
  const s = await snap(page);
  expect(s.whales).toMatchObject({ state: 'idle', dives: 0, motherY: 0 });
  expect(s.whales.spoutScale).toBeGreaterThan(0.5);
});

test('captures desktop and mobile visual craft shots of the whale pod', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  await setSail(page, '?quality=high');
  await page.evaluate(() => document.activeElement?.blur());

  // 1. Offshore wide composition matching offshore-master-target.jpg (pod ahead of SW shoal).
  expect(await page.evaluate(() => window.placeBoat(0, 31))).toBe(true);
  await advance(page, 400);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/whales-offshore-${info.project.name}.png`, animations: 'disabled' });

  // 2. Close-up framing right beside the pod (park just outside 12u trigger so spout & faces stay surfaced!).
  expect(await page.evaluate(() => window.placeBoat(-19, 30.5))).toBe(true);
  await advance(page, 200);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/whales-closeup-${info.project.name}.png`, animations: 'disabled' });

  // 3. Mid-dive moment showing staggered arch & expanding concentric rings.
  expect(await page.evaluate(() => window.placeBoat(-16, 23))).toBe(true);
  await advance(page, 1300);
  await page.evaluate(() => document.activeElement?.blur());
  await page.screenshot({ path: `artifacts/whales-dive-${info.project.name}.png`, animations: 'disabled' });
});
