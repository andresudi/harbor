// Captain Nara and the floating bottle: scenery that offers nothing, keeps out of the lookout's
// way, holds still under reduced motion, shows front-right at the start, and stays in budget.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';
import { NARA } from '../../src/game/nara.js';
import { BOTTLE } from '../../src/game/bottle.js';
import { PLACES } from '../../src/game/island.js';

const place = (page, [x, z]) => page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z]);

async function expectNothingOffered(page, where) {
  await advance(page, 300);
  expect((await snap(page)).nearPlace, where).toBeNull();
  await expect(page.locator('#caption'), where).toHaveText('');
  await expect(page.locator('.hud-dock-actions button:visible'), where).toHaveCount(0);
  await page.locator('#sea').focus();
  await page.keyboard.press('Enter');
  expect((await snap(page)).mode, where).toBe('sailing');
}

test('passing Nara or the bottle offers nothing', async ({ page }) => {
  await setSail(page, '?quality=low');
  const nara = (await snap(page)).nara;
  // Six units abeam of her, to starboard.
  const beside = [nara.x - 6 * Math.sin(nara.heading), nara.z + 6 * Math.cos(nara.heading)];
  expect(await place(page, beside)).toBe(true);
  await expectNothingOffered(page, 'beside Nara');
  expect(await place(page, [BOTTLE.x, BOTTLE.z + 2.5])).toBe(true);
  await expectNothingOffered(page, 'at the bottle');
});

test('reduced motion holds Nara and the bottle still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  const before = await snap(page);
  await advance(page, 2000);
  const after = await snap(page);
  expect(after.nara).toEqual(before.nara);
  expect(after.bottle).toEqual(before.bottle);
  expect(after.nara.x).toBeCloseTo(NARA.route[0][0], 2);
  expect(after.nara.z).toBeCloseTo(NARA.route[0][1], 2);
});

test('the lookout dock still works while Nara waits by the islet', async ({ page }) => {
  await setSail(page, '?quality=low');
  for (let i = 0; i < 40 && (await snap(page)).nara.phase !== 'pausing'; i += 1) await advance(page, 500);
  expect((await snap(page)).nara.phase).toBe('pausing');
  const { dock } = PLACES.lookout;
  expect(await place(page, [dock.x, dock.z])).toBe(true);
  await expect.poll(async () => (await snap(page)).nearPlace).toBe('lookout');
  await page.locator('#open-lookout-note').click();
  await expect(page.getByRole('dialog', { name: 'Lookout note' })).toBeVisible();
});

// Counts pixels of a screenshot region that pass each named colour test, read back through a 2D canvas.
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
    let teal = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      // The hull's teal band and Nara's coat are greener than blue; the shallows are bluer than green.
      if (r < 80 && g > 70 && g < 175 && g >= b && g - r > 40) teal += 1;
    }
    return { teal };
  }, png);
}

// Half of what the desktop view measured (110). With Nara hidden the clip holds none. Her cream
// sail is not counted: at this distance it matches the sunlit sand and foam beside her.
const TEAL_MIN = 55;

test("Nara's boat shows front-right in the opening frame", async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the 1280x800 desktop view');
  await setSail(page, '?quality=high');
  await advance(page, 400);
  // Nara at the start of her loop, the west end of her oval, just off the island's east shore.
  const count = await countPixels(page, { x: 1024, y: 480, width: 48, height: 95 });
  expect(count.teal).toBeGreaterThan(TEAL_MIN);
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

test('captures Nara and the bottle for the craft review', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  const shot = async (name) => {
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/nara-${name}-${info.project.name}.png`, animations: 'disabled' });
  };
  const offNara = async (dx, dz) => {
    const n = (await snap(page)).nara;
    expect(await place(page, [n.x + dx, n.z + dz])).toBe(true);
    await advance(page, 300);
  };
  await setSail(page, '?quality=high');
  await advance(page, 400);
  await shot('start');
  // Away from her route, so she keeps sailing.
  expect(await place(page, [10, 8])).toBe(true);
  await advance(page, 6000);
  await offNara(0, 15);
  await shot('sailing');
  expect(await place(page, [10, 8])).toBe(true);
  for (let i = 0; i < 40 && (await snap(page)).nara.phase !== 'pausing'; i += 1) await advance(page, 500);
  await offNara(0, 14);
  await shot('pause');
  await offNara(-6, 2);
  await shot('beside');
  // Beside it, so the visitor's own sail does not hide it.
  expect(await place(page, [BOTTLE.x - 3.5, BOTTLE.z + 1])).toBe(true);
  await advance(page, 400);
  await shot('bottle');
});
