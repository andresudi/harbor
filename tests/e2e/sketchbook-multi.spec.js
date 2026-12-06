import { test, expect } from '@playwright/test';
import { advance, setSail } from './helpers.js';
import { blockExhibit } from './bundle.js';

test('?view=resume opens all 4 sketchbook spreads without downloading Three.js and restores focus', async ({ page }) => {
  let fetchedThree = false;
  await page.route('**/vendor-three*.js', async (route) => {
    fetchedThree = true;
    await route.continue();
  });

  await page.goto('/?view=resume&quality=low');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'text');
  await expect(page.locator('.sketchbook-intro')).toBeVisible();
  await expect(page.locator('#projects a[href^="https://github.com/andresudi/"]')).toHaveCount(7);

  const dialog = page.locator('#sketchbook-panel');
  const expected = [
    { id: 'harbor', badge: 'Harbor (This Site)', counter: '4 / 4', source: 'https://github.com/andresudi/harbor' },
    { id: 'repo-qa-mcp', badge: 'Repo Q&A MCP', counter: '1 / 4', source: 'https://github.com/andresudi/repo-qa-mcp' },
    { id: 'mysql-mcp-go', badge: 'MySQL MCP Go', counter: '2 / 4', source: 'https://github.com/andresudi/mysql-mcp-go' },
    { id: 'palembang-3d', badge: 'Palembang 3D', counter: '3 / 4', source: 'https://github.com/andresudi/palembang-3d' },
  ];

  for (const item of expected) {
    const trigger = page.locator(`[data-open-sketchbook="${item.id}"]`);
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#sketchbook-project')).toHaveText(item.badge);
    await expect(dialog.locator('#sketchbook-counter')).toHaveText(item.counter);
    await expect(dialog.locator('#sketchbook-close')).toHaveText('Back to resume');
    await expect(dialog.locator('svg[viewBox="0 0 360 116"]')).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'View source' })).toHaveAttribute('href', item.source);
    await dialog.locator('#sketchbook-close').click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }

  expect(fetchedThree).toBe(false);

  // Print stylesheet hides the sketchbook intro bar, inline triggers, and an open dialog itself.
  await page.locator('[data-open-sketchbook="repo-qa-mcp"]').click();
  await expect(dialog).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.sketchbook-intro')).toBeHidden();
  await expect(page.locator('[data-open-sketchbook="repo-qa-mcp"]')).toBeHidden();
  await expect(dialog).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await dialog.locator('#sketchbook-close').click();
  await expect(dialog).toBeHidden();
});

test('Prev/Next buttons and Arrow keys wrap across all 4 spreads and reset scroll position', async ({ page }) => {
  await page.goto('/?view=resume&quality=low');
  const dialog = page.locator('#sketchbook-panel');
  await page.locator('[data-open-sketchbook="repo-qa-mcp"]').click();
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('1 / 4');

  // Scroll inside reading body, verify Next resets scrollTop to 0.
  await dialog.locator('.sketchbook-reading').evaluate((el) => { el.scrollTop = 120; });
  await dialog.locator('#sketchbook-next').click();
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('2 / 4');
  await expect(dialog.locator('#sketchbook-project')).toHaveText('MySQL MCP Go');
  await expect(dialog).toContainText('SHOW GRANTS FOR CURRENT_USER()');
  expect(await dialog.locator('.sketchbook-reading').evaluate((el) => el.scrollTop)).toBe(0);
  await expect(dialog.locator('a[href*="loom.com"]')).toHaveCount(0);

  // Modified ArrowRight does not flip page; plain ArrowRight advances to Palembang 3D with Live demo.
  await page.keyboard.press('Meta+ArrowRight');
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('2 / 4');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('3 / 4');
  await expect(dialog.locator('#sketchbook-project')).toHaveText('Palembang 3D');
  const liveDemo = dialog.getByRole('link', { name: 'Live demo' });
  await expect(liveDemo).toHaveAttribute('href', 'https://andresudi.github.io/palembang-3d/');

  // Focusing a spread link and pressing ArrowRight twice keeps focus anchored inside the dialog.
  await liveDemo.focus();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('4 / 4');
  await expect(dialog.locator('#sketchbook-project')).toHaveText('Harbor (This Site)');
  await expect(dialog.getByRole('link', { name: 'View source' })).toBeFocused();

  // Wrap forward 4 -> 1 and backward 1 -> 4.
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('1 / 4');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('4 / 4');
  await dialog.locator('#sketchbook-prev').click();
  await expect(dialog.locator('#sketchbook-counter')).toHaveText('3 / 4');

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-open-sketchbook="repo-qa-mcp"]')).toBeFocused();
});

test('in-3D project panel opens sketchbook stacked and Escape keeps the parent panel open with focus restored', async ({ page }) => {
  await blockExhibit(page, 'ampera');
  await blockExhibit(page, 'wilwatikta');
  await setSail(page, '?quality=low');

  const panel = page.locator('#project-panel');
  const panelBtn = page.locator('#panel-sketchbook');
  const book = page.locator('#sketchbook-panel');

  // About panel -> Harbor spread stacked modal
  expect(await page.evaluate(() => window.placeBoat(3, -29))).toBe(true);
  await page.locator('#open-about').click();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeVisible();
  await panelBtn.click();
  await expect(book).toBeVisible();
  await expect(book.locator('#sketchbook-project')).toHaveText('Harbor (This Site)');
  await expect(book.locator('#sketchbook-close')).toHaveText('Back to details');

  await page.keyboard.press('Escape');
  await expect(book).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Palembang 3D panel -> Palembang 3D spread
  expect(await page.evaluate(() => window.placeBoat(6, -16))).toBe(true);
  await page.locator('#open-ampera').click();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeVisible();
  await panelBtn.click();
  await expect(book.locator('#sketchbook-project')).toHaveText('Palembang 3D');
  await book.locator('#sketchbook-close').click();
  await expect(book).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeFocused();
  await page.locator('#panel-close').click();
  await expect(panel).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  // Wilwatikta (no spread) and Contact hide #panel-sketchbook
  expect(await page.evaluate(() => window.placeBoat(2, -82))).toBe(true);
  await page.locator('#open-wilwatikta').click();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeHidden();
  await page.locator('#panel-close').click();
  await expect(panel).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');

  expect(await page.evaluate(() => window.placeBoat(-44, -15))).toBe(true);
  await page.locator('#open-contact').click();
  await expect(panel).toBeVisible();
  await expect(panelBtn).toBeHidden();
  await page.locator('#panel-close').click();
  await expect(panel).toBeHidden();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('320x640 workshop sketchbook keeps toolbar on one row with 44px touch targets and zero overlap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await setSail(page, '?quality=low');
  expect(await page.evaluate(() => window.placeBoat(-1, -22))).toBe(true);
  await page.locator('#enter-workshop').click();
  await page.locator('#radio').click();
  await advance(page, 2500);
  await page.locator('#open-sketchbook').click();

  const dialog = page.locator('#sketchbook-panel');
  await expect(dialog).toBeVisible();

  const prev = await dialog.locator('#sketchbook-prev').boundingBox();
  const counter = await dialog.locator('#sketchbook-counter').boundingBox();
  const next = await dialog.locator('#sketchbook-next').boundingBox();
  const close = await dialog.locator('#sketchbook-close').boundingBox();

  for (const box of [prev, next, close]) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  const midY = (b) => b.y + b.height / 2;
  expect(Math.abs(midY(prev) - midY(close))).toBeLessThan(4);
  expect(Math.abs(midY(next) - midY(close))).toBeLessThan(4);
  expect(Math.abs(midY(counter) - midY(close))).toBeLessThan(4);
  expect(prev.x + prev.width).toBeLessThanOrEqual(counter.x + 0.5);
  expect(counter.x + counter.width).toBeLessThanOrEqual(next.x + 0.5);
  expect(next.x + next.width).toBeLessThanOrEqual(close.x + 0.5);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('sketchbook triggers stay hidden and project GitHub link count stays 7', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.sketchbook-intro')).toBeHidden();
    for (const id of ['repo-qa-mcp', 'mysql-mcp-go', 'palembang-3d', 'harbor']) {
      await expect(page.locator(`[data-open-sketchbook="${id}"]`)).toBeHidden();
    }
    await expect(page.locator('#projects a[href^="https://github.com/andresudi/"]')).toHaveCount(7);
  });
});
