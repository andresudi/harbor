// The sea's surface details: lagoon shoals and reefs under the water, wakes on top of it,
// and sun glints that only the high tier and full motion get.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('the lagoon and its reefs are built, within budget and without shader errors', async ({ page }) => {
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await setSail(page, '?quality=high');
  await advance(page, 50);
  const s = await snap(page);
  expect(s.shoals).toBe(3);
  expect(s.submergedMounds).toBeGreaterThanOrEqual(12);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
});

// Average colour of a small patch of the rendered page, read back through a 2D canvas.
async function patchColour(page, { x, y, size = 9 }) {
  const png = (await page.screenshot({ clip: { x, y, width: size, height: size } })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += pixels[i + c];
    return sum.map((v) => v / (pixels.length / 4));
  }, png);
}

test('the channel in front of the boat reads as water, not as shore foam', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the sampled spot is measured on the 1280×800 start view');
  await setSail(page, '?quality=low');
  await advance(page, 200);
  // Between the boat and the bay: open channel water, several units from any coast.
  const [r, , b] = await patchColour(page, { x: 636, y: 556 });
  expect(b - r).toBeGreaterThan(40);
});

test('the boat leaves a wake that fades once it stops', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await snap(page)).playerWakePoints).toBe(0);
  await page.keyboard.down('KeyW');
  await advance(page, 1000);
  await page.keyboard.up('KeyW');
  expect((await snap(page)).playerWakePoints).toBeGreaterThan(3);
  await advance(page, 3300);
  expect((await snap(page)).playerWakePoints).toBe(0);
});

test('the fisherman leaves a wake once he rows away from his buoy', async ({ page }) => {
  await setSail(page, '?quality=low');
  await expect.poll(async () => {
    await advance(page, 500);
    return (await snap(page)).fishermanWakePoints;
  }, { timeout: 15000 }).toBeGreaterThan(2);
});

test('sun glints follow the tier', async ({ page }) => {
  await setSail(page, '?quality=high');
  expect((await snap(page)).waterSparkle).toBe(true);
  await setSail(page, '?quality=low');
  expect((await snap(page)).waterSparkle).toBe(false);
});

test('reduced motion keeps the sea still: no wake, no glints', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=high');
  await page.keyboard.down('KeyW');
  await advance(page, 1000);
  await page.keyboard.up('KeyW');
  expect(await snap(page)).toMatchObject({ playerWakePoints: 0, waterSparkle: false });
});
