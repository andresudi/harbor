// The project/info panel is a native modal <dialog>: the browser traps focus inside it,
// closes it on Escape, and hands focus back to the control that opened it.

import { getPanelContent } from '../game/catalog.js';
import { copyText } from './clipboard.js';

export function createProjectPanel(dialog, { onClose, onBackToBoat, onShowText, onOpenSketchbook }) {
  const kicker = dialog.querySelector('#panel-kicker');
  const title = dialog.querySelector('#panel-title');
  const body = dialog.querySelector('#panel-body');
  const note = dialog.querySelector('#panel-note');
  const links = dialog.querySelector('#panel-links');
  const actions = dialog.querySelector('.panel-actions');
  const closeBtn = dialog.querySelector('#panel-close');

  const resumeBtn = Object.assign(document.createElement('button'), {
    id: 'panel-resume',
    type: 'button',
    className: 'hud-button quiet',
    hidden: true,
    textContent: 'Open full resume',
  });
  resumeBtn.addEventListener('click', () => onShowText?.());
  actions.insertBefore(resumeBtn, closeBtn);

  const sketchbookBtn = Object.assign(document.createElement('button'), {
    id: 'panel-sketchbook',
    type: 'button',
    className: 'hud-button quiet',
    hidden: true,
    textContent: 'Behind the Build',
  });
  let activeSketchbookId = null;
  sketchbookBtn.addEventListener('click', () => {
    if (activeSketchbookId) onOpenSketchbook?.(activeSketchbookId, sketchbookBtn);
  });
  actions.insertBefore(sketchbookBtn, closeBtn);

  let copyTimer = 0;

  // Fires after every close, including Escape. It only reports; it never moves focus.
  dialog.addEventListener('close', () => {
    clearTimeout(copyTimer);
    onClose();
  });
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.querySelector('#panel-back').addEventListener('click', () => {
    dialog.close();
    onBackToBoat();
  });

  function renderContent(panelId) {
    clearTimeout(copyTimer);
    const content = getPanelContent(panelId);
    kicker.textContent = content.kicker;
    title.textContent = content.title;

    const bodyNodes = content.paragraphs.map((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    });
    if (content.highlights?.length) {
      const list = document.createElement('ul');
      list.className = 'panel-highlights';
      for (const item of content.highlights) {
        const li = document.createElement('li');
        li.textContent = item;
        list.append(li);
      }
      bodyNodes.push(list);
    }
    body.replaceChildren(...bodyNodes);

    note.textContent = content.note;
    note.hidden = !content.note;

    const linkNodes = content.links.map((item) => {
      const a = document.createElement('a');
      a.id = item.id;
      a.href = item.href;
      a.textContent = item.label;
      return a;
    });
    if (content.copyEmail) {
      const copyBtn = Object.assign(document.createElement('button'), {
        id: 'panel-copy-email',
        type: 'button',
        className: 'copy-email-btn',
        textContent: 'Copy email',
      });
      const copyStatus = Object.assign(document.createElement('span'), {
        className: 'copy-status',
      });
      copyStatus.setAttribute('data-copy-status', '');
      copyStatus.setAttribute('aria-live', 'polite');
      copyBtn.addEventListener('click', async () => {
        const copied = await copyText(content.copyEmail);
        clearTimeout(copyTimer);
        copyStatus.textContent = copied ? 'Email copied' : `Copy unavailable — ${content.copyEmail}`;
        copyTimer = setTimeout(() => { copyStatus.textContent = ''; }, 2600);
      });
      linkNodes.push(copyBtn, copyStatus);
    }
    links.replaceChildren(...linkNodes);
    resumeBtn.hidden = !content.resumeAction;
    activeSketchbookId = content.sketchbookId ?? null;
    sketchbookBtn.hidden = !activeSketchbookId;
  }

  return {
    open(panelId = 'repo-qa-mcp') {
      renderContent(panelId);
      if (!dialog.open) dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
