import { test, expect } from '@playwright/test';
import { snap, advance, enterWorkshop } from './helpers.js';

async function openPanel(page) {
  await enterWorkshop(page);
  await page.keyboard.press('Enter');
  await advance(page, 1600);
  await page.getByRole('button', { name: 'Explore the project' }).click();
  await expect(page.getByRole('dialog', { name: 'Repo Q&A MCP' })).toBeVisible();
}

test('the panel explains the project and links to its source', async ({ page }) => {
  await openPanel(page);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'panel');
  await expect(page.locator('#project-panel')).toContainText('trace questions across repositories');
  await expect(page.locator('#view-source')).toHaveAttribute('href', 'https://github.com/andresudi/repo-qa-mcp');
});

test('Escape closes the panel and focus returns to Explore the project', async ({ page }) => {
  await openPanel(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#project-panel')).toBeHidden();
  await expect(page.locator('#explore')).toBeFocused();
  // The dialog's close event is dispatched in a later task than the focus is restored.
  await expect.poll(async () => (await snap(page)).mode).toBe('workshop');
  expect(await snap(page)).toMatchObject({ mode: 'workshop', radio: 'answered' });
});

test('Back to boat from the panel returns to the pier', async ({ page }) => {
  await openPanel(page);
  await page.locator('#panel-back').click();
  expect(await snap(page)).toMatchObject({ mode: 'sailing', nearDock: true });
  await expect(page.locator('#sea')).toBeFocused();
});
