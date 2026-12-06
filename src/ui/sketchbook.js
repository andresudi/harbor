// Safe DOM + SVG renderer for the multi-project "Behind the Build" notebook dialog.
// All rich text uses createTextNode / createElement('code') and all SVG diagrams use createElementNS.

import { SKETCHBOOK_ORDER, getSketchbook, stepSketchbookId } from '../game/sketchbooks.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const INK = '#1c302a';
const RUST = '#a73d25';
const CREAM = '#faf2dc';
const PAPER = '#faf7ef';
const GOLD = '#e6dab8';

function svgEl(tag, attrs = {}, text = '') {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, String(value));
  }
  if (text) node.textContent = text;
  return node;
}

function appendArrow(svg, x1, y1, x2, y2, color = INK, width = 2) {
  svg.append(svgEl('path', { d: `M${x1} ${y1} L${x2} ${y2}`, stroke: color, 'stroke-width': width, fill: 'none' }));
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const dir = dx >= 0 ? -5 : 5;
    svg.append(svgEl('path', {
      d: `M${x2 + dir} ${y2 - 4} L${x2} ${y2} L${x2 + dir} ${y2 + 4}`,
      stroke: color,
      'stroke-width': width,
      fill: 'none',
    }));
  } else {
    const dir = dy >= 0 ? -5 : 5;
    svg.append(svgEl('path', {
      d: `M${x2 - 4} ${y2 + dir} L${x2} ${y2} L${x2 + 4} ${y2 + dir}`,
      stroke: color,
      'stroke-width': width,
      fill: 'none',
    }));
  }
}

function buildDiagram(id, ariaLabel) {
  const svg = svgEl('svg', { viewBox: '0 0 360 116', role: 'img', 'aria-label': ariaLabel });

  if (id === 'repo-qa-mcp') {
    svg.append(svgEl('rect', { x: 8, y: 10, width: 212, height: 96, rx: 8, fill: 'none', stroke: INK, 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    svg.append(svgEl('text', { x: 20, y: 27, 'font-family': 'monospace', 'font-size': 11, fill: RUST, 'font-weight': 700 }, 'workspace/'));
    svg.append(svgEl('rect', { x: 20, y: 40, width: 76, height: 52, rx: 5, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
    svg.append(svgEl('text', { x: 58, y: 62, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 11, fill: INK, 'font-weight': 700 }, 'repo A'));
    svg.append(svgEl('line', { x1: 32, y1: 74, x2: 84, y2: 74, stroke: INK, 'stroke-width': 1.5 }));
    svg.append(svgEl('line', { x1: 32, y1: 82, x2: 72, y2: 82, stroke: INK, 'stroke-width': 1.5 }));
    appendArrow(svg, 98, 66, 130, 66, RUST, 2.2);
    svg.append(svgEl('text', { x: 114, y: 57, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9, fill: RUST }, 'event'));
    svg.append(svgEl('rect', { x: 132, y: 40, width: 76, height: 52, rx: 5, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
    svg.append(svgEl('text', { x: 170, y: 62, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 11, fill: INK, 'font-weight': 700 }, 'repo B'));
    svg.append(svgEl('line', { x1: 144, y1: 74, x2: 196, y2: 74, stroke: INK, 'stroke-width': 1.5 }));
    svg.append(svgEl('line', { x1: 144, y1: 82, x2: 184, y2: 82, stroke: INK, 'stroke-width': 1.5 }));
    appendArrow(svg, 222, 66, 248, 66, INK, 2);
    svg.append(svgEl('rect', { x: 252, y: 34, width: 100, height: 62, rx: 8, fill: INK }));
    svg.append(svgEl('text', { x: 302, y: 59, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 11, fill: PAPER, 'font-weight': 700 }, 'repo-qa-mcp'));
    svg.append(svgEl('text', { x: 302, y: 77, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10, fill: GOLD }, 'Go · stdio'));
    return svg;
  }

  if (id === 'mysql-mcp-go') {
    svg.append(svgEl('rect', { x: 6, y: 14, width: 60, height: 50, rx: 6, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
    svg.append(svgEl('text', { x: 36, y: 36, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: INK, 'font-weight': 700 }, 'MCP'));
    svg.append(svgEl('text', { x: 36, y: 51, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.5, fill: INK }, 'client'));
    appendArrow(svg, 67, 39, 84, 39, INK);
    svg.append(svgEl('rect', { x: 86, y: 8, width: 82, height: 62, rx: 7, fill: RUST }));
    svg.append(svgEl('text', { x: 127, y: 29, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.8, fill: PAPER, 'font-weight': 700 }, '1. GRANTS'));
    svg.append(svgEl('text', { x: 127, y: 44, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: GOLD }, 'fail-closed'));
    svg.append(svgEl('text', { x: 127, y: 58, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9, fill: PAPER }, 'boundary'));
    appendArrow(svg, 169, 39, 186, 39, RUST);
    svg.append(svgEl('rect', { x: 188, y: 8, width: 84, height: 62, rx: 6, fill: CREAM, stroke: INK, 'stroke-width': 1.8 }));
    svg.append(svgEl('text', { x: 230, y: 29, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: RUST, 'font-weight': 700 }, '2. Allow-list'));
    svg.append(svgEl('text', { x: 230, y: 44, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: INK }, '3. RO Tx'));
    svg.append(svgEl('text', { x: 230, y: 58, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 8.8, fill: INK }, '200 rows · 5s'));
    appendArrow(svg, 273, 39, 289, 39, INK);
    svg.append(svgEl('rect', { x: 291, y: 14, width: 63, height: 50, rx: 6, fill: INK }));
    svg.append(svgEl('text', { x: 322, y: 36, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: PAPER, 'font-weight': 700 }, 'MySQL'));
    svg.append(svgEl('text', { x: 322, y: 51, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.5, fill: GOLD }, 'SELECT'));
    svg.append(svgEl('path', { d: 'M230 70 L230 86', stroke: INK, 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }));
    svg.append(svgEl('path', { d: 'M226 82 L230 87 L234 82', stroke: INK, 'stroke-width': 1.6, fill: 'none' }));
    svg.append(svgEl('rect', { x: 86, y: 87, width: 216, height: 23, rx: 5, fill: 'none', stroke: INK, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
    svg.append(svgEl('text', { x: 194, y: 102, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9, fill: INK }, '4. JSONL audit log (incl. refused)'));
    return svg;
  }

  if (id === 'palembang-3d') {
    svg.append(svgEl('rect', { x: 8, y: 32, width: 92, height: 52, rx: 8, fill: INK }));
    svg.append(svgEl('text', { x: 54, y: 54, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: PAPER, 'font-weight': 700 }, '1-Click'));
    svg.append(svgEl('text', { x: 54, y: 69, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.5, fill: GOLD }, 'Mode Switch'));
    svg.append(svgEl('path', { d: 'M100 48 L118 31 L133 31', stroke: RUST, 'stroke-width': 2, fill: 'none' }));
    svg.append(svgEl('path', { d: 'M128 27 L134 31 L128 35', stroke: RUST, 'stroke-width': 2, fill: 'none' }));
    svg.append(svgEl('path', { d: 'M100 68 L118 85 L133 85', stroke: INK, 'stroke-width': 2, fill: 'none' }));
    svg.append(svgEl('path', { d: 'M128 81 L134 85 L128 89', stroke: INK, 'stroke-width': 2, fill: 'none' }));
    svg.append(svgEl('rect', { x: 136, y: 8, width: 216, height: 46, rx: 7, fill: CREAM, stroke: RUST, 'stroke-width': 2 }));
    svg.append(svgEl('text', { x: 148, y: 27, 'font-family': 'monospace', 'font-size': 10.5, fill: RUST, 'font-weight': 700 }, 'Satellite 3D · 1:1 GPS'));
    svg.append(svgEl('text', { x: 148, y: 42, 'font-family': 'monospace', 'font-size': 9.2, fill: INK }, 'MapLibre · Esri · OSM · Terrarium'));
    svg.append(svgEl('rect', { x: 136, y: 62, width: 216, height: 46, rx: 7, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
    svg.append(svgEl('text', { x: 148, y: 81, 'font-family': 'monospace', 'font-size': 10.5, fill: INK, 'font-weight': 700 }, 'Offline PBR Diorama'));
    svg.append(svgEl('text', { x: 148, y: 96, 'font-family': 'monospace', 'font-size': 9.2, fill: INK }, 'Procedural Three.js · Zero CDN'));
    return svg;
  }

  svg.append(svgEl('rect', { x: 6, y: 12, width: 96, height: 54, rx: 6, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
  svg.append(svgEl('text', { x: 54, y: 34, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: INK, 'font-weight': 700 }, 'src/game/'));
  svg.append(svgEl('text', { x: 54, y: 50, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.5, fill: RUST }, '0 Three.js'));
  appendArrow(svg, 103, 39, 122, 39, INK);
  svg.append(svgEl('rect', { x: 125, y: 12, width: 108, height: 54, rx: 6, fill: INK }));
  svg.append(svgEl('text', { x: 179, y: 34, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: PAPER, 'font-weight': 700 }, 'src/world/'));
  svg.append(svgEl('text', { x: 179, y: 50, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.5, fill: GOLD }, 'procedural 3D'));
  appendArrow(svg, 234, 39, 253, 39, INK);
  svg.append(svgEl('rect', { x: 256, y: 12, width: 98, height: 54, rx: 6, fill: CREAM, stroke: INK, 'stroke-width': 2 }));
  svg.append(svgEl('text', { x: 305, y: 34, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10.5, fill: INK, 'font-weight': 700 }, 'src/ui/'));
  svg.append(svgEl('text', { x: 305, y: 50, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: INK }, 'HTML + <dialog>'));
  svg.append(svgEl('rect', { x: 6, y: 81, width: 172, height: 26, rx: 5, fill: 'none', stroke: RUST, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
  svg.append(svgEl('text', { x: 92, y: 98, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: RUST }, 'lazy exhibits · <= 250 kB'));
  svg.append(svgEl('rect', { x: 190, y: 81, width: 164, height: 26, rx: 5, fill: 'none', stroke: INK, 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }));
  svg.append(svgEl('text', { x: 272, y: 98, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 9.2, fill: INK }, '/?view=resume (0 kB 3D)'));
  return svg;
}

function renderRichText(container, parts) {
  container.replaceChildren(...parts.map((part) => {
    if (typeof part === 'string') return document.createTextNode(part);
    const code = document.createElement('code');
    code.textContent = part.code;
    return code;
  }));
}

export function createSketchbook(dialog, { onClose } = {}) {
  const prevBtn = dialog.querySelector('#sketchbook-prev');
  const nextBtn = dialog.querySelector('#sketchbook-next');
  const counterEl = dialog.querySelector('#sketchbook-counter');
  const closeBtn = dialog.querySelector('#sketchbook-close');
  const readingEl = dialog.querySelector('.sketchbook-reading');
  const projectEl = dialog.querySelector('#sketchbook-project');
  const titleEl = dialog.querySelector('#sketchbook-title');
  const problemEl = dialog.querySelector('#sketchbook-problem');
  const diagramEl = dialog.querySelector('#sketchbook-diagram');
  const decisionEl = dialog.querySelector('#sketchbook-decision');
  const tradeoffEl = dialog.querySelector('#sketchbook-tradeoff');
  const noteEl = dialog.querySelector('#sketchbook-note');
  const linksEl = dialog.querySelector('#sketchbook-links');

  let activeId = SKETCHBOOK_ORDER[0];
  let returnFocusTarget = null;
  let restoreFocusOnClose = true;

  function renderSpread(id) {
    const spread = getSketchbook(id);
    activeId = spread.id;
    const index = SKETCHBOOK_ORDER.indexOf(spread.id);
    counterEl.textContent = `${index + 1} / ${SKETCHBOOK_ORDER.length}`;
    projectEl.textContent = spread.project;
    titleEl.textContent = spread.title;
    renderRichText(problemEl, spread.problem);
    diagramEl.replaceChildren(buildDiagram(spread.id, spread.diagramLabel));
    renderRichText(decisionEl, spread.decision);
    renderRichText(tradeoffEl, spread.tradeoff);
    renderRichText(noteEl, spread.note);
    noteEl.hidden = spread.note.length === 0;
    const focusWasInLinks = Boolean(linksEl.contains?.(document.activeElement));
    const linkNodes = spread.links.map((item) => {
      const a = document.createElement('a');
      a.className = item.primary ? 'hud-button sketchbook-source' : 'hud-button quiet sketchbook-source';
      a.href = item.href;
      a.textContent = item.label;
      return a;
    });
    linksEl.replaceChildren(...linkNodes);
    if (focusWasInLinks) (linkNodes[0] ?? closeBtn).focus();
    readingEl.scrollTop = 0;
  }

  prevBtn.addEventListener('click', () => renderSpread(stepSketchbookId(activeId, -1)));
  nextBtn.addEventListener('click', () => renderSpread(stepSketchbookId(activeId, 1)));
  closeBtn.addEventListener('click', () => {
    if (dialog.open) dialog.close();
  });

  dialog.addEventListener('keydown', (event) => {
    if (!dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      renderSpread(stepSketchbookId(activeId, -1));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      renderSpread(stepSketchbookId(activeId, 1));
    }
  });

  // WebKit/iOS does not focus a button on click before opening a modal dialog, so
  // restore focus explicitly unless closed involuntarily by a mode transition.
  dialog.addEventListener('close', () => {
    const target = returnFocusTarget;
    const shouldRestore = restoreFocusOnClose;
    returnFocusTarget = null;
    restoreFocusOnClose = true;
    onClose?.();
    if (!shouldRestore || !target || !target.isConnected) return;
    if (target.closest?.('[hidden]')) return;
    const enclosingDialog = target.closest?.('dialog');
    if (enclosingDialog && !enclosingDialog.open) return;
    target.focus();
  });

  return {
    open(id, { closeLabel = 'Back to workshop', returnFocusEl = null } = {}) {
      renderSpread(id);
      closeBtn.textContent = closeLabel;
      returnFocusTarget = returnFocusEl;
      restoreFocusOnClose = true;
      if (!dialog.open) dialog.showModal();
      readingEl.scrollTop = 0;
      closeBtn.focus();
    },
    show(id) {
      renderSpread(id);
    },
    close({ restoreFocus = true } = {}) {
      if (!dialog.open) return;
      restoreFocusOnClose = restoreFocus;
      dialog.close();
    },
    isOpen() {
      return dialog.open;
    },
  };
}
