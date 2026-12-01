// The octopus in the south-east water: it dives as the boat comes close and surfaces as it
// leaves, holds still under reduced motion, shows where Andre circled, fits a phone, stays in budget.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';
import { OCTOPUS } from '../../src/game/octopus.js';

const place = (page, [x, z]) => page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z]);
/** A point `d` units west of the octopus: the sea runs out a little south of it. */
const west = (d) => [OCTOPUS.x - d, OCTOPUS.z];
// Just outside its dive range, due south, where a portrait phone frames all of it.
const PHONE_SPOT = [OCTOPUS.x, OCTOPUS.z + 21];
const ANDRE_SPOT = [11.5, 35.5];

async function phaseWithin(page, phase, ms) {
  for (let t = 0; t < ms; t += 250) {
    if ((await snap(page)).octopus.phase === phase) return true;
    await advance(page, 250);
  }
  return (await snap(page)).octopus.phase === phase;
}

test('it dives as the boat sails at it and surfaces as the boat leaves', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect(await place(page, west(OCTOPUS.dive + 3))).toBe(true);
  await advance(page, 500);
  expect((await snap(page)).octopus.phase).toBe('up');
  expect(await place(page, west(OCTOPUS.dive - 3))).toBe(true);
  expect(await phaseWithin(page, 'under', 3000)).toBe(true);
  expect(await place(page, west(OCTOPUS.surface + 0.5))).toBe(true);
  expect(await phaseWithin(page, 'up', 3000)).toBe(true);
});

test('under reduced motion it is gone at once when the boat comes close, and back once it leaves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  expect(await place(page, west(OCTOPUS.dive + 3))).toBe(true);
  await advance(page, 100);
  expect((await snap(page)).octopus).toEqual({ phase: 'up', progress: 0 });
  expect(await place(page, west(OCTOPUS.dive - 3))).toBe(true);
  await advance(page, 50);
  expect((await snap(page)).octopus).toEqual({ phase: 'under', progress: 1 });
  expect(await place(page, west(OCTOPUS.surface + 0.5))).toBe(true);
  await advance(page, 50);
  expect((await snap(page)).octopus).toEqual({ phase: 'up', progress: 0 });
});

// Counts mauve pixels in a screenshot region, read back through a 2D canvas.
async function mauvePixels(page, clip) {
  const png = (await page.screenshot(clip ? { clip } : {})).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    let mauve = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > g + 25 && b > g + 5 && r > 120 && r > b) mauve += 1;
    }
    return mauve;
  }, png);
}

// Require a substantial visible patch, well above stray purple pixels from the volcano.
const ANDRE_MIN = 4794;
const PHONE_MIN = 1608;

test("from Andre's spot it shows in mauve where he circled", async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the desktop view');
  await page.setViewportSize({ width: 1288, height: 677 });
  await setSail(page, '?quality=high');
  expect(await place(page, ANDRE_SPOT)).toBe(true);
  await advance(page, 400);
  expect((await snap(page)).octopus.phase).toBe('up');
  const count = await mauvePixels(page, { x: 760, y: 390, width: 275, height: 160 });
  expect(count).toBeGreaterThan(ANDRE_MIN);
});

test('on a phone it fills the view before it dives', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'portrait phone only');
  await setSail(page, '?quality=low');
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(size);
    expect(await place(page, PHONE_SPOT)).toBe(true);
    await advance(page, 400);
    expect((await snap(page)).octopus.phase, `${size.width}`).toBe('up');
    const count = await mauvePixels(page);
    expect(count, `${size.width}`).toBeGreaterThan(PHONE_MIN);
  }
});

test('the scene stays in budget with no console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await setSail(page, '?quality=low');
  expect(await place(page, ANDRE_SPOT)).toBe(true);
  await advance(page, 1500);
  const s = await snap(page);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('captures the octopus for the craft review', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  const shot = async (name) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/octopus-${name}-${info.project.name}.png`, animations: 'disabled' });
  };
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1288, height: 677 });
  await setSail(page, '?quality=high');
  if (info.project.name === 'desktop') {
    expect(await place(page, ANDRE_SPOT)).toBe(true);
    await advance(page, 400);
    await shot('andre-view');
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  expect(await place(page, PHONE_SPOT)).toBe(true);
  await advance(page, 400);
  await shot('closer');
  expect(await place(page, west(OCTOPUS.dive - 3))).toBe(true);
  await advance(page, 250);
  await shot('diving');
  expect(await place(page, [4, -4])).toBe(true);
  await advance(page, 3500);
  await shot('start');
});
