import { test, expect } from '@playwright/test';
import { snap, advance, setSail, sailToDock, enterWorkshop } from './helpers.js';

test('Enter workshop appears only at the pier', async ({ page }) => {
  await setSail(page);
  await expect(page.locator('#enter-workshop')).toBeHidden();
  await sailToDock(page);
  await expect(page.locator('#caption')).toHaveText('Workshop pier. Enter to see Repo Q&A MCP at work.');
  await page.keyboard.down('KeyA');
  await advance(page, 1500);
  await page.keyboard.up('KeyA');
  await expect(page.locator('#enter-workshop')).toBeHidden();
});

test('Enter on the water opens the workshop with focus on the radio', async ({ page }) => {
  await enterWorkshop(page);
  await expect(page.locator('#radio')).toBeFocused();
  await expect(page.locator('#radio')).toHaveText('Which service receives this event?');
  await expect(page.locator('#enter-workshop')).toBeHidden();
});

test('the Enter workshop button does the same', async ({ page }) => {
  await sailToDock(page);
  await page.getByRole('button', { name: 'Enter workshop' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
});

test('steering keys do not move the boat inside the workshop', async ({ page }) => {
  await enterWorkshop(page);
  const a = (await snap(page)).boat;
  await page.locator('#sea').focus(); // the keys must reach the canvas for this to mean anything
  await page.keyboard.down('KeyD');
  await advance(page, 500);
  await page.keyboard.up('KeyD');
  expect((await snap(page)).boat).toEqual(a);
});

test('Back to boat returns to the same pier with focus on the water', async ({ page }) => {
  await sailToDock(page);
  const before = (await snap(page)).boat;
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Back to boat' }).click();
  const s = await snap(page);
  expect(s).toMatchObject({ mode: 'sailing', nearDock: true });
  expect(s.boat).toEqual(before);
  await expect(page.locator('#sea')).toBeFocused();
});

test('a held Enter does not walk back into the workshop', async ({ page }) => {
  await sailToDock(page);
  await page.locator('#sea').dispatchEvent('keydown', { code: 'Enter', key: 'Enter', repeat: true, bubbles: true });
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('leaving the workshop through the header puts the visitor back on the boat', async ({ page }) => {
  await enterWorkshop(page);
  await page.locator('nav a[href="#projects"]').click();
  await page.getByRole('button', { name: 'Set sail' }).click();
  const s = await snap(page);
  expect(s).toMatchObject({ mode: 'sailing', view: 'harbor', nearDock: true });
  await expect(page.getByRole('button', { name: 'Enter workshop' })).toBeVisible();
  await expect(page.locator('#radio')).toBeHidden();
  await page.keyboard.down('KeyA');
  await advance(page, 300);
  await page.keyboard.up('KeyA');
  expect((await snap(page)).boat.x).toBeLessThan(s.boat.x - 2);
});

test('the pier caption is a live region that exists before it speaks', async ({ page }) => {
  await setSail(page);
  // A region revealed in the same tick as its text is not announced; it has to be rendered first.
  await expect(page.locator('#caption')).toHaveText('');
  expect(await page.locator('#caption').evaluate((node) => getComputedStyle(node).display)).not.toBe('none');
});
