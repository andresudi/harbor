// Cross-browser checks and visual craft captures for the volcano on the north-west horizon.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';
import { VOLCANO } from '../../src/game/volcano.js';

const RIM = VOLCANO.height;

test('volcano backdrop renders within triangle and draw-call budgets with zero console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await setSail(page, '?quality=high');
  await advance(page, 100);
  const s = await snap(page);
  expect(s.volcano.smokeCount).toBe(VOLCANO.smokeCount);
  expect(s.volcano.emberPeakY).toBeGreaterThan(RIM);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

test('caldera glow and embers animate continuously while sailing', async ({ page }) => {
  await setSail(page, '?quality=low');
  const before = await snap(page);
  await advance(page, 800);
  const after = await snap(page);
  expect(after.volcano.clock).toBeGreaterThan(before.volcano.clock);
  expect(after.volcano.calderaGlow).not.toBe(before.volcano.calderaGlow);
});

test('reduced motion holds the volcano steady with visible embers and zero clock drift', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  const before = await snap(page);
  await advance(page, 1500);
  const after = await snap(page);
  expect(after.volcano).toEqual(before.volcano);
  expect(after.volcano.emberPeakY).toBeGreaterThan(RIM + 1.5);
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
    const count = { violet: 0, lava: 0, sea: 0, basalt: 0 };
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (b - g > 45 && r - g > 12 && b > r) count.violet += 1;
      if (r > 225 && g > 80 && g < 240 && b < 130) count.lava += 1;
      if (b > 150 && b - r > 90 && b - g > 35) count.sea += 1;
      if (r > 65 && r < 160 && Math.abs(g - r) <= 8 && b - g >= 5 && b - g <= 40) count.basalt += 1;
    }
    return count;
  }, png);
}

test('from offshore the volcano and its reflection stand out against blue water', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the 1280x800 desktop view');
  await setSail(page, '?quality=high');
  expect(await page.evaluate(() => window.placeBoat(0, 32))).toBe(true);
  await advance(page, 400);
  // The upper-left of the view: fully fogged, this region holds no saturated violet at all.
  const count = await countPixels(page, { x: 0, y: 0, width: 420, height: 230 });
  expect(count.violet).toBeGreaterThan(6000);
  expect(count.lava).toBeGreaterThan(150);
  // The sea directly below the foot carries the reflected violet silhouette.
  const foot = await countPixels(page, { x: 120, y: 224, width: 300, height: 14 });
  expect(foot.violet).toBeGreaterThan(750);
  const openWater = await countPixels(page, { x: 0, y: 291, width: 220, height: 18 });
  expect(openWater.sea).toBeGreaterThan(3200);
});

test('offshore basalt frames the volcano with a cluster and a separate skerry', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the marked horizon regions are for a wide viewport');
  await page.setViewportSize({ width: 1492, height: 862 });
  await setSail(page, '?quality=high');
  expect(await page.evaluate(() => window.placeBoat(-8, 51.4))).toBe(true);
  await advance(page, 100);

  // Measured against the approved mockup at this viewpoint: the cluster runs off the left edge,
  // and the skerry is a low two-humped rock about 40 px wide. The gap clip sits between the
  // volcano's foot (about x 577) and the skerry (from about x 587): neither rock may reach it.
  const cluster = await countPixels(page, { x: 26, y: 157, width: 190, height: 46 });
  const leftEdge = await countPixels(page, { x: 0, y: 176, width: 28, height: 24 });
  const skerry = await countPixels(page, { x: 582, y: 180, width: 50, height: 26 });
  const gap = await countPixels(page, { x: 580, y: 175, width: 5, height: 35 });
  expect(cluster.basalt).toBeGreaterThan(1800);
  expect(leftEdge.basalt).toBeGreaterThan(120);
  expect(skerry.basalt).toBeGreaterThan(300);
  expect(gap.basalt + gap.violet).toBeLessThan(3);
});

test('captures desktop and mobile visual craft shots of the volcano backdrop', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  await setSail(page, '?quality=high');
  const shots = { start: [4, -4], offshore: [0, 32], west: [-44, -15], farwest: [-74, -8] };
  for (const [name, [x, z]] of Object.entries(shots)) {
    expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z])).toBe(true);
    await advance(page, 400);
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/volcano-${name}-${info.project.name}.png`, animations: 'disabled' });
  }
});
