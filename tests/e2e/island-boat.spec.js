// How the player's boat carries itself: a sail that fills and moves in the wind, a hull that leans in a turn.
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

const look = async (page) => (await snap(page)).boatLook;

test('the sails fill as the boat gets under way and slacken when it stops', async ({ page }) => {
  await setSail(page, '?quality=low');
  await advance(page, 100);
  expect((await look(page)).sailFill).toBeLessThan(0.4);
  await page.keyboard.down('KeyW');
  await advance(page, 1500);
  expect((await look(page)).sailFill).toBeGreaterThan(0.9);
  await page.keyboard.up('KeyW');
  await advance(page, 3000);
  expect((await look(page)).sailFill).toBeLessThan(0.4);
});

test('the sail breathes in the wind even while the boat is still', async ({ page }) => {
  await setSail(page, '?quality=low');
  const bellies = [];
  for (let i = 0; i < 12; i++) {
    await advance(page, 400);
    bellies.push((await look(page)).sailBelly);
  }
  expect(Math.min(...bellies)).toBeGreaterThan(0);
  expect(Math.max(...bellies) - Math.min(...bellies)).toBeGreaterThan(0.05);
});

test('the boat leans into a turn and levels out again', async ({ page }) => {
  await setSail(page, '?quality=low');
  await page.keyboard.down('KeyW');
  await advance(page, 800);
  expect(Math.abs((await look(page)).heel)).toBeLessThan(0.01);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyD');
  await advance(page, 150);
  await page.keyboard.up('KeyD');
  expect(Math.abs((await look(page)).heel)).toBeGreaterThan(0.03);
  await advance(page, 1500);
  expect(Math.abs((await look(page)).heel)).toBeLessThan(0.01);
});

test('reduced motion holds the boat in one still pose', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setSail(page, '?quality=low');
  await advance(page, 100);
  const still = await look(page);
  await page.keyboard.down('KeyW');
  await advance(page, 800);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyD');
  await advance(page, 150);
  await page.keyboard.up('KeyD');
  expect(await look(page)).toEqual(still);
  expect(still.heel).toBe(0);
});
