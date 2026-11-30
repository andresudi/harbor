import { test, expect } from '@playwright/test';
import { snap, advance } from './helpers.js';

const ANSWER = 'invoice-worker receives order.paid from checkout-api.';

/** Open page to project panel and back, without touching a pointer. */
async function keyboardJourney(page) {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await page.keyboard.down('ArrowUp');
  await advance(page, 1300);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await advance(page, 450);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Enter'); // enter the workshop
  await page.keyboard.press('Enter'); // ask the radio
  await advance(page, 1600);
  await expect(page.locator('#answer')).toHaveText(ANSWER);
  await page.locator('#explore').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#view-source')).toBeVisible();
  await page.locator('#panel-back').focus();
  await page.keyboard.press('Enter');
  expect(await snap(page)).toMatchObject({ mode: 'sailing', nearDock: true });
}

test('the whole journey works with the keyboard alone', async ({ page }) => {
  await keyboardJourney(page);
});

test('the whole journey works with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await keyboardJourney(page);
});

test('help text matches the pointer type', async ({ page, isMobile }) => {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  const desktopHelp = page.locator('#help');
  const touchHelp = page.getByText('Slide and hold to steer', { exact: true });
  if (isMobile) {
    await expect(touchHelp).toBeVisible();
    await expect(desktopHelp).toBeHidden();
    await expect(page.locator('#sea')).toHaveAccessibleDescription('Slide and hold to steer. Lift to stop.');
  } else {
    await expect(desktopHelp).toBeVisible();
    await expect(desktopHelp).toContainText('WASD');
    await expect(touchHelp).toBeHidden();
  }
});

test('?stats=1 shows load time and frame rate', async ({ page }) => {
  await page.goto('/?quality=low&stats=1');
  await expect(page.locator('#stats')).toHaveText(/load \d+ ms · \d+ fps · low/);
});

test('stats stay hidden by default', async ({ page }) => {
  await page.goto('/?quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await expect(page.locator('#stats')).toBeHidden();
});
