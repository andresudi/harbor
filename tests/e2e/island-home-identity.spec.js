import { expect, test } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('the centered home title stays fully opaque through both dragon passes', async ({ page }) => {
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await setSail(page, '?quality=low');

  const title = page.getByRole('heading', { name: 'Andre Sudi Yudatama' });
  const identity = title.locator('..');
  await expect(title).toBeVisible({ timeout: 3000 });
  await expect(identity.getByText('Software engineer', { exact: true })).toBeVisible();
  const nav = await page.getByRole('navigation', { name: 'Harbor navigation' }).boundingBox();
  const heading = await title.boundingBox();
  expect(heading.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
  expect(Math.abs(heading.x + heading.width / 2 - page.viewportSize().width / 2)).toBeLessThan(2);
  await expect(identity).toHaveCSS('opacity', '1');

  // Expose each pose's opacity while the game clock advances independently of CSS transitions.
  await page.addStyleTag({ content: '.island-identity, .island-identity > * { transition: none !important; }' });
  for (const [wait, route] of [[2501, 'volcano'], [10000, 'waterfall']]) {
    await advance(page, wait);
    expect((await snap(page)).dragon?.route).toBe(route);
    const opacities = await identity.evaluate(node => {
      const parts = [node, ...node.children];
      const samples = new Set();
      for (let step = 0; step < 75; step++) {
        for (const part of parts) samples.add(getComputedStyle(part).opacity);
        window.advanceTime(100);
      }
      return [...samples];
    });
    expect(opacities, route).toEqual(['1']);
    expect((await snap(page)).dragon).toBeNull();
  }
  await expect(identity).toHaveCSS('opacity', '1');
});

test('the mobile steering hint leaves room below the boat', async ({ page }) => {
  test.skip(!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)), 'Touch layout only');
  await setSail(page, '?quality=low');

  const hint = page.getByText('Slide and hold to steer', { exact: true });
  const bell = page.getByRole('button', { name: 'Ring bell' });
  await expect(hint).toBeVisible();
  await expect(hint).toHaveCSS('font-size', '12px', { timeout: 3000 });
  const hintBox = await hint.boundingBox();
  const bellBox = await bell.boundingBox();
  expect(hintBox.y).toBeGreaterThan(page.viewportSize().height * 0.56);
  expect(hintBox.y + hintBox.height).toBeLessThan(bellBox.y);
});

test('the navigation and identity fit above the village on short mobile screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await setSail(page, '?quality=low');

  const nav = await page.getByRole('navigation', { name: 'Harbor navigation' }).boundingBox();
  const linkedIn = await page.getByRole('link', { name: 'LinkedIn' }).boundingBox();
  const gitHub = await page.getByRole('link', { name: 'GitHub' }).boundingBox();
  const identity = await page.getByRole('heading', { name: 'Andre Sudi Yudatama' }).locator('..').boundingBox();
  expect(Math.abs(nav.x + nav.width / 2 - 160)).toBeLessThan(2);
  expect(linkedIn.x + linkedIn.width).toBeLessThanOrEqual(nav.x);
  expect(nav.x + nav.width).toBeLessThanOrEqual(gitHub.x);
  expect(identity.y + identity.height).toBeLessThan(105);

  await page.getByRole('button', { name: 'Projects', exact: true }).click();
  const projectsMenu = page.getByRole('region', { name: 'Projects menu' });
  await expect(projectsMenu).toBeVisible();
  const menu = await projectsMenu.boundingBox();
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(320);
});

test('the mobile statistics line stays below the identity', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setSail(page, '?quality=low&stats=1');
  const stats = page.locator('#stats');
  await expect(stats).toBeVisible();
  const statsBox = await stats.boundingBox();
  const identity = await page.getByRole('heading', { name: 'Andre Sudi Yudatama' }).locator('..').boundingBox();
  expect(statsBox.y).toBeGreaterThanOrEqual(identity.y + identity.height);
});

test('on desktop the hero identity clears the village peak at start and fades out when sailing away', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop viewport clearance check');
  await page.setViewportSize({ width: 1288, height: 677 });
  await setSail(page, '?quality=low');

  const identity = page.getByRole('heading', { name: 'Andre Sudi Yudatama' }).locator('..');
  await expect(identity).toHaveCSS('opacity', '1');
  const box = await identity.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(115);

  await page.evaluate(() => window.placeBoat(4, 35));
  await expect(identity).toHaveCSS('opacity', '0');

  await page.evaluate(() => window.placeBoat(4, -4));
  await expect(identity).toHaveCSS('opacity', '1');
});

test('under reduced motion the hero identity hides immediately when sailing away', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop reduced motion check');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');

  const identity = page.getByRole('heading', { name: 'Andre Sudi Yudatama' }).locator('..');
  await expect(identity).toHaveCSS('opacity', '1');
  await page.evaluate(() => window.placeBoat(4, 35));
  const opacity = await identity.evaluate(node => getComputedStyle(node).opacity);
  expect(opacity).toBe('0');
});
