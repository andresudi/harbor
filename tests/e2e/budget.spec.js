// tests/e2e/budget.spec.js — the webServer has already built dist/
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

test('all JavaScript together stays within 250 kB gzipped', () => {
  const dir = 'dist/assets';
  const total = readdirSync(dir).filter((f) => f.endsWith('.js'))
    .reduce((sum, f) => sum + gzipSync(readFileSync(`${dir}/${f}`)).length, 0);
  expect(total).toBeLessThanOrEqual(250 * 1024);
});
