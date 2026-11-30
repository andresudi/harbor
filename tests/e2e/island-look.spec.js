// tests/e2e/island-look.spec.js — produces images for a person to judge; asserts only that they were taken
import { test } from '@playwright/test';
import { advance, setSail } from './helpers.js';

for (const tier of ['high', 'low']) {
  test(`island start view, ${tier}`, async ({ page }, info) => {
    await setSail(page, `?quality=${tier}`);
    await advance(page, 200);
    await page.screenshot({ path: `artifacts/island-${info.project.name}-${tier}-start.png` });
  });
  test(`island from the back of the bay, ${tier}`, async ({ page }, info) => {
    await setSail(page, `?quality=${tier}`);
    await page.evaluate(() => window.placeBoat(3, -30));
    await advance(page, 600);
    await page.screenshot({ path: `artifacts/island-${info.project.name}-${tier}-bay.png` });
  });
  test(`island from the east, ${tier}`, async ({ page }, info) => {
    await setSail(page, `?quality=${tier}`);
    await page.evaluate(() => window.placeBoat(44, -20));
    await advance(page, 600);
    await page.screenshot({ path: `artifacts/island-${info.project.name}-${tier}-east.png` });
  });
  test(`island mid-sail with its wake, ${tier}`, async ({ page }, info) => {
    await setSail(page, `?quality=${tier}`);
    await page.keyboard.down('KeyW');
    await advance(page, 900);
    await page.screenshot({ path: `artifacts/island-${info.project.name}-${tier}-wake.png` });
    await page.keyboard.up('KeyW');
  });
}
