// Everything the visitor reads or presses on top of the canvas is plain HTML,
// so it works with a keyboard and a screen reader.

import { EXAMPLE_TRACE } from '../game/trace.js';

const COPY = {
  atPier: 'Workshop pier. Enter to see Repo Q&A MCP at work.',
  loading: 'Loading the harbor…',
  failed: 'The 3D harbor couldn’t load on this device. Profile, projects, and contact are all on this page.',
  helpTouch: 'Touch the water, then slide and hold to steer. Lift to stop.',
  helpDesktop: 'Drag and hold to steer, or use WASD or the arrow keys.',
};

function element(tag, attributes, text = '') {
  const node = Object.assign(document.createElement(tag), attributes);
  node.textContent = text;
  return node;
}

export function createHud(root, handlers) {
  const coarse = matchMedia('(pointer: coarse)').matches;

  const notice = element('div', { className: 'hud-notice' });
  const status = element('p', { id: 'status' });
  status.setAttribute('aria-live', 'polite');
  const retry = element('button', { id: 'retry', type: 'button', className: 'hud-button' }, 'Try again');
  retry.addEventListener('click', () => handlers.onRetry());
  notice.append(status, retry);

  const button = (id, text, onClick) => {
    const node = element('button', { id, type: 'button', className: 'hud-button' }, text);
    node.addEventListener('click', () => onClick());
    return node;
  };

  const bar = element('div', { className: 'hud-bar' });
  const help = element('p', { id: 'help' }, coarse ? COPY.helpTouch : COPY.helpDesktop);
  const caption = element('p', { id: 'caption' });
  caption.setAttribute('aria-live', 'polite');
  const actions = element('div', { className: 'hud-actions' });
  const enter = button('enter-workshop', 'Enter workshop', handlers.onEnterWorkshop);
  const radio = button('radio', EXAMPLE_TRACE.question, handlers.onPlayRadio);
  const back = button('back-to-boat', 'Back to boat', handlers.onBackToBoat);
  back.classList.add('quiet');
  actions.append(enter, radio, back);
  bar.append(help, caption, actions);

  root.replaceChildren(notice, bar);

  return {
    render(state) {
      const { mode } = state;
      status.textContent = COPY[mode] ?? '';
      notice.hidden = mode !== 'loading' && mode !== 'failed';
      retry.hidden = mode !== 'failed';
      const atPier = mode === 'sailing' && state.nearDock;
      help.hidden = mode !== 'sailing' || atPier;
      caption.textContent = atPier ? COPY.atPier : '';
      caption.hidden = !atPier;
      enter.hidden = !atPier;
      radio.hidden = mode !== 'workshop';
      back.hidden = mode !== 'workshop';
    },
  };
}
