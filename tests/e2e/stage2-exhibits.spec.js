// tests/e2e/stage2-exhibits.spec.js — Phase B coastal life & all 6 Phase C interactive exhibits
import { test, expect } from '@playwright/test';
import { advance, setSail, snap } from './helpers.js';

test('western fisherman moves while player is still, and eastern fish split once per visit', async ({ page }) => {
  await setSail(page, '?quality=low');
  const start = await snap(page);
  await advance(page, 6000);
  const later = await snap(page);
  expect(
    Math.hypot(later.fisherman.x - start.fisherman.x, later.fisherman.z - start.fisherman.z),
  ).toBeGreaterThan(1);

  // Approach eastern fish school near [39, -37] -> triggers once.
  expect(await page.evaluate(() => window.placeBoat(39, -32))).toBe(true);
  await advance(page, 400);
  expect((await snap(page)).fish.triggers).toBe(1);

  // Stay within reset radius -> does not re-trigger.
  await advance(page, 4500);
  expect((await snap(page)).fish.triggers).toBe(1);

  // Move far away (> 10u) then return -> triggers a second time.
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  await advance(page, 200);
  expect(await page.evaluate(() => window.placeBoat(39, -32))).toBe(true);
  await advance(page, 400);
  expect((await snap(page)).fish.triggers).toBe(2);
});

test('MySQL cargo ledger and Yoga Warrior II pose study work cleanly from their docks', async ({ page }, info) => {
  const shaderErrors = [];
  page.on('console', message => {
    if (message.type() === 'error' && /shader/i.test(message.text())) shaderErrors.push(message.text());
  });
  await setSail(page, '?quality=low');

  // MySQL MCP Go at workshop dock
  expect(await page.evaluate(() => window.placeBoat(-1, -22))).toBe(true);
  await page.locator('#cargo-ledger').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).exhibit).toMatchObject({ queried: false });
  const cargoHud = page.locator('#exhibit-hud');
  const details = cargoHud.getByText('Ledger details', { exact: true });
  const rows = cargoHud.getByRole('list');
  await expect(rows).toBeHidden();
  await cargoHud.getByRole('button', { name: 'Which cargo is still waiting?' }).click();
  expect((await snap(page)).exhibit).toMatchObject({ queried: true, waitingIds: ['C-07'] });
  const result = cargoHud.getByRole('status');
  await expect(result).toHaveText('C-07 is still waiting at the workshop dock.');
  await expect(rows).toBeHidden();
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-mysql-${info.project.name}.png`, animations: 'disabled' });
  }
  await details.press('Enter');
  await expect(rows).toBeVisible();
  await expect(rows.getByText('C-07 · Workshop dock')).toBeVisible();
  await expect(rows.getByText('C-12 · Docked boat')).toBeVisible();
  await expect(cargoHud.getByRole('link', { name: /view source/i })).toBeVisible();
  await details.click();
  await expect(rows).toBeHidden();
  await expect(result).toContainText('C-07');
  await page.getByRole('button', { name: 'Back to boat' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Re-opening resets ledger cleanly
  await page.locator('#cargo-ledger').click();
  expect((await snap(page)).exhibit).toMatchObject({ queried: false });
  await expect(rows).toBeHidden();
  await expect(result).toBeEmpty();
  await page.getByRole('button', { name: 'Back to boat' }).click();

  // Yoga Fieldbook at house dock
  expect(await page.evaluate(() => window.placeBoat(3, -29))).toBe(true);
  const boatBefore = (await snap(page)).boat;
  await page.locator('#pose-study').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  const beforeDeg = (await snap(page)).exhibit.degrees;
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Rotate right' }).click();
  await advance(page, 500);
  expect((await snap(page)).exhibit.degrees).not.toBe(beforeDeg);
  await expect(page.locator('#exhibit-hud a[href="https://yoga-fieldbook.netlify.app/poses"]')).toBeVisible();
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-yoga-${info.project.name}.png`, animations: 'disabled' });
  }
  await page.getByRole('button', { name: 'Back to boat' }).click();
  expect((await snap(page)).boat).toMatchObject({ x: boatBefore.x, z: boatBefore.z });
  expect(shaderErrors).toEqual([]);
});

test('Palembang 3D Ampera lift and Wilwatikta candi bentar exhibits run full cycles', async ({ page }, info) => {
  const shaderErrors = [];
  page.on('console', message => {
    if (message.type() === 'error' && /shader/i.test(message.text())) shaderErrors.push(message.text());
  });
  await setSail(page, '?quality=low');

  // Palembang 3D at Ampera pier
  expect(await page.evaluate(() => window.placeBoat(6, -16))).toBe(true);
  await page.locator('#open-ampera').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Raise the span' }).click();
  await advance(page, 2200);
  expect((await snap(page)).exhibit).toMatchObject({ phase: 'passing', spanLift: 1 });
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-ampera-${info.project.name}.png`, animations: 'disabled' });
  }
  await advance(page, 8000);
  expect((await snap(page)).exhibit.cycles).toBe(1);
  await page.getByRole('button', { name: 'Back to boat' }).click();

  // Wilwatikta at summit gate dock
  expect(await page.evaluate(() => window.placeBoat(2, -82))).toBe(true);
  await page.locator('#open-wilwatikta').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).exhibit).toMatchObject({ phase: 'outside', lampsLit: false });
  await page.locator('#exhibit-hud').getByRole('button', { name: /Walk through/i }).click();
  await advance(page, 2400);
  expect((await snap(page)).exhibit).toMatchObject({ phase: 'courtyard', lampsLit: true, walkProgress: 1 });
  await expect(page.locator('#exhibit-hud a[href="https://github.com/andresudi/wilwatikta"]')).toBeVisible();
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-wilwatikta-${info.project.name}.png`, animations: 'disabled' });
  }
  await page.getByRole('button', { name: 'Back to boat' }).click();
  expect(shaderErrors).toEqual([]);
});

test('Blockchain lighthouse exhibits enforce 1-vote guard and 90/10 token split', async ({ page }, info) => {
  const shaderErrors = [];
  page.on('console', message => {
    if (message.type() === 'error' && /shader/i.test(message.text())) shaderErrors.push(message.text());
  });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);

  // Voting Smart Contract
  await page.locator('#voting-contract').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Vote Option A' }).click();
  await advance(page, 1000);
  expect((await snap(page)).exhibit).toMatchObject({ hasVoted: true, blocked: false, counts: { a: 4, b: 2 } });
  // Second vote blocked without mutating counts
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Vote Option B' }).click();
  expect((await snap(page)).exhibit).toMatchObject({ hasVoted: true, blocked: true, counts: { a: 4, b: 2 } });
  await expect(page.locator('#exhibit-hud')).toContainText(/Already voted/i);
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-voting-${info.project.name}.png`, animations: 'disabled' });
  }
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Reset demo' }).click();
  expect((await snap(page)).exhibit).toMatchObject({ hasVoted: false, blocked: false, counts: { a: 3, b: 2 } });
  await page.getByRole('button', { name: 'Back to boat' }).click();

  // DIndieMusicStreaming
  await page.locator('#music-stream').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  await page.locator('#exhibit-hud').getByRole('button', { name: 'Pay 10 tokens' }).click();
  await advance(page, 4000);
  expect((await snap(page)).exhibit).toMatchObject({ paid: true, artistTokens: 9, platformTokens: 1 });
  if (info.project.name !== 'iphone') {
    await page.screenshot({ path: `artifacts/exhibit-music-${info.project.name}.png`, animations: 'disabled' });
  }
  await page.getByRole('button', { name: 'Back to boat' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  expect(shaderErrors).toEqual([]);
});
