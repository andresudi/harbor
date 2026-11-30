// Cross-browser checks and visual craft captures for the cliff range and waterfall on the
// north-east horizon.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';
import { CLIFFS } from '../../src/game/cliffs.js';

test('cliffs and waterfall render within triangle and draw-call budgets with zero console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await setSail(page, '?quality=high');
  await advance(page, 100);
  const s = await snap(page);
  expect(s.cliffs).toMatchObject({ mistCount: CLIFFS.mistCount, fallHeight: CLIFFS.fall.top });
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('the waterfall mist keeps moving while sailing', async ({ page }) => {
  await setSail(page, '?quality=low');
  const before = await snap(page);
  await advance(page, 800);
  const after = await snap(page);
  expect(after.cliffs.clock).toBeGreaterThan(before.cliffs.clock);
});

test('reduced motion holds the waterfall still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  const before = await snap(page);
  await advance(page, 1500);
  const after = await snap(page);
  expect(after.cliffs).toEqual(before.cliffs);
  expect(after.cliffs.clock).toBe(0);
});

// Counts pixels of a screenshot region that pass each named test, read back through a 2D canvas.
async function countPixels(page, clip) {
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const count = { teal: 0, fall: 0 };
    const isTeal = (i) => pixels[i + 1] - pixels[i] > 35 && pixels[i + 2] - pixels[i] > 25 && pixels[i] < 170;
    const isPale = (i) => pixels[i] > 195 && pixels[i + 1] > 210 && pixels[i + 2] > 220;
    const near = (row, column, from, to) => {
      for (let c = Math.max(0, column + from); c <= Math.min(image.width - 1, column + to); c++) {
        if (isTeal((row * image.width + c) * 4)) return true;
      }
      return false;
    };
    for (let row = 0; row < image.height; row++) {
      for (let column = 0; column < image.width; column++) {
        const i = (row * image.width + column) * 4;
        if (isTeal(i)) count.teal += 1;
        // Falling water: a pale pixel with teal rock close by on both sides of it.
        else if (isPale(i) && near(row, column, -18, -1) && near(row, column, 1, 18)) count.fall += 1;
      }
    }
    return count;
  }, png);
}

test('from offshore the range stands teal above the haze with a white fall on it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the 1280x800 desktop view');
  await setSail(page, '?quality=high');
  expect(await page.evaluate(() => window.placeBoat(0, 32))).toBe(true);
  await advance(page, 400);
  // The upper-right of the view, above the sea stack: fully fogged, it holds no teal at all.
  const count = await countPixels(page, { x: 1000, y: 70, width: 280, height: 130 });
  expect(count.teal).toBeGreaterThan(6000);
  expect(count.fall).toBeGreaterThan(200);
});

test('captures desktop and mobile visual craft shots of the cliffs and waterfall', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  await setSail(page, '?quality=high');
  const shots = { start: [4, -4], offshore: [0, 32], east: [38, -4], fareast: [76, -8] };
  for (const [name, [x, z]] of Object.entries(shots)) {
    expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z])).toBe(true);
    await advance(page, 400);
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/cliffs-${name}-${info.project.name}.png`, animations: 'disabled' });
  }
});
