import { test, expect } from '@playwright/test';

async function expectStaticPage(page) {
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Andre');
  await expect(page.locator('.hero .kicker')).toHaveText('Software engineer');
  for (const id of ['profile', 'projects', 'contact']) {
    await page.locator(`nav a[href="#${id}"]`).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await expect(page.locator('#projects a[href^="https://github.com/andresudi/"]')).toHaveCount(7);
  await expect(page.locator('a[href="https://www.linkedin.com/in/andresudi/"]').first()).toBeVisible();
  await expect(page.locator('a[href="https://github.com/andresudi"]').first()).toBeVisible();
}

test('default route opens into the 3D harbor with the name centred, not in a top-left card, and no Text version button', async ({ page }) => {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  // The name sits centred under the navigation now; the old identity card sat in the top-left corner.
  const name = page.getByRole('heading', { name: 'Andre Sudi Yudatama' });
  await expect(name).toBeVisible();
  const box = await name.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - page.viewportSize().width / 2)).toBeLessThan(2);
  await expect(page.locator('.island-social a[aria-label="LinkedIn"]')).toBeVisible();
  await expect(page.locator('.island-social a[aria-label="GitHub"]')).toBeVisible();
  await expect(page.locator('#nav-text')).toHaveCount(0);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the full static page and all links work without JavaScript', async ({ page }) => {
    await page.goto('/');
    await expectStaticPage(page);
  });

  test('no horizontal scroll at 320 px without JavaScript', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
