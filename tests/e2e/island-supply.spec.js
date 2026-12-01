// The supply boat: moored and unloading in the opening frame, out and back on its cycle, waiting
// at the pier for a visitor at the workshop dock, still under reduced motion, in budget.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

const place = (page, x, z) => page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z]);
const supply = async (page) => (await snap(page)).supplyBoat;

test('it is moored and unloading in the opening frame, then sails out and back', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await supply(page)).phase).toBe('unloading');
  const seen = ['unloading'];
  for (let t = 0; t < 100000 && seen.length < 5; t += 2000) {
    await advance(page, 2000);
    const { phase } = await supply(page);
    if (phase !== seen[seen.length - 1]) seen.push(phase);
  }
  expect(seen).toEqual(['unloading', 'leaving', 'away', 'arriving', 'unloading']);
});

test('it waits at the berth while the visitor sits at the workshop dock', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect(await place(page, -1, -22)).toBe(true);
  await advance(page, 15000);
  expect((await supply(page)).phase).toBe('waiting-berth');
  expect(await place(page, 4, -4)).toBe(true);
  await advance(page, 2000);
  expect((await supply(page)).phase).toBe('leaving');
});

test('under reduced motion it stays moored with its crates aboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  const first = await supply(page);
  expect(first).toMatchObject({ phase: 'unloading', onDeck: 4, onPier: 0, opacity: 1 });
  await advance(page, 20000);
  expect(await supply(page)).toEqual(first);
});

// Counts the awning's ochre in a screenshot region, read back through a 2D canvas.
async function ochrePixels(page, clip) {
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let ochre = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > 170 && g > 115 && g < 190 && b < 80 && r - g > 30 && r - g < 85) ochre += 1;
    }
    return ochre;
  }, png);
}

// Round the awning as the desktop camera sees it from the start. Measured: 187 with the boat,
// 71 with it hidden (sand). The guard is half the first, above the second.
const BERTH_CLIP = { x: 548, y: 426, width: 48, height: 32 };
const OCHRE_MIN = 93;

test('the ochre canopy shows at the berth from the start', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the desktop view');
  await setSail(page, '?quality=high');
  await advance(page, 100);
  const count = await ochrePixels(page, BERTH_CLIP);
  expect(count).toBeGreaterThan(OCHRE_MIN);
});

// Counts pixels warmer than the blue sea around them: a half-faded hull and awning still are.
async function warmPixels(page, clip) {
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let warm = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > pixels[i + 2] + 10) warm += 1;
    return warm;
  }, png);
}

// Where the boat is half faded as it leaves, seen from (74, 8) on desktop. Measured: 592 warm
// pixels; 0 with no boat, and 0 when the sea was drawn over the fading boat. The guard is half.
const FADE_CLIP = { x: 640, y: 500, width: 150, height: 70 };
const FADE_MIN = 296;

test('it fades out at the east end instead of vanishing', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the desktop view');
  await setSail(page, '?quality=high');
  expect(await place(page, 74, 8)).toBe(true);
  let s = await supply(page);
  for (let t = 0; t < 60000 && !(s.phase === 'leaving' && s.opacity <= 0.6 && s.opacity >= 0.35); t += 250) {
    await advance(page, 250);
    s = await supply(page);
  }
  expect(s.phase).toBe('leaving');
  expect(s.opacity).toBeLessThanOrEqual(0.6);
  await page.screenshot({ path: `artifacts/supply-fading-${info.project.name}.png` });
  const count = await warmPixels(page, FADE_CLIP);
  expect(count).toBeGreaterThan(FADE_MIN);
});

test('the scene stays in budget with no console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await setSail(page, '?quality=low');
  await advance(page, 1500);
  const s = await snap(page);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('captures the supply boat for the craft review', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  const shot = async (name) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/supply-${name}-${info.project.name}.png`, animations: 'disabled' });
  };
  await setSail(page, '?quality=high');
  await advance(page, 100);
  await shot('opening');
  await place(page, 3.6, -19);
  await advance(page, 100);
  await shot('berth');
  await place(page, 4, -4);
  await advance(page, 22000);
  await shot('leaving');
});

test('the fisherman hauls his net at his buoy', async ({ page }) => {
  await setSail(page, '?quality=low');
  let s = await snap(page);
  for (let t = 0; t < 45000 && s.fisherman.phase === 'buoy'; t += 250) { await advance(page, 250); s = await snap(page); }
  for (let t = 0; t < 45000 && s.fisherman.phase !== 'buoy'; t += 250) { await advance(page, 250); s = await snap(page); }
  expect(s.fisherman.phase).toBe('buoy');
  let most = s.fisherman.net;
  for (let t = 0; t < 4000 && s.fisherman.phase === 'buoy'; t += 250) {
    await advance(page, 250);
    s = await snap(page);
    if (s.fisherman.phase === 'buoy') most = Math.max(most, s.fisherman.net);
  }
  expect(most).toBeGreaterThan(0.5);
});
