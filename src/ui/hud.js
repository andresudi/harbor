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
  // With the page hidden behind the harbor, these are the only way to LinkedIn and GitHub in one tap.
  const links = element('p', { className: 'hud-links' });
  links.append(
    element('a', { href: 'https://www.linkedin.com/in/andresudi/' }, 'LinkedIn ↗'),
    element('a', { href: 'https://github.com/andresudi' }, 'GitHub ↗'),
  );
  notice.append(status, retry, links);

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

  const explore = button('explore', 'Explore the project', handlers.onExplore);
  actions.insertBefore(explore, back);

  // Workshop: what the scene is, the answer in words, and a name tag on every machine.
  const top = element('div', { className: 'hud-top' });
  const tag = element('span', { id: 'trace-tag' }, EXAMPLE_TRACE.label);
  const answer = element('p', { id: 'answer' });
  answer.setAttribute('aria-live', 'polite');
  top.append(tag, answer);

  const labels = [EXAMPLE_TRACE.sender, ...EXAMPLE_TRACE.receivers].map((service) => {
    const node = element('div', { className: 'hud-label' });
    node.dataset.label = service.id;
    const caption = element('span', {}, service.caption);
    node.append(element('strong', {}, service.id), caption);
    return { id: service.id, node, caption };
  });

  root.replaceChildren(notice, top, ...labels.map((label) => label.node), bar);

  const EDGE = 8; // px kept clear between a label and the canvas edge
  let project = null;
  function placeLabels() {
    if (!project) return;
    for (const { id, node } of labels) {
      const spot = project(id);
      if (!spot || node.hidden) continue;
      const { offsetWidth: width, offsetHeight: height } = node;
      const clamp = (value, max) => Math.max(EDGE, Math.min(value, max - EDGE));
      node.style.left = `${clamp(spot.x - width / 2, root.clientWidth - width)}px`;
      const top = spot.below ? spot.y + 6 : spot.y - height - 6;
      node.style.top = `${clamp(top, root.clientHeight - height)}px`;
    }
  }

  return {
    /** Pins each machine's label above it. `projectAnchor(id)` gives the anchor's canvas position. */
    placeLabels(projectAnchor) {
      project = projectAnchor;
      placeLabels();
    },
    render(state) {
      const { mode } = state;
      status.textContent = COPY[mode] ?? '';
      notice.hidden = mode !== 'loading' && mode !== 'failed';
      retry.hidden = mode !== 'failed';
      const atPier = mode === 'sailing' && state.nearDock;
      help.hidden = mode !== 'sailing' || atPier;
      // Live regions stay rendered while empty (CSS collapses them): a screen reader
      // does not announce text that arrives together with the element that holds it.
      caption.textContent = atPier ? COPY.atPier : '';
      enter.hidden = !atPier;
      // The desk's controls stay in place under the project panel, so focus can return to them.
      const atDesk = mode === 'workshop' || mode === 'panel';
      const answered = atDesk && state.radio === 'answered';
      radio.hidden = !atDesk;
      radio.textContent = answered ? 'Ask again' : EXAMPLE_TRACE.question;
      explore.hidden = !answered;
      back.hidden = !atDesk;
      top.hidden = !atDesk;
      answer.textContent = answered ? EXAMPLE_TRACE.answer : '';
      for (const label of labels) {
        label.node.hidden = !atDesk;
        label.caption.hidden = !answered;
      }
      placeLabels(); // captions change a label's size
    },
  };
}
