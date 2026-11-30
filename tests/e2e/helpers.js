// Shared by the specs. Playwright refuses a spec that imports another spec.
import { expect } from '@playwright/test';

/** The game's own description of its state (see window.render_game_to_text in src/main.js). */
export const snap = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

/** Runs the simulation forward deterministically, without waiting for real frames. */
export const advance = (page, ms) => page.evaluate((t) => window.advanceTime(t), ms);

export async function setSail(page, query = '') {
  await page.goto('/' + query);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
}

/** Sails from the bay mouth (4, -4) north-west to the workshop pier (-1, -22). */
export async function sailToIslandDock(page) {
  await page.keyboard.down('KeyW');
  await advance(page, 1300);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyA');
  await advance(page, 450);
  await page.keyboard.up('KeyA');
  await expect(page.getByRole('button', { name: 'Enter workshop' })).toBeVisible();
}

export async function sailToDock(page) {
  await setSail(page);
  await sailToIslandDock(page);
}

export async function enterWorkshop(page) {
  await sailToDock(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  // The key that opened the door must not also press the radio.
  expect((await snap(page)).radio).toBe('idle');
}
