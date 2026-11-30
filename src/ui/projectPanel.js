// The project/info panel is a native modal <dialog>: the browser traps focus inside it,
// closes it on Escape, and hands focus back to the control that opened it.

import { getPanelContent } from '../game/catalog.js';

export function createProjectPanel(dialog, { onClose, onBackToBoat }) {
  const kicker = dialog.querySelector('#panel-kicker');
  const title = dialog.querySelector('#panel-title');
  const body = dialog.querySelector('#panel-body');
  const note = dialog.querySelector('#panel-note');
  const links = dialog.querySelector('#panel-links');

  // Fires after every close, including Escape. It only reports; it never moves focus.
  dialog.addEventListener('close', () => onClose());
  dialog.querySelector('#panel-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('#panel-back').addEventListener('click', () => {
    dialog.close();
    onBackToBoat();
  });

  function renderContent(panelId) {
    const content = getPanelContent(panelId);
    kicker.textContent = content.kicker;
    title.textContent = content.title;
    body.replaceChildren(...content.paragraphs.map((text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
    note.textContent = content.note;
    note.hidden = !content.note;
    links.replaceChildren(...content.links.map((item) => {
      const a = document.createElement('a');
      a.id = item.id;
      a.href = item.href;
      a.textContent = item.label;
      return a;
    }));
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
