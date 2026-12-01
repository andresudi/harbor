// The six project exhibits load after the harbor is on screen: one at a time in the background,
// the docked pier's first. A press that comes before the code waits for it, then enters once.
import { test, expect } from '@playwright/test';
import { setSail, snap } from './helpers.js';
import { EXHIBIT_MODULES, blockExhibit, entryFile, holdExhibit } from './bundle.js';
import { PLACES } from '../../src/game/island.js';

const dockAt = (page, place) => page.evaluate(([x, z]) => window.placeBoat(x, z), [PLACES[place].dock.x, PLACES[place].dock.z]);

test('no exhibit code is asked for before the harbor is on screen', async ({ page }) => {
  // Stamps the start of the first animation frame after the harbor is up (data-mode turns
  // "sailing" right after the harbor's first draw). No exhibit file may be asked for before it.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (document.body?.dataset.mode !== 'sailing') return;
      observer.disconnect();
      requestAnimationFrame((frameStart) => { window.firstSailingFrame = frameStart; });
    }).observe(document, { subtree: true, attributeFilter: ['data-mode'] }); // runs before <html> exists
  });
  await setSail(page, '?quality=low');
  await expect.poll(() => snap(page).then((s) => s.exhibitsLoaded?.length), { timeout: 15000 }).toBe(6);
  const files = Object.keys(EXHIBIT_MODULES).map(entryFile);
  const timing = await page.evaluate((names) => ({
    frame: window.firstSailingFrame,
    starts: names.map((n) => performance.getEntriesByType('resource').find((e) => e.name.endsWith(n))?.startTime ?? null),
  }), files);
  expect(timing.frame).toBeGreaterThan(0);
  timing.starts.forEach((start, i) => {
    expect(start, files[i]).not.toBeNull();
    expect(start, files[i]).toBeGreaterThanOrEqual(timing.frame);
  });
});

test('all six exhibits arrive in the background without docking anywhere', async ({ page }) => {
  await setSail(page, '?quality=low');
  expect((await snap(page)).nearPlace).toBeNull();
  await expect.poll(() => snap(page).then((s) => s.exhibitsLoaded), { timeout: 15000 })
    .toEqual(['cargo-ledger', 'pose-study', 'ampera', 'wilwatikta', 'voting-contract', 'music-stream']);
});

test('docking at the lighthouse puts its two exhibits next in line', async ({ page }) => {
  const order = [];
  let releaseAll;
  const gate = new Promise((resolve) => { releaseAll = resolve; });
  for (const id of Object.keys(EXHIBIT_MODULES)) {
    await page.route(`**/${entryFile(id)}`, async (route) => {
      order.push(id);
      await gate;
      await route.continue();
    });
  }
  await setSail(page, '?quality=low');
  await expect.poll(() => order.length).toBe(1); // the first in line, held
  expect(await dockAt(page, 'lighthouse')).toBe(true);
  releaseAll();
  await expect.poll(() => order.length, { timeout: 15000 }).toBe(6);
  expect(order[0]).toBe('cargo-ledger');
  expect(order.slice(1, 3).sort()).toEqual(['music-stream', 'voting-contract']);
});

test('an exhibit pressed before its code arrives opens once it does, and only once', async ({ page }) => {
  const pose = await holdExhibit(page, 'pose-study');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'house')).toBe(true);
  await page.locator('#pose-study').click();
  await page.locator('#pose-study').click();
  await pose.requested;
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  expect((await snap(page)).view).toBe('harbor');
  pose.release();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).exhibit).not.toBeNull();
  await page.getByRole('button', { name: 'Back to boat' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('an exhibit whose code fails to load opens its project panel, and the next press tries again', async ({ page }) => {
  await blockExhibit(page, 'voting-contract');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'lighthouse')).toBe(true);
  await page.locator('#voting-contract').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'panel');
  expect((await snap(page)).activePanel).toBe('voting-smart-contract');
  await page.keyboard.press('Escape');
  await expect(page.locator('#voting-contract')).toBeFocused();
  await page.unroute(`**/${entryFile('voting-contract')}`);
  await page.locator('#voting-contract').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).activeExhibit).toBe('voting-contract');
});

test('sailing away while it loads cancels the visit', async ({ page }) => {
  const pose = await holdExhibit(page, 'pose-study');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'house')).toBe(true);
  await page.locator('#pose-study').click();
  await pose.requested;
  expect(await page.evaluate(() => window.placeBoat(4, -4))).toBe(true);
  pose.release();
  await expect.poll(() => snap(page).then((s) => s.exhibitsLoaded.includes('pose-study'))).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('the last exhibit pressed is the one that opens', async ({ page }) => {
  const voting = await holdExhibit(page, 'voting-contract');
  const music = await holdExhibit(page, 'music-stream');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'lighthouse')).toBe(true);
  await page.locator('#voting-contract').click();
  await page.locator('#music-stream').click();
  await voting.requested;
  voting.release();
  await expect.poll(() => snap(page).then((s) => s.exhibitsLoaded.includes('voting-contract'))).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  music.release();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).activeExhibit).toBe('music-stream');
});

// The text version cannot be opened while sailing (its button shows only after a failed load);
// a panel at the same pier is how a visitor leaves sailing and comes back while a load is on the way.
test('a panel opened at the pier while an exhibit loads keeps the visitor on the boat afterwards', async ({ page }) => {
  const voting = await holdExhibit(page, 'voting-contract');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'lighthouse')).toBe(true);
  await page.locator('#voting-contract').click();
  await voting.requested;
  await page.locator('#open-contact').click();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'panel');
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  voting.release();
  await expect.poll(() => snap(page).then((s) => s.exhibitsLoaded.includes('voting-contract'))).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
});

test('the projects menu waits for the exhibit too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const ampera = await holdExhibit(page, 'ampera');
  await setSail(page, '?quality=low');
  await page.locator('#nav-projects').click();
  await page.locator('#projects-menu .project-item', { hasText: 'Palembang' }).click();
  await ampera.requested;
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'sailing');
  ampera.release();
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'exhibit');
  expect((await snap(page)).activeExhibit).toBe('ampera');
});

test('a context lost during a load ignores the late code', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const pose = await holdExhibit(page, 'pose-study');
  await setSail(page, '?quality=low');
  expect(await dockAt(page, 'house')).toBe(true);
  await page.locator('#pose-study').click();
  await pose.requested;
  await page.locator('#sea').dispatchEvent('webglcontextlost');
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'failed');
  pose.release();
  await page.waitForTimeout(300);
  await expect(page.locator('body')).toHaveAttribute('data-mode', 'failed');
  expect(errors).toEqual([]);
});
