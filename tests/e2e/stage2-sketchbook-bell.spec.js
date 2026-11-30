// tests/e2e/stage2-sketchbook-bell.spec.js — Phase D workshop sketchbook and boat bell greeting
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('workshop opens Behind the Build after the radio answer and returns focus on Escape', async ({ page }, info) => {
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-1, -22))).toBe(true);
  await page.locator('#enter-workshop').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'workshop');
  await expect(page.locator('#open-sketchbook')).toBeHidden();

  // Ask the radio and wait for the pulse to finish.
  await page.locator('#radio').click();
  await advance(page, 2500);
  await expect(page.locator('#open-sketchbook')).toBeVisible();
  await expect(page.locator('#explore')).toBeVisible();

  // Opening the sketchbook does not re-trigger the radio.
  await page.locator('#open-sketchbook').click();
  const dialog = page.locator('#sketchbook-panel');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Behind the Build' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Trade-off' })).toBeVisible();
  await expect(dialog.locator('svg')).toBeVisible();
  const sourceLink = dialog.getByRole('link', { name: 'View source' });
  await expect(sourceLink).toHaveAttribute('href', 'https://github.com/andresudi/repo-qa-mcp');
  const closeBook = dialog.getByRole('button', { name: 'Back to workshop' });
  await expect(closeBook).toBeInViewport();
  const title = dialog.getByRole('heading', { name: 'Behind the Build' });
  await expect(title).toBeInViewport();
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-sketchbook-${info.project.name}.png`, animations: 'disabled' });
  }

  await sourceLink.scrollIntoViewIfNeeded();
  await expect(closeBook).toBeInViewport();
  await expect(sourceLink).toBeInViewport();

  // Closing via Escape returns focus to Open sketchbook and keeps the radio answer intact.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#open-sketchbook')).toBeFocused();
  expect((await snap(page)).radio).toBe('answered');

  if (info.project.name === 'phone') {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator('#open-sketchbook').click();
    await expect(title).toBeInViewport();
    await page.screenshot({ path: 'artifacts/exhibit-sketchbook-phone-320.png', animations: 'disabled' });
    await sourceLink.scrollIntoViewIfNeeded();
    await expect(closeBook).toBeInViewport();
    await expect(sourceLink).toBeInViewport();
    await closeBook.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#open-sketchbook')).toBeFocused();
  }
});

test('boat bell rings far away without dragging, greets the western fisherman nearby, and limits spam', async ({ page }) => {
  await setSail(page, '?quality=low');

  // Ring far away at spawn: rings bell only, boat stays put (no accidental drag steering).
  const startBoat = (await snap(page)).boat;
  await page.locator('#ring-bell').click();
  await advance(page, 100);
  const farSnap = await snap(page);
  expect(farSnap.bell).toMatchObject({ rings: 1, greetings: 0, ringing: true });
  expect(farSnap.boat).toMatchObject({ x: startBoat.x, z: startBoat.z });
  await expect(page.locator('#bell-note')).toContainText('Bell rung across the water');

  // Move next to the western fisherman's current position and let cooldown finish.
  await advance(page, 1200);
  const { fisherman } = await snap(page);
  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);
  // Ensure fisherman is within 18 units (near buoy/west shore at early clock).
  const nearBefore = await snap(page);
  const dist = Math.hypot(nearBefore.fisherman.x - nearBefore.boat.x, nearBefore.fisherman.z - nearBefore.boat.z);
  expect(dist).toBeLessThanOrEqual(18);

  await page.locator('#ring-bell').click();
  const greetedSnap = await snap(page);
  expect(greetedSnap.bell).toMatchObject({ rings: 2, greetings: 1, ringing: true, greeted: true });
  await expect(page.locator('#bell-note')).toContainText('fisherman waves back');

  // Rapid repeat tap during active greeting is ignored.
  await page.locator('#ring-bell').click();
  expect((await snap(page)).bell.rings).toBe(2);

  // Fisherman route continues uninterrupted after the greeting (clear player boat out of yield cone & past 4s buoy stop).
  expect(await page.evaluate(() => window.placeBoat(-30, -8))).toBe(true);
  await advance(page, 8000);
  const afterWave = await snap(page);
  expect(Math.hypot(afterWave.fisherman.x - fisherman.x, afterWave.fisherman.z - fisherman.z)).toBeGreaterThan(2);
});

test('boat bell works cleanly under reduced motion near the stationary fisherman', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);
  await page.locator('#ring-bell').click();
  const s = await snap(page);
  expect(s.bell).toMatchObject({ rings: 1, greetings: 1, ringing: true, greeted: true });
  expect(s.bell.angle).toBeGreaterThan(0);
});
