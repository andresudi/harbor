import { test, expect } from '@playwright/test';
import { snap, advance, enterWorkshop } from './helpers.js';

const label = (page, id) => page.locator(`[data-label="${id}"]`);
const ANSWER = 'invoice-worker receives order.paid from checkout-api.';

test('the pulse reaches invoice-worker and the answer is readable', async ({ page }) => {
  await enterWorkshop(page);
  await expect(page.locator('#trace-tag')).toHaveText('Example trace');
  for (const id of ['checkout-api', 'invoice-worker', 'email-worker']) await expect(label(page, id)).toContainText(id);
  await expect(page.locator('#explore')).toBeHidden();
  await page.keyboard.press('Enter');
  expect((await snap(page)).radio).toBe('playing');
  await advance(page, 1600);
  expect((await snap(page)).radio).toBe('answered');
  await expect(label(page, 'checkout-api')).toContainText('Publishes order.paid');
  await expect(label(page, 'invoice-worker')).toContainText('Receives order.paid');
  await expect(label(page, 'email-worker')).toContainText('Not subscribed');
  await expect(page.locator('#answer')).toHaveText(ANSWER);
  await expect(page.getByRole('button', { name: 'Explore the project' })).toBeVisible();
  await expect(page.locator('#radio')).toHaveText('Ask again');
  await page.screenshot({ path: `artifacts/workshop-${test.info().project.name}.png` });
});

test('pressing Enter again mid-pulse does not restart it', async ({ page }) => {
  await enterWorkshop(page);
  await page.keyboard.press('Enter');
  await advance(page, 800);
  await page.keyboard.press('Enter');
  await advance(page, 800);
  expect((await snap(page)).radio).toBe('answered');
});

test('Ask again replays the scene', async ({ page }) => {
  await enterWorkshop(page);
  await page.keyboard.press('Enter');
  await advance(page, 1600);
  await page.getByRole('button', { name: 'Ask again' }).click();
  expect((await snap(page)).radio).toBe('playing');
  await expect(page.locator('#answer')).toBeHidden();
});

test('tapping the scene also asks the question', async ({ page }) => {
  await enterWorkshop(page);
  const box = await page.locator('#sea').boundingBox();
  // Near the top of the canvas, clear of the buttons along the bottom.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.2);
  expect((await snap(page)).radio).toBe('playing');
});

test('reduced motion shows the answer at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWorkshop(page);
  await page.keyboard.press('Enter');
  await advance(page, 16); // one simulation step: far too short for the 1600 ms pulse
  expect((await snap(page)).radio).toBe('answered');
  await expect(page.locator('#answer')).toHaveText(ANSWER);
  await expect(label(page, 'invoice-worker')).toContainText('Receives order.paid');
});

test('the answer is a live region that exists before it speaks', async ({ page }) => {
  await enterWorkshop(page);
  await expect(page.locator('#answer')).toHaveText('');
  expect(await page.locator('#answer').evaluate((node) => getComputedStyle(node).display)).not.toBe('none');
});

for (const size of [{ width: 320, height: 640 }, { width: 844, height: 390 }]) {
  test(`labels stay on screen after resizing to ${size.width}×${size.height}`, async ({ page }) => {
    await enterWorkshop(page);
    await page.keyboard.press('Enter');
    await advance(page, 1600);
    await page.setViewportSize(size);
    for (const id of ['checkout-api', 'invoice-worker', 'email-worker'])
      await expect(label(page, id)).toBeInViewport({ ratio: 1 });
    // On screen is not enough: each tag must sit against its own machine at the new size.
    await expect.poll(async () => {
      const { anchors } = await snap(page);
      const canvas = await page.locator('#sea').boundingBox();
      const gaps = [];
      for (const [id, anchor] of Object.entries(anchors)) {
        const box = await label(page, id).boundingBox();
        const edge = anchor.below ? box.y - canvas.y : box.y + box.height - canvas.y;
        gaps.push(Math.abs(edge - anchor.y));
      }
      return Math.max(...gaps);
    }).toBeLessThan(8);
  });
}
