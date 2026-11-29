// Shared by the specs. Playwright refuses a spec that imports another spec.
import { expect } from '@playwright/test';

/** The game's own description of its state (see window.render_game_to_text in src/main.js). */
export const snap = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

/** Runs the simulation forward deterministically, without waiting for real frames. */
export const advance = (page, ms) => page.evaluate((t) => window.advanceTime(t), ms);

export async function setSail(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Set sail' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
}
