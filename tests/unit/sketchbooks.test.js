import { test, expect } from 'vitest';
import {
  SKETCHBOOK_ORDER,
  SKETCHBOOKS,
  getSketchbook,
  hasSketchbook,
  stepSketchbookId,
} from '../../src/game/sketchbooks.js';
import { getPanelContent } from '../../src/game/catalog.js';

function isValidRichTokens(parts) {
  return Array.isArray(parts)
    && parts.length > 0
    && parts.every((part) => (
      typeof part === 'string'
      || (typeof part === 'object' && part !== null && Object.keys(part).length === 1 && typeof part.code === 'string' && part.code.length > 0)
    ));
}

function flatten(parts) {
  return parts.map((part) => (typeof part === 'string' ? part : part.code)).join('');
}

test('exports 4 verified spreads in deterministic order with safe rich-text tokens and HTTPS links', () => {
  expect(SKETCHBOOK_ORDER).toEqual(['repo-qa-mcp', 'mysql-mcp-go', 'palembang-3d', 'harbor']);
  expect(Object.keys(SKETCHBOOKS)).toEqual(SKETCHBOOK_ORDER);

  for (const id of SKETCHBOOK_ORDER) {
    const spread = SKETCHBOOKS[id];
    expect(spread.id).toBe(id);
    expect(spread.title).toBe('Behind the Build');
    expect(spread.project.length).toBeGreaterThan(0);
    expect(spread.diagramLabel.length).toBeGreaterThan(10);
    expect(isValidRichTokens(spread.problem), `${id}.problem`).toBe(true);
    expect(isValidRichTokens(spread.decision), `${id}.decision`).toBe(true);
    expect(isValidRichTokens(spread.tradeoff), `${id}.tradeoff`).toBe(true);
    expect(isValidRichTokens(spread.note), `${id}.note`).toBe(true);
    expect(spread.links.length).toBeGreaterThanOrEqual(1);
    for (const link of spread.links) {
      expect(link.href).toMatch(/^https:\/\//);
      expect(link.label.length).toBeGreaterThan(0);
    }
  }
});

test('getSketchbook, hasSketchbook, and stepSketchbookId resolve and wrap cleanly', () => {
  expect(hasSketchbook('repo-qa-mcp')).toBe(true);
  expect(hasSketchbook('mysql-mcp-go')).toBe(true);
  expect(hasSketchbook('palembang-3d')).toBe(true);
  expect(hasSketchbook('harbor')).toBe(true);
  expect(hasSketchbook('wilwatikta')).toBe(false);
  expect(hasSketchbook(undefined)).toBe(false);

  expect(getSketchbook('mysql-mcp-go').project).toBe('MySQL MCP Go');
  expect(getSketchbook('unknown').id).toBe('repo-qa-mcp');

  expect(stepSketchbookId('repo-qa-mcp', 1)).toBe('mysql-mcp-go');
  expect(stepSketchbookId('harbor', 1)).toBe('repo-qa-mcp');
  expect(stepSketchbookId('repo-qa-mcp', -1)).toBe('harbor');
  expect(stepSketchbookId('mysql-mcp-go', -2)).toBe('harbor');
  expect(stepSketchbookId('unknown', 1)).toBe('mysql-mcp-go');
});

test('spreads carry verified repo facts, omit Loom by default, and leak no private contact info', () => {
  const mysql = getSketchbook('mysql-mcp-go');
  expect(flatten(mysql.problem)).toContain('START TRANSACTION READ ONLY');
  expect(flatten(mysql.decision)).toContain('SHOW GRANTS FOR CURRENT_USER()');
  expect(flatten(mysql.decision)).toContain('MCP_MAX_ROWS=200');
  expect(flatten(mysql.decision)).toContain('5000 ms');
  expect(flatten(mysql.decision)).toContain('including refused writes');
  expect(flatten(mysql.decision)).toContain('DECIMAL');
  expect(mysql.links).toEqual([
    { label: 'View source ↗', href: 'https://github.com/andresudi/mysql-mcp-go', primary: true },
  ]);

  const palembang = getSketchbook('palembang-3d');
  expect(palembang.links.map((l) => l.href)).toEqual([
    'https://github.com/andresudi/palembang-3d',
    'https://andresudi.github.io/palembang-3d/',
  ]);

  const harbor = getSketchbook('harbor');
  expect(flatten(harbor.decision)).toContain('d08ce83..18b7e85');
  expect(flatten(harbor.decision)).toContain('desktop Chromium high-tier sailing, DPR 2');
  expect(flatten(harbor.note)).toContain('automated Playwright budget test');

  const dump = JSON.stringify(SKETCHBOOKS);
  expect(dump).not.toContain('81296269027');
  expect(dump.toLowerCase()).not.toContain('mekari.com');
  expect(dump.toLowerCase()).not.toContain('loom.com');
});

test('getPanelContent attaches sketchbookId to about and the 3 documented projects without altering lookout-note', () => {
  expect(getPanelContent('about').sketchbookId).toBe('harbor');
  expect(getPanelContent('repo-qa-mcp').sketchbookId).toBe('repo-qa-mcp');
  expect(getPanelContent('mysql-mcp-go').sketchbookId).toBe('mysql-mcp-go');
  expect(getPanelContent('palembang-3d').sketchbookId).toBe('palembang-3d');
  expect(getPanelContent('wilwatikta').sketchbookId).toBeNull();
  expect(getPanelContent('yoga-fieldbook').sketchbookId).toBeNull();
  expect(getPanelContent('voting-smart-contract').sketchbookId).toBeNull();
  expect(getPanelContent('dindie-music').sketchbookId).toBeNull();
  expect('sketchbookId' in getPanelContent('lookout-note')).toBe(false);
  expect('sketchbookId' in getPanelContent('contact')).toBe(false);
});
