// The lookout islet: its dock, its note, focus after the note closes, budgets and look.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';
import { LOOKOUT, PLACES } from '../../src/game/island.js';

const { dock } = PLACES.lookout;
const centre = LOOKOUT.polygon
  .reduce(([x, z], [px, pz]) => [x + px, z + pz], [0, 0])
  .map((n) => n / LOOKOUT.polygon.length);

async function dockAt(page, [x, z], place) {
  expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z])).toBe(true);
  await expect.poll(async () => (await snap(page)).nearPlace).toBe(place);
}

test('docking at the lookout offers its note, and Escape hands focus back to it', async ({ page }) => {
  await setSail(page, '?quality=low');
  await dockAt(page, [dock.x, dock.z], 'lookout');
  await expect(page.locator('#caption')).toHaveText('Lookout islet. A lantern marks the pier.');
  await page.locator('#open-lookout-note').click();
  const note = page.getByRole('dialog', { name: 'Lookout note' });
  await expect(note).toContainText('Sail a little closer and you may see her tail before she dives.');
  await expect(page.locator('#panel-links a')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snap(page)).mode).toBe('sailing');
  await expect(page.locator('#open-lookout-note')).toBeFocused();
  expect((await snap(page)).nearPlace).toBe('lookout');
});

test('Enter on the water at the lookout opens the note', async ({ page }) => {
  await setSail(page, '?quality=low');
  await dockAt(page, [dock.x, dock.z], 'lookout');
  await page.locator('#sea').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Lookout note' })).toBeVisible();
});

test('Enter then Escape at a dock leaves the keyboard steering the boat', async ({ page }) => {
  await setSail(page, '?quality=low');
  await dockAt(page, [3, -29], 'house');
  await page.locator('#sea').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'About Andre' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snap(page)).mode).toBe('sailing');
  // The sea opened the panel, so the sea gets focus back, not the dock button.
  await expect(page.locator('#sea')).toBeFocused();
  const before = (await snap(page)).boat.z;
  await page.keyboard.down('KeyS');
  await advance(page, 500);
  await page.keyboard.up('KeyS');
  expect((await snap(page)).boat.z).toBeGreaterThan(before + 1);
});

test('closing About or Contact from a dock hands focus back to its button', async ({ page }) => {
  await setSail(page, '?quality=low');
  await dockAt(page, [3, -29], 'house');
  await page.locator('#open-about').click();
  await expect(page.getByRole('dialog', { name: 'About Andre' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snap(page)).mode).toBe('sailing');
  await expect(page.locator('#open-about')).toBeFocused();

  await dockAt(page, [-44, -15], 'lighthouse');
  await page.locator('#open-contact').click();
  await expect(page.getByRole('dialog', { name: 'Get in touch' })).toBeVisible();
  await page.locator('#panel-close').click();
  await expect.poll(async () => (await snap(page)).mode).toBe('sailing');
  await expect(page.locator('#open-contact')).toBeFocused();
});

test('Back to boat from the note returns to the sea at the lookout', async ({ page }) => {
  await setSail(page, '?quality=low');
  await dockAt(page, [dock.x, dock.z], 'lookout');
  await page.locator('#open-lookout-note').click();
  await page.locator('#panel-back').click();
  expect(await snap(page)).toMatchObject({ mode: 'sailing', nearPlace: 'lookout' });
  await expect(page.locator('#sea')).toBeFocused();
});

test('the islet is land, and the scene stays in budget with no console errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await setSail(page, '?quality=low');
  await advance(page, 100);
  expect(await page.evaluate(([x, z]) => window.placeBoat(x, z), centre)).toBe(false);
  expect(await page.evaluate(([x, z]) => window.placeBoat(x, z), [dock.x, dock.z])).toBe(true);
  await advance(page, 100);
  const s = await snap(page);
  expect(s.triangles).toBeLessThanOrEqual(300000);
  expect(s.drawCalls).toBeLessThanOrEqual(150);
  expect(errors).toEqual([]);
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
    const count = { roof: 0, green: 0 };
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > 170 && g >= 70 && g <= 130 && b < 90) count.roof += 1;
      if (g > r + 20 && g > b + 10 && g > 110) count.green += 1;
    }
    return count;
  }, png);
}

// Half of what the desktop view measured (roof 758, green 1307). Without the hut and the palm
// both counts are 0.
const ROOF_MIN = 379;
const GREEN_MIN = 653;

test('from the east approach the hut roof and the palm stand under the waterfall', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pixel positions are measured for the 1280x800 desktop view');
  await setSail(page, '?quality=high');
  expect(await page.evaluate(() => window.placeBoat(38, -4))).toBe(true);
  await advance(page, 400);
  // Above the islet's rock, which shares the roof's orange: the roof and the palm's crown.
  const count = await countPixels(page, { x: 975, y: 340, width: 150, height: 58 });
  expect(count.roof).toBeGreaterThan(ROOF_MIN);
  expect(count.green).toBeGreaterThan(GREEN_MIN);
});

test('at the dock on a phone the note button is on screen', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'phone layouts only');
  await setSail(page, '?quality=low');
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(size);
    await dockAt(page, [dock.x, dock.z], 'lookout');
    await expect(page.locator('#open-lookout-note'), `${size.width}`).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#caption'), `${size.width}`).toBeInViewport({ ratio: 1 });
    await dockAt(page, [4, -4], null);
  }
});

test('captures the lookout islet from four angles, the opening view and behind it', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'visual craft review shots captured on desktop and phone');
  await setSail(page, '?quality=high');
  // The camera always faces north: south-west three-quarter, front at the dock, south-east
  // three-quarter and the live sea stand in for the roadmap's four close-up angles.
  const shots = { start: [4, -4], sw: [38, -4], dock: [dock.x, dock.z], se: [88, -14], live: [76, -8], behind: [70, -39] };
  for (const [name, [x, z]] of Object.entries(shots)) {
    expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [x, z]), name).toBe(true);
    await advance(page, 400);
    await page.evaluate(() => document.activeElement?.blur());
    await page.screenshot({ path: `artifacts/lookout-${name}-${info.project.name}.png`, animations: 'disabled' });
  }
  if (info.project.name === 'phone') {
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(([px, pz]) => window.placeBoat(px, pz), [dock.x, dock.z])).toBe(true);
    await advance(page, 400);
    await page.screenshot({ path: 'artifacts/lookout-dock-phone-320.png', animations: 'disabled' });
  }
});
