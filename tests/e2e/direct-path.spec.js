import { test, expect } from '@playwright/test';

async function expectDirectPath(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Andre');
  for (const id of ['profile', 'projects', 'contact']) {
    await page.locator(`nav a[href="#${id}"]`).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  await expect(page.locator('#projects a[href^="https://github.com/andresudi/"]')).toHaveCount(7);
  await expect(page.locator('a[href="https://www.linkedin.com/in/andresudi/"]').first()).toBeVisible();
  await expect(page.locator('a[href="https://github.com/andresudi"]').first()).toBeVisible();
}

test('profile, projects and contact are reachable before Set sail', async ({ page }) => {
  await expectDirectPath(page);
  await expect(page.getByRole('button', { name: 'Set sail' })).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'profile');
  await expect(page.locator('#harbor')).toBeHidden();
});

test('no horizontal scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the same links work', async ({ page }) => {
    await expectDirectPath(page);
  });
});
