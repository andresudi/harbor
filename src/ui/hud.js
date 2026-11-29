// Everything the visitor reads or presses on top of the canvas is plain HTML,
// so it works with a keyboard and a screen reader.

const COPY = {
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

  const bar = element('div', { className: 'hud-bar' });
  const help = element('p', { id: 'help' }, coarse ? COPY.helpTouch : COPY.helpDesktop);
  bar.append(help);

  root.replaceChildren(notice, bar);

  return {
    render(state) {
      const { mode } = state;
      status.textContent = COPY[mode] ?? '';
      notice.hidden = mode !== 'loading' && mode !== 'failed';
      retry.hidden = mode !== 'failed';
      help.hidden = mode !== 'sailing';
    },
  };
}
