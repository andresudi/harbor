// tests/e2e/island.spec.js
import { test, expect } from '@playwright/test';
import { snap, advance, setSail, sailToIslandDock } from './helpers.js';

test('?island=1 sails the new island from the bay mouth', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setSail(page, '?island=1');
  const s = await snap(page);
  expect(s.variant).toBe('island');
  expect(s.boat).toMatchObject({ x: 4, z: -4 });
  for (const name of ['terrace-0', 'terrace-1', 'terrace-2', 'terrace-3', 'sea-stack']) expect(s.landmarks).toContain(name);
  expect(s.shadows).toEqual({ enabled: true, autoUpdate: false });
  expect(errors).toEqual([]);
});

test('without the flag the site is the harbor it was', async ({ page }) => {
  await setSail(page);
  expect((await snap(page)).variant).toBe('harbor');
});

test('the back of the bay stops the boat', async ({ page }) => {
  await setSail(page, '?island=1');
  await page.keyboard.down('KeyW');
  await advance(page, 5000);
  await page.keyboard.up('KeyW');
  const { boat } = await snap(page);
  expect(boat.z).toBeGreaterThan(-33);
  expect(boat.z).toBeLessThan(-29);
});

test('the workshop is still a journey on the island', async ({ page }) => {
  await setSail(page, '?island=1');
  await sailToIslandDock(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  expect((await snap(page)).radio).toBe('idle');
  await page.getByRole('button', { name: 'Back to boat' }).click();
  expect(await snap(page)).toMatchObject({ mode: 'sailing', nearDock: true });
});

test('the places, the houses and the arch are built, within budget', async ({ page }) => {
  await setSail(page, '?island=1&quality=low');
  await advance(page, 50);
  const s = await snap(page);
  for (const name of ['workshop', 'house', 'lighthouse', 'gate', 'ampera', 'arch']) expect(s.landmarks).toContain(name);
  expect(s.houses).toBeGreaterThanOrEqual(25);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(s.buildMs).toBeLessThan(1000);
});

test('water, gulls and moored boats move', async ({ page }) => {
  await setSail(page, '?island=1');
  const a = await snap(page);
  await advance(page, 1000);
  const b = await snap(page);
  expect(a.gulls).toBe(14);
  expect(b.waterTime).toBeGreaterThan(a.waterTime);
  expect(b.gullSample).not.toEqual(a.gullSample);
});

test('reduced motion holds the water and the gulls still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?island=1');
  const a = await snap(page);
  await advance(page, 1000);
  const b = await snap(page);
  expect(b.animated).toBe(false);
  expect(b.waterTime).toBe(a.waterTime);
  expect(b.gullSample).toEqual(a.gullSample);
});

test('the island fades where it hides the boat, and only there', async ({ page }) => {
  await setSail(page, '?island=1');
  expect(await page.evaluate(() => window.placeBoat(0, -40))).toBe(false); // land
  expect(await page.evaluate(() => window.placeBoat(2, -82))).toBe(true);  // behind the island
  await advance(page, 600);
  expect((await snap(page)).fading.length).toBeGreaterThan(0);
  await page.evaluate(() => window.placeBoat(4, -4));
  await advance(page, 600);
  expect((await snap(page)).fading).toEqual([]);
});

test('?quality forces the tier and the post-processing with it', async ({ page }) => {
  await setSail(page, '?island=1&quality=low');
  expect(await snap(page)).toMatchObject({ tier: 'low', post: false });
  await setSail(page, '?island=1&quality=high');
  expect(await snap(page)).toMatchObject({ tier: 'high', post: true });
});

test('post-processing follows the canvas through a rotation', async ({ page }) => {
  await setSail(page, '?island=1&quality=high');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => {
    const { postSize } = await snap(page);
    const buffer = await page.locator('#sea').evaluate((c) => [c.width, c.height]);
    return JSON.stringify(postSize) === JSON.stringify(buffer);
  }).toBe(true);
});

test('the stats line names the tier', async ({ page }) => {
  await setSail(page, '?island=1&quality=low&stats=1');
  await expect(page.locator('#stats')).toHaveText(/load \d+ ms · \d+ fps · low/);
});
