import { test, expect } from '@playwright/test';

async function expectTextPage(page) {
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Andre');
  for (const id of ['profile', 'projects', 'contact']) {
    await page.locator(`nav a[href="#${id}"]`).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await expect(page.locator('#projects a[href^="https://github.com/andresudi/"]')).toHaveCount(7);
  await expect(page.locator('a[href="https://www.linkedin.com/in/andresudi/"]').first()).toBeVisible();
  await expect(page.locator('a[href="https://github.com/andresudi"]').first()).toBeVisible();
}

test('default route opens into the 3D harbor with Text version reachable', async ({ page }) => {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await expect(page.locator('.island-social a[aria-label="LinkedIn"]')).toBeVisible();
  await expect(page.locator('.island-social a[aria-label="GitHub"]')).toBeVisible();

  await page.locator('#nav-text').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  await expectTextPage(page);
  await page.locator('#return-harbor').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('no horizontal scroll at 320 px in text version', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await page.locator('#nav-text').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the full text page and all links work without JavaScript', async ({ page }) => {
    await page.goto('/');
    await expectTextPage(page);
  });
});
