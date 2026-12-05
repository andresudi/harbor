// tests/e2e/stage2-nav.spec.js — Stage 2 direct entry, thin overlay, 7-project menu, autopilot & text version
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('default route / opens directly into 3D with LinkedIn and GitHub reachable while loading', async ({ page }) => {
  let releaseThree;
  const held = new Promise((resolve) => { releaseThree = resolve; });
  await page.route('**/vendor-three*.js', async (route) => {
    await held;
    await route.continue();
  });

  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'loading');
  await expect(page.locator('.site-header')).toBeHidden();
  await expect(page.locator('.island-social a[aria-label="LinkedIn"]')).toBeVisible();
  await expect(page.locator('.island-social a[aria-label="GitHub"]')).toBeVisible();

  releaseThree();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await expect(page.locator('#nav-about')).toBeVisible();
  await expect(page.locator('#nav-projects')).toBeVisible();
  await expect(page.locator('#nav-contact')).toBeVisible();
});

test('Projects menu describes all 7 projects in 3 groups and closes cleanly on Escape', async ({ page }) => {
  await setSail(page, '?quality=low');
  const navBox = await page.locator('.island-nav').boundingBox();
  const vp = page.viewportSize();
  // Top-centered header navigation on both desktop and phone:
  // desktop uses frosted glass pill; narrow mobile uses minimal floating links.
  expect(navBox.y).toBeLessThan(120);
  expect(Math.abs((navBox.x + navBox.width / 2) - vp.width / 2)).toBeLessThan(8);
  const navBg = await page.locator('.island-nav').evaluate((el) => getComputedStyle(el).backgroundColor);
  if (vp.width >= 820) expect(navBg).not.toBe('rgba(0, 0, 0, 0)');
  else expect(navBg).toBe('rgba(0, 0, 0, 0)');

  await page.locator('#nav-projects').click();
  const menu = page.locator('#projects-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toBeInViewport({ ratio: 1 });
  const activeBg = await page.locator('#nav-projects').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(activeBg).not.toBe('rgba(0, 0, 0, 0)');
  const menuBox = await menu.boundingBox();
  expect(menuBox.y).toBeGreaterThanOrEqual(navBox.y + navBox.height);
  await expect(menu.locator('.projects-group-label')).toHaveText(['Developer Tools', '3D & Apps', 'Blockchain']);
  await expect(menu.locator('.project-item')).toHaveCount(7);
  await expect(menu.locator('.project-item-summary')).toHaveCount(7);
  await expect(menu.getByRole('button', { name: 'Sail to Repo Q&A MCP', exact: true }))
    .toHaveAccessibleDescription('Trace an event across repositories.');
  await expect(page.locator('.island-identity')).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.locator('#nav-projects')).toBeFocused();
  await expect(page.locator('.island-identity')).toBeVisible();
});

test('Projects scrolls inside the menu on a short screen and the last project stays keyboard reachable', async ({ page }) => {
  for (const viewport of [{ width: 320, height: 650 }, { width: 600, height: 280 }]) {
    await page.setViewportSize(viewport);
    await setSail(page, '?quality=low');
    await page.locator('#nav-projects').press('Enter');
    const menu = page.locator('#projects-menu');
    await expect(menu).toBeInViewport({ ratio: 1 });
    expect(await menu.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    const last = menu.getByRole('button', { name: 'Sail to DIndieMusicStreaming', exact: true });
    await last.focus();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.99 });
    expect(await menu.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  }
});

test('the first touch hint waits for movement and stays dismissed after a project visit', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'touch onboarding');
  await setSail(page, '?quality=low');
  const hint = page.getByText('Slide and hold to steer', { exact: true });
  await expect(hint).toBeVisible();
  await expect(hint).toBeInViewport({ ratio: 1 });

  const sea = page.locator('#sea');
  const touch = (type, clientY) => sea.dispatchEvent(type, {
    pointerId: 42, pointerType: 'touch', isPrimary: true, button: 0, clientX: 185, clientY,
  });
  await touch('pointerdown', 630);
  await advance(page, 100);
  await touch('pointermove', 629);
  await advance(page, 100);
  await touch('pointerup', 629);
  await expect(hint).toBeVisible();

  await page.getByRole('button', { name: 'Ring bell' }).tap();
  await expect(page.locator('#bell-note')).toContainText('Bell rung');
  await expect(hint).toBeVisible();

  await page.locator('#nav-projects').tap();
  await expect(hint).toBeHidden();
  await page.locator('#projects-menu button[data-project="palembang-3d"]').tap();
  await expect(hint).toBeHidden();
  await advance(page, 12000);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  await page.getByRole('button', { name: 'Back to boat' }).tap();
  // Leave the dock so the initial sailing hint is eligible again.
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  await expect(hint).toBeVisible();

  const before = (await snap(page)).boat;
  await touch('pointerdown', 630);
  await touch('pointermove', 570);
  await advance(page, 350);
  await touch('pointerup', 570);
  expect((await snap(page)).boat.z).toBeLessThan(before.z);
  await expect(hint).toBeHidden();
  await page.locator('#nav-projects').tap();
  await page.locator('#projects-menu button[data-project="palembang-3d"]').tap();
  await advance(page, 12000);
  await page.getByRole('button', { name: 'Back to boat' }).tap();
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  await expect(hint).toBeHidden();
});

test('autopilot sails to Contact, cancels on manual input, and opens Repo Q&A MCP at the radio', async ({ page }) => {
  await setSail(page, '?quality=low');

  // Start autopilot to the far lighthouse, then cancel mid-way with a steering key.
  await page.locator('#nav-contact').click();
  expect((await snap(page)).autopilot).toBe('lighthouse');
  await advance(page, 600);
  await page.locator('#sea').focus();
  await page.keyboard.down('KeyD');
  await advance(page, 100);
  await page.keyboard.up('KeyD');
  expect((await snap(page)).autopilot).toBeNull();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Now let autopilot finish to Contact and open the Contact panel.
  await page.locator('#nav-contact').click();
  await advance(page, 12000);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'panel');
  await expect(page.locator('#panel-title')).toHaveText('Get in touch');
  await page.getByRole('button', { name: 'Back to boat' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Choosing Repo Q&A MCP sails to the workshop and lands on the radio (not straight in the panel).
  await page.locator('#nav-projects').click();
  await page.locator('#projects-menu button[data-project="repo-qa-mcp"]').click();
  await advance(page, 12000);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  await expect(page.locator('#radio')).toBeFocused();
});

test('the Workshop lantern pulses on approach, steadies near the pier, and clears when sailing ends', async ({ page }) => {
  // Let advance() drive the pulse and the boat so neither depends on the browser's frame rate.
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(5, 16))).toBe(true);
  const lantern = async () => (await snap(page)).workshopLantern;
  const chooseProject = async (id) => {
    await page.locator('#nav-projects').click();
    await page.locator(`#projects-menu button[data-project="${id}"]`).click();
    await advance(page, 0);
  };
  const steer = async () => {
    await page.locator('#sea').focus();
    await page.keyboard.down('KeyD');
    await advance(page, 100);
    await page.keyboard.up('KeyD');
  };

  expect(await lantern()).toEqual({ active: false, intensity: 0 });
  await chooseProject('repo-qa-mcp');
  const first = await lantern();
  expect(first.active).toBe(true);
  await advance(page, 800);
  expect(Math.abs((await lantern()).intensity - first.intensity)).toBeGreaterThan(0.05);
  await steer();
  expect(await lantern()).toEqual({ active: false, intensity: 0 });

  await chooseProject('palembang-3d');
  expect(await lantern()).toEqual({ active: false, intensity: 0 });
  await steer();

  expect(await page.evaluate(() => window.placeBoat(-1, -15))).toBe(true);
  await chooseProject('mysql-mcp-go');
  const near = await lantern();
  expect(near.active).toBe(true);
  expect(near.intensity).toBeGreaterThan(0);
  await advance(page, 260);
  expect(await lantern()).toEqual(near);
  await advance(page, 1000);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  await expect(page.getByRole('region', { name: 'Cargo Ledger' })).toBeVisible();
  expect(await lantern()).toEqual({ active: false, intensity: 0 });
});

test('reduced motion jumps straight to a destination without sailing animation', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  if (isMobile) {
    const hint = page.getByText('Slide and hold to steer', { exact: true });
    await expect(hint).toBeVisible();
    await expect(hint).toHaveCSS('animation-name', 'none');
  }

  await page.locator('#nav-projects').click();
  await page.locator('#projects-menu button[data-project="palembang-3d"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).activeExhibit).toBe('ampera');
  await expect(page.locator('#exhibit-hud a[href="https://andresudi.github.io/palembang-3d/"]')).toBeVisible();
  await expect(page.locator('#exhibit-hud a[href="https://github.com/andresudi/palembang-3d"]')).toBeVisible();
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Explore the project' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'panel');
  await expect(page.locator('#panel-title')).toHaveText('Palembang 3D');

  await page.locator('#panel-back').click();
  await page.locator('#nav-projects').click();
  await page.locator('#projects-menu button[data-project="repo-qa-mcp"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  expect((await snap(page)).workshopLantern).toEqual({ active: false, intensity: 0 });
});

test('shared docks show distinct actions and About opens the Software Engineer summary', async ({ page }) => {
  await setSail(page, '?quality=low');

  // Lighthouse dock: Contact + 2 blockchain demos.
  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);
  await expect(page.locator('#open-contact')).toBeVisible();
  await expect(page.locator('#voting-contract')).toBeVisible();
  await expect(page.locator('#music-stream')).toBeVisible();

  // House dock: About + Yoga Fieldbook pose study.
  expect(await page.evaluate(() => window.placeBoat(3, -29))).toBe(true);
  await expect(page.locator('#open-about')).toBeVisible();
  await expect(page.locator('#pose-study')).toBeVisible();
  await page.locator('#open-about').click();
  await expect(page.locator('#project-panel')).toContainText('Software Engineer');
  await expect(page.locator('#project-panel')).toContainText('7+ years');
  await page.locator('#panel-close').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Workshop dock: Enter workshop + Cargo ledger.
  expect(await page.evaluate(() => window.placeBoat(-1, -22))).toBe(true);
  await expect(page.locator('#enter-workshop')).toBeVisible();
  await expect(page.locator('#cargo-ledger')).toBeVisible();
});
