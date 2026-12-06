import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from 'vitest';
import { PROFILE, CORE_STRENGTHS, TECHNICAL_SKILLS, EXPERIENCE, EDUCATION } from '../../src/game/catalog.js';
import { copyText } from '../../src/ui/clipboard.js';

const root = path.resolve(import.meta.dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html mirrors every verified CV role, strength, skill group, education, and email without private leaks', () => {
  expect(html).toContain(`mailto:${PROFILE.email}`);
  for (const strength of CORE_STRENGTHS) expect(html).toContain(strength);
  for (const group of TECHNICAL_SKILLS) {
    expect(html).toContain(group.label);
    expect(html).toContain(group.items);
  }
  for (const role of EXPERIENCE) {
    expect(html).toContain(role.company);
    expect(html).toContain(role.period);
    for (const bullet of role.bullets) expect(html).toContain(bullet);
  }
  expect(html).toContain(EDUCATION.institution);
  expect(html).toContain(EDUCATION.program);
  expect(html).toContain(EDUCATION.note);
  expect(html).not.toContain('81296269027');
  expect(html.toLowerCase()).not.toContain('mekari.com');
});

test('index.html includes SVG favicon, referrer policy, and absolute Open Graph / Twitter share assets', () => {
  expect(html).toContain('rel="icon" type="image/svg+xml" href="./favicon.svg"');
  expect(html).toContain('name="referrer" content="strict-origin-when-cross-origin"');
  expect(html).toContain('property="og:image" content="https://andresudi.github.io/harbor/og-harbor.jpg"');
  expect(html).toContain('name="twitter:card" content="summary_large_image"');

  const favicon = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');
  expect(favicon).toContain('<svg');
  expect(favicon).toContain('a.');

  const ogStat = fs.statSync(path.join(root, 'public/og-harbor.jpg'));
  expect(ogStat.size).toBeGreaterThan(10_000);
  expect(ogStat.size).toBeLessThan(250_000);
});

test('copyText returns false cleanly when clipboard API is absent or rejects', async () => {
  const origNav = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: () => Promise.reject(new Error('denied')) } },
  });
  try {
    expect(await copyText('andresudiy@gmail.com')).toBe(false);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
  }
});
