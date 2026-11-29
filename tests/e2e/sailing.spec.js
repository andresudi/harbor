import { test, expect } from '@playwright/test';
import { snap, advance, setSail } from './helpers.js';

const pointer = (page, type, x, y) => page.locator('#sea').dispatchEvent(type,
  { pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true });

test('Set sail loads the harbor, focuses the water and keeps the nav', async ({ page }) => {
  await setSail(page);
  await expect(page.locator('#sea')).toBeFocused();
  await expect(page.locator('nav a[href="#projects"]')).toBeVisible();
  expect((await snap(page)).boat).toMatchObject({ x: -4, z: 18 });
});

test('keyboard sails east and stops on release', async ({ page }) => {
  await setSail(page);
  await page.keyboard.down('KeyD');
  await advance(page, 1000);
  await page.keyboard.up('KeyD');
  const a = (await snap(page)).boat;
  expect(a.x).toBeGreaterThan(6.9);
  expect(a.z).toBeCloseTo(18, 1);
  await advance(page, 500);
  expect((await snap(page)).boat.x).toBeCloseTo(a.x, 5);
});

test('a diagonal drag steers diagonally and lifting stops', async ({ page }) => {
  await setSail(page);
  const box = await page.locator('#sea').boundingBox();
  const x = box.x + 80;
  const y = box.y + 80;
  // Up and to the left, so the boat heads into open water away from the pier.
  await pointer(page, 'pointerdown', x, y);
  await pointer(page, 'pointermove', x - 40, y - 40);
  await advance(page, 500);
  const a = (await snap(page)).boat;
  expect(a.x).toBeLessThan(-6);
  expect(a.z - 18).toBeCloseTo(a.x + 4, 1);
  // The live loop keeps sailing until the finger lifts, so measure the stop from after the lift.
  await pointer(page, 'pointerup', x - 40, y - 40);
  const stopped = (await snap(page)).boat;
  await advance(page, 500);
  expect((await snap(page)).boat).toEqual(stopped);
});

for (const stopper of ['pointercancel', 'blur']) {
  test(`${stopper} stops the boat`, async ({ page }) => {
    await setSail(page);
    await pointer(page, 'pointerdown', 300, 300);
    await pointer(page, 'pointermove', 260, 300);
    if (stopper === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    else await pointer(page, 'pointercancel', 260, 300);
    const a = (await snap(page)).boat;
    await advance(page, 500);
    expect((await snap(page)).boat.x).toBeCloseTo(a.x, 5);
  });
}

test('Set sail twice creates one world', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Set sail' }).dblclick();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  expect((await snap(page)).worlds).toBe(1);
});

test('rotating the screen keeps the canvas crisp and the journey running', async ({ page }) => {
  await setSail(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => page.locator('#sea').evaluate((c) => {
    const ratio = Math.min(devicePixelRatio, 2);
    return c.width === Math.round(c.clientWidth * ratio) && c.height === Math.round(c.clientHeight * ratio);
  })).toBe(true);
  const shape = await page.locator('#sea').evaluate((c) => c.clientWidth / c.clientHeight);
  expect((await snap(page)).aspect).toBeCloseTo(shape, 3); // a stale aspect would stretch the picture
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('a nav link leaves the harbor, and Set sail returns to the same spot', async ({ page }) => {
  await setSail(page);
  await page.keyboard.down('KeyD');
  await advance(page, 500);
  await page.keyboard.up('KeyD');
  const a = (await snap(page)).boat;
  await page.locator('nav a[href="#projects"]').click();
  await expect(page.locator('#projects')).toBeInViewport();
  await page.getByRole('button', { name: 'Set sail' }).click();
  const b = await snap(page);
  expect(b.boat.x).toBeCloseTo(a.x, 5);
  expect(b.worlds).toBe(1);
});

/** LinkedIn and GitHub must be one tap away even when there is no page behind the harbor. */
async function expectSocialLinks(page) {
  await expect(page.locator('#hud a[href="https://www.linkedin.com/in/andresudi/"]')).toBeVisible();
  await expect(page.locator('#hud a[href="https://github.com/andresudi"]')).toBeVisible();
}

async function expectFallback(page) {
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'failed');
  await expect(page.locator('#status')).toContainText('couldn’t load on this device');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expectSocialLinks(page);
  await page.locator('nav a[href="#contact"]').click();
  await expect(page.locator('#contact')).toBeInViewport();
}

test('a failed 3D download keeps the page usable', async ({ page }) => {
  await page.route('**/assets/vendor-three-*.js', (r) => r.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expectFallback(page);
});

test('no WebGL shows the same fallback', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(type) ? null : get.call(this, type, ...rest);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expectFallback(page);
});

test('losing the WebGL context mid-sail falls back', async ({ page }) => {
  await setSail(page);
  await page.locator('#sea').dispatchEvent('webglcontextlost');
  await expectFallback(page);
});

async function expectSailable(page) {
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  const before = await snap(page);
  expect(before.view).toBe('harbor');
  await page.locator('#sea').focus();
  await page.keyboard.down('KeyA');
  await advance(page, 300);
  await page.keyboard.up('KeyA');
  expect((await snap(page)).boat.x).toBeLessThan(before.boat.x - 2);
}

test('Try again after a lost context builds a harbor that sails', async ({ page }) => {
  await setSail(page);
  await page.locator('#sea').dispatchEvent('webglcontextlost');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expectSailable(page);
  expect((await snap(page)).worlds).toBe(2);
});

test('a context lost while reading the profile is rebuilt on the next Set sail', async ({ page }) => {
  await setSail(page);
  await page.locator('nav a[href="#projects"]').click();
  await page.locator('#sea').dispatchEvent('webglcontextlost');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'profile');
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expectSailable(page);
});

test('Set sail, a nav link and Set sail again during a slow load make one working world', async ({ page }) => {
  await page.route('**/assets/vendor-three-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'loading');
  await expectSocialLinks(page);
  await page.locator('nav a[href="#projects"]').click();
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expectSailable(page);
  expect((await snap(page)).worlds).toBe(1);
});
