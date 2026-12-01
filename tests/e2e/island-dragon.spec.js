import { expect, test } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

async function pauseClock(page) {
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
}

test('the dragon alternates routes and the opening delay resets on reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await pauseClock(page);
  await setSail(page, '?quality=low');
  const initial = await snap(page);
  expect(initial.dragon).toBeNull();

  await advance(page, 2490);
  expect((await snap(page)).dragon).toBeNull();
  await advance(page, 20);
  expect((await snap(page)).dragon).toMatchObject({ route: 'volcano' });
  await advance(page, 920);
  const jumping = await snap(page);
  expect(jumping.triangles).toBeLessThanOrEqual(300000);
  expect(jumping.drawCalls).toBeLessThanOrEqual(150);

  await advance(page, 6580);
  expect((await snap(page)).dragon).toBeNull();
  await advance(page, 17980);
  expect((await snap(page)).dragon).toBeNull();
  await advance(page, 20);
  expect((await snap(page)).dragon).toMatchObject({ route: 'waterfall' });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  expect((await snap(page)).dragon).toBeNull();
  expect(errors).toEqual([]);
});

test('reduced motion skips the dragon jumps', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  await advance(page, 3800);
  expect((await snap(page)).dragon).toBeNull();
});
