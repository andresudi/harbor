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

test('default route opens into the 3D harbor without a Text version button in the bottom bar', async ({ page }) => {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await expect(page.locator('.island-identity strong')).toHaveText('Andre Sudi Yudatama');
  await expect(page.locator('.island-identity span')).toHaveText('Software engineer');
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
