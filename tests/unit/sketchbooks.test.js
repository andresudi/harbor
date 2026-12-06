import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from 'vitest';
import {
  SKETCHBOOK_ORDER,
  SKETCHBOOKS,
  getSketchbook,
  hasSketchbook,
  stepSketchbookId,
} from '../../src/game/sketchbooks.js';
import { getPanelContent } from '../../src/game/catalog.js';
import { createSketchbook } from '../../src/ui/sketchbook.js';

const root = path.resolve(import.meta.dirname, '../..');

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

test('index.html mounts #sketchbook-panel outside #harbor, preserves exact 7 GitHub links, and hides JS triggers', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const harborClose = html.indexOf('</section>\n\n  <dialog id="sketchbook-panel"');
  expect(harborClose).toBeGreaterThan(-1);
  expect(html).toContain('id="sketchbook-prev"');
  expect(html).toContain('aria-label="Previous project note"');
  expect(html).toContain('id="sketchbook-next"');
  expect(html).toContain('aria-label="Next project note"');
  expect(html).toContain('id="sketchbook-counter"');
  expect(html).toContain('class="sketchbook-intro" hidden');

  const projectsMatch = html.match(/<section class="block" id="projects"[\s\S]*?<\/section>/);
  expect(projectsMatch).not.toBeNull();
  const githubLinks = projectsMatch[0].match(/<a href="https:\/\/github\.com\/andresudi\/[^"]+"/g) ?? [];
  expect(githubLinks).toHaveLength(7);

  const triggers = projectsMatch[0].match(/data-open-sketchbook="[^"]+"/g) ?? [];
  expect(triggers).toHaveLength(4);
  for (const id of SKETCHBOOK_ORDER) {
    expect(projectsMatch[0]).toContain(`data-open-sketchbook="${id}" hidden`);
  }

  const rendererSrc = fs.readFileSync(path.join(root, 'src/ui/sketchbook.js'), 'utf8');
  expect(rendererSrc).not.toContain('innerHTML');
  expect(rendererSrc).not.toContain('insertAdjacentHTML');
});

function makeNode(tag, ns = null) {
  const listeners = new Map();
  const attrs = new Map();
  const node = {
    tagName: tag,
    ns,
    className: '',
    textContent: '',
    href: '',
    scrollTop: 0,
    open: false,
    isConnected: true,
    children: [],
    focusCount: 0,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = [...items]; },
    contains(target) { return target === this || this.children.some((c) => c.contains?.(target)); },
    addEventListener(type, fn) {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    focus() { this.focusCount += 1; },
    closest() { return null; },
    showModal() { this.open = true; },
    close() {
      if (!this.open) return;
      this.open = false;
      this.dispatch('close');
    },
  };
  return node;
}

test('createSketchbook renders safe DOM/SVG, handles Arrow navigation, and skips focus restore on involuntary close', () => {
  const origDoc = globalThis.document;
  globalThis.document = {
    createTextNode: (text) => ({ nodeType: 3, textContent: text }),
    createElement: (tag) => makeNode(tag),
    createElementNS: (ns, tag) => makeNode(tag, ns),
  };

  const els = {
    '#sketchbook-prev': makeNode('button'),
    '#sketchbook-next': makeNode('button'),
    '#sketchbook-counter': makeNode('span'),
    '#sketchbook-close': makeNode('button'),
    '.sketchbook-reading': makeNode('div'),
    '#sketchbook-project': makeNode('p'),
    '#sketchbook-title': makeNode('h2'),
    '#sketchbook-problem': makeNode('p'),
    '#sketchbook-diagram': makeNode('figure'),
    '#sketchbook-decision': makeNode('p'),
    '#sketchbook-tradeoff': makeNode('p'),
    '#sketchbook-note': makeNode('p'),
    '#sketchbook-links': makeNode('div'),
  };
  const dialog = makeNode('dialog');
  dialog.querySelector = (sel) => els[sel] ?? null;

  let closedCalls = 0;
  try {
    const book = createSketchbook(dialog, { onClose: () => { closedCalls += 1; } });
    const opener = makeNode('button');
    els['.sketchbook-reading'].scrollTop = 140;

    book.open('mysql-mcp-go', { closeLabel: 'Back to resume', returnFocusEl: opener });
    expect(book.isOpen()).toBe(true);
    expect(els['#sketchbook-close'].textContent).toBe('Back to resume');
    expect(els['#sketchbook-close'].focusCount).toBe(1);
    expect(els['#sketchbook-counter'].textContent).toBe('2 / 4');
    expect(els['#sketchbook-project'].textContent).toBe('MySQL MCP Go');
    expect(els['.sketchbook-reading'].scrollTop).toBe(0);

    const svg = els['#sketchbook-diagram'].children[0];
    expect(svg.ns).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttribute('viewBox')).toBe('0 0 360 116');
    expect(svg.children.length).toBeGreaterThan(5);

    // Modified ArrowRight is ignored; plain ArrowRight advances to palembang-3d.
    let prevented = false;
    dialog.dispatch('keydown', { key: 'ArrowRight', metaKey: true, preventDefault: () => { prevented = true; } });
    expect(els['#sketchbook-counter'].textContent).toBe('2 / 4');
    expect(prevented).toBe(false);

    dialog.dispatch('keydown', { key: 'ArrowRight', preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    expect(els['#sketchbook-counter'].textContent).toBe('3 / 4');
    expect(els['#sketchbook-links'].children).toHaveLength(2);

    // Flipping while a link inside #sketchbook-links holds focus re-anchors focus to the new first link.
    globalThis.document.activeElement = els['#sketchbook-links'].children[1];
    dialog.dispatch('keydown', { key: 'ArrowLeft', preventDefault: () => {} });
    expect(els['#sketchbook-counter'].textContent).toBe('2 / 4');
    expect(els['#sketchbook-links'].children[0].focusCount).toBe(1);
    globalThis.document.activeElement = null;

    // show(id) updates spread in place without calling showModal again.
    book.show('harbor');
    expect(els['#sketchbook-counter'].textContent).toBe('4 / 4');

    // Plain user close restores focus to opener.
    els['#sketchbook-close'].dispatch('click');
    expect(book.isOpen()).toBe(false);
    expect(opener.focusCount).toBe(1);
    expect(closedCalls).toBe(1);

    // Hidden ancestor skips focus restoration even on normal close.
    const hiddenBtn = makeNode('button');
    hiddenBtn.closest = (sel) => (sel === '[hidden]' ? makeNode('div') : null);
    book.open('repo-qa-mcp', { closeLabel: 'Back to resume', returnFocusEl: hiddenBtn });
    book.close();
    expect(hiddenBtn.focusCount).toBe(0);
    expect(closedCalls).toBe(2);

    // Involuntary close (e.g. mode change) skips focus restoration.
    book.open('harbor', { closeLabel: 'Back to details', returnFocusEl: opener });
    expect(els['#sketchbook-counter'].textContent).toBe('4 / 4');
    book.close({ restoreFocus: false });
    expect(opener.focusCount).toBe(1);
    expect(closedCalls).toBe(3);

    // Closed enclosing dialog skips focus restoration even on normal close.
    const closedParent = makeNode('dialog');
    closedParent.open = false;
    const panelBtn = makeNode('button');
    panelBtn.closest = (sel) => (sel === 'dialog' ? closedParent : null);
    book.open('repo-qa-mcp', { closeLabel: 'Back to details', returnFocusEl: panelBtn });
    book.close();
    expect(panelBtn.focusCount).toBe(0);
  } finally {
    globalThis.document = origDoc;
  }
});
