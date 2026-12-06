import { test, expect } from '@playwright/test';
import { setSail } from './helpers.js';

test('?view=resume opens directly in text mode without downloading Three.js and preserves query on Return to harbor', async ({ page }) => {
  let fetchedThree = false;
  await page.route('**/vendor-three*.js', async (route) => {
    fetchedThree = true;
    await route.continue();
  });

  await page.goto('/?view=resume&quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.locator('#experience')).toContainText('Mekari (Jurnal)');
  await expect(page.locator('#print-resume')).toBeVisible();
  expect(fetchedThree).toBe(false);

  await page.locator('#return-harbor').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  expect(fetchedThree).toBe(true);
  expect(new URL(page.url()).searchParams.get('view')).toBeNull();
  expect(new URL(page.url()).searchParams.get('quality')).toBe('low');
  await expect(page.getByRole('main')).toHaveCount(1);
});

test('Resume pill opens full resume from sailing, About links to resume, and Contact copies email gracefully', async ({ page }) => {
  await setSail(page, '?quality=low');
  await expect(page.getByRole('main')).toHaveCount(1);
  await page.locator('#open-resume').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  expect(new URL(page.url()).searchParams.get('view')).toBe('resume');

  await page.locator('#return-harbor').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // House dock -> About panel -> Open full resume
  expect(await page.evaluate(() => window.placeBoat(3, -29))).toBe(true);
  await page.locator('#open-about').click();
  await expect(page.locator('#project-panel')).toContainText('Mekari (Jurnal)');
  await page.locator('#panel-resume').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  await page.locator('#return-harbor').click();

  // Lighthouse dock -> Contact panel -> Copy email (simulate rejected clipboard & execCommand to verify fallback)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('blocked')) },
    });
    document.execCommand = () => false;
  });
  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);
  await page.locator('#open-contact').click();
  await expect(page.locator('#panel-email')).toHaveAttribute('href', 'mailto:andresudiy@gmail.com');
  await page.locator('#panel-copy-email').click();
  await expect(page.locator('#project-panel [data-copy-status]')).toContainText('andresudiy@gmail.com');
});

test('copy-status live region stays in the accessibility tree when empty, and mobile Resume nav does not cover section headings', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?view=resume&quality=low');
  const status = page.locator('.hero [data-copy-status]');
  await expect(status).not.toHaveCSS('display', 'none');

  await page.locator('.site-header nav a[href="#experience"]').click();
  const headerBox = await page.locator('.site-header').boundingBox();
  const headingBox = await page.locator('#experience-title').boundingBox();
  expect(headingBox.y).toBeGreaterThanOrEqual(0);
  if (await page.locator('.site-header').evaluate((el) => getComputedStyle(el).position === 'sticky')) {
    expect(headingBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height - 1);
  }
});

test('tall phone keeps 44px nav pills and short phone keeps Resume clear of top bar, bell note, help, and docked captions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setSail(page, '?quality=low');
  const navPillBox = await page.locator('#nav-about').boundingBox();
  expect(navPillBox.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#open-resume')).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  const resumeBox = await page.locator('#open-resume').boundingBox();
  const bellBox = await page.getByRole('button', { name: 'Ring bell' }).boundingBox();
  expect(resumeBox.y).toBeGreaterThan(500);
  expect(resumeBox.x + resumeBox.width).toBeLessThan(bellBox.x);

  // Undocked #help (desktop) and #bell-note (all devices) must sit clear above bottom-left #open-resume.
  const helpVisible = await page.locator('#help').isVisible();
  if (helpVisible) {
    const helpBox = await page.locator('#help').boundingBox();
    expect(helpBox.y + helpBox.height).toBeLessThanOrEqual(resumeBox.y);
  }
  await page.getByRole('button', { name: 'Ring bell' }).click();
  await expect(page.locator('#bell-note')).toContainText('Bell rung');
  const noteBox = await page.locator('#bell-note').boundingBox();
  const resumeStillVisible = await page.locator('#open-resume').isVisible();
  if (resumeStillVisible) {
    expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(resumeBox.y);
  }

  expect(await page.evaluate(() => window.placeBoat(3, -29))).toBe(true);
  await expect(page.locator('#open-resume')).toBeHidden();
});
