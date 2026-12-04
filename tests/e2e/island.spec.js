// tests/e2e/island.spec.js
import { test, expect } from '@playwright/test';
import { snap, advance, setSail, sailToIslandDock } from './helpers.js';

// A spot on the water where the island really hides the hull (found by casting the sightline
// through the built island's height grid; see src/game/occlusion.js).
const HIDDEN = [-6, -79];

test('default route / sails the terraced island from the bay mouth', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Three.js reports shader compile and link failures through console.error, not as page errors.
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await setSail(page);
  const s = await snap(page);
  expect(s.variant).toBe('island');
  expect(s.boat).toMatchObject({ x: 4, z: -4 });
  for (const name of ['terrace-0', 'terrace-1', 'terrace-2', 'terrace-3', 'sea-stack']) expect(s.landmarks).toContain(name);
  expect(s.shadows).toEqual({ enabled: true, autoUpdate: false });
  expect(errors).toEqual([]);
});

test('the back of the bay stops the boat', async ({ page }) => {
  await setSail(page);
  await page.keyboard.down('KeyW');
  await advance(page, 5000);
  await page.keyboard.up('KeyW');
  const { boat } = await snap(page);
  expect(boat.z).toBeGreaterThan(-33);
  expect(boat.z).toBeLessThan(-29);
});

test('the workshop is still a journey on the island', async ({ page }) => {
  await setSail(page);
  await sailToIslandDock(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  expect((await snap(page)).radio).toBe('idle');
  await page.getByRole('button', { name: 'Back to boat' }).click();
  expect(await snap(page)).toMatchObject({ mode: 'sailing', nearDock: true });
});

test('the places, the houses and the arch are built, within budget', async ({ page }) => {
  await setSail(page, '?quality=low');
  await advance(page, 50);
  const s = await snap(page);
  for (const name of ['workshop', 'house', 'lighthouse', 'gate', 'ampera', 'arch']) expect(s.landmarks).toContain(name);
  expect(s.houses).toBeGreaterThanOrEqual(25);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(s.buildMs).toBeLessThan(1000);
});

test('water, gulls and moored boats move', async ({ page }) => {
  await setSail(page);
  const a = await snap(page);
  await advance(page, 1000);
  const b = await snap(page);
  expect(a.gulls).toBe(14);
  expect(b.waterTime).toBeGreaterThan(a.waterTime);
  expect(b.gullSample).not.toEqual(a.gullSample);
});

test('reduced motion holds the water and the gulls still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page);
  const a = await snap(page);
  await advance(page, 1000);
  const b = await snap(page);
  expect(b.animated).toBe(false);
  expect(b.waterTime).toBe(a.waterTime);
  expect(b.gullSample).toEqual(a.gullSample);
});

test('the island fades where it hides the boat, and only there', async ({ page }) => {
  await setSail(page);
  expect(await page.evaluate(() => window.placeBoat(0, -40))).toBe(false); // land
  const fadingAt = async (x, z) => {
    expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z])).toBe(true);
    await advance(page, 600);
    return (await snap(page)).fading;
  };
  // In plain view: the back of the bay, off the west flank, and off the north shore.
  for (const [x, z] of [[4, -4], [3, -30], [-52, -46], [2, -82]]) expect(await fadingAt(x, z), `${x},${z}`).toEqual([]);
  // Tucked under the north cliffs, where the island stands between the camera and the hull.
  expect((await fadingAt(...HIDDEN)).length).toBeGreaterThan(0);
});

test('?quality forces the tier and the post-processing with it', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect(await snap(page)).toMatchObject({ tier: 'low', post: false, antialias: true });
  await setSail(page, '?quality=high');
  // The composer's render targets bypass the canvas's own multisampling, so high needs its own pass.
  expect(await snap(page)).toMatchObject({ tier: 'high', post: true, antialias: true });
});

test('post-processing follows the canvas through a rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setSail(page, '?quality=high');
  await page.setViewportSize({ width: 844, height: 390 });
  // Wait for the rotated buffer first: before the resize runs, the stale composer and the
  // stale canvas would agree and the comparison below would pass for nothing.
  await expect.poll(() => page.locator('#sea').evaluate((c) => c.width > c.height)).toBe(true);
  await expect.poll(async () => {
    const { postSize } = await snap(page);
    const buffer = await page.locator('#sea').evaluate((c) => [c.width, c.height]);
    return JSON.stringify(postSize) === JSON.stringify(buffer);
  }).toBe(true);
});

test('ambient occlusion runs at half the canvas resolution, through a rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setSail(page, '?quality=high');
  const aoSize = async () => (await snap(page)).aoSize;
  const halfCanvas = () => page.locator('#sea').evaluate((c) => [Math.ceil(c.width / 2), Math.ceil(c.height / 2)]);
  await expect.poll(aoSize).toEqual(await halfCanvas());
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.locator('#sea').evaluate((c) => c.width > c.height)).toBe(true);
  await expect.poll(aoSize).toEqual(await halfCanvas());
});

test('the stats line names the tier', async ({ page }) => {
  await setSail(page, '?quality=low&stats=1');
  await expect(page.locator('#stats')).toHaveText(/load \d+ ms · \d+ fps · low/);
});

test('the iphone project really runs WebKit', async ({ browserName }, info) => {
  test.skip(info.project.name !== 'iphone', 'only the iphone project is meant to be WebKit');
  expect(browserName).toBe('webkit');
});

// Every third animation frame reaches the page: about 20 fps on a 60 Hz screen.
const slowFrames = () => {
  const raf = window.requestAnimationFrame.bind(window);
  let frame = 0;
  window.requestAnimationFrame = (callback) => {
    const skip = (time) => { frame += 1; if (frame % 3) raf(skip); else callback(time); };
    return raf(skip);
  };
};

test('a slow device drops to the low tier by itself', async ({ page }) => {
  test.setTimeout(40000);
  await page.addInitScript(slowFrames);
  await setSail(page);
  expect((await snap(page)).tier).toBe('high');
  await expect.poll(async () => (await snap(page)).tier, { timeout: 20000 }).toBe('low');
  // The water's sun glints are high-tier only, so they go with the drop too.
  expect(await snap(page)).toMatchObject({ post: false, postSize: null, waterSparkle: false });
});

test('a device that slows down after the first seconds still drops to the low tier', async ({ page }) => {
  test.setTimeout(60000);
  // Full speed at first, then every third frame once window.slowDown is set.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let frame = 0;
    window.requestAnimationFrame = (callback) => {
      const skip = (time) => { frame += 1; if (window.slowDown && frame % 3) raf(skip); else callback(time); };
      return raf(skip);
    };
  });
  await setSail(page);
  // Well past the first 300 frames the tier used to watch.
  await page.waitForTimeout(7000);
  expect((await snap(page)).tier).toBe('high');
  await page.evaluate(() => { window.slowDown = true; });
  await expect.poll(async () => (await snap(page)).tier, { timeout: 20000 }).toBe('low');
});

test('returning from a background tab starts the measuring again', async ({ page }) => {
  test.setTimeout(40000);
  await page.addInitScript(slowFrames);
  await setSail(page);
  // Slow enough to drop within ~6 s, but every visibility change throws the samples away.
  const ticker = await page.evaluateHandle(() => setInterval(() => document.dispatchEvent(new Event('visibilitychange')), 400));
  await page.waitForTimeout(10000);
  expect((await snap(page)).tier).toBe('high');
  await page.evaluate((id) => clearInterval(id), ticker);
});

test('resizing the window starts the measuring again', async ({ page }) => {
  test.setTimeout(40000);
  await page.addInitScript(slowFrames);
  await setSail(page);
  // Slow enough to drop within ~6 s, but the frames around a resize are not the device's own pace.
  const { width, height } = page.viewportSize();
  const until = Date.now() + 10000;
  for (let wide = false; Date.now() < until; wide = !wide) {
    await page.setViewportSize({ width: wide ? width : width - 40, height });
    await page.waitForTimeout(400);
  }
  expect((await snap(page)).tier).toBe('high');
});
