// Everything the visitor reads or presses on top of the canvas is plain HTML,
// so it works with a keyboard and a screen reader.

import { PLACE_DOCKS, PROFILE, getProject, getProjectsByGroup } from '../game/catalog.js';
import { stepHomeIdentity } from '../game/homeIdentity.js';
import { EXAMPLE_TRACE } from '../game/trace.js';

const COPY = {
  atPier: 'Workshop pier. Enter to see Repo Q&A MCP at work.',
  loading: 'Loading the harbor…',
  failed: 'The 3D harbor couldn’t load on this device. Profile, projects, and contact are still available below.',
  helpTouch: 'Slide and hold to steer',
  helpDesktop: 'Drag and hold to steer, or use WASD or the arrow keys.',
};

const PLACE_NAMES = {
  workshop: 'the workshop',
  ampera: 'Ampera pier',
  house: 'Andre’s house',
  gate: 'Wilwatikta gate',
  lighthouse: 'the lighthouse',
  lookout: 'the lookout islet',
};

function element(tag, attributes, text = '') {
  const node = Object.assign(document.createElement(tag), attributes);
  node.textContent = text;
  return node;
}

export function createHud(root, handlers) {
  const coarse = matchMedia('(pointer: coarse)').matches;

  // --- Loading / fallback screen -----------------------------------------
  const notice = element('div', { className: 'hud-notice' });
  const noticeBrand = element('div', { className: 'notice-brand' });
  noticeBrand.append(
    element('p', { className: 'notice-name' }, PROFILE.fullName),
    element('p', { className: 'notice-role' }, PROFILE.role),
  );
  const status = element('p', { id: 'status' });
  status.setAttribute('aria-live', 'polite');
  const progress = element('div', { className: 'hud-progress', hidden: true });
  progress.setAttribute('aria-hidden', 'true');
  const retry = element('button', { id: 'retry', type: 'button', className: 'hud-button' }, 'Try again');
  retry.addEventListener('click', () => handlers.onRetry());
  const noticeTextBtn = element('button', {
    id: 'notice-text', type: 'button', className: 'hud-button quiet', hidden: true,
  }, 'View profile & projects');
  noticeTextBtn.addEventListener('click', () => handlers.onShowText?.());
  // With the page hidden behind the harbor, these are the only way to LinkedIn and GitHub in one tap.
  const links = element('p', { className: 'hud-links' });
  links.append(
    element('a', { href: PROFILE.linkedin }, 'LinkedIn ↗'),
    element('a', { href: PROFILE.github }, 'GitHub ↗'),
  );
  const noticeActions = element('div', { className: 'notice-actions' });
  noticeActions.append(retry, noticeTextBtn);
  notice.append(noticeBrand, status, progress, noticeActions, links);

  // --- Thin corner overlay -----------------------------------------------
  const overlayTop = element('header', { className: 'island-top' });
  const resumeBtn = element('button', {
    id: 'open-resume',
    type: 'button',
    className: 'resume-pill',
  }, 'Resume');
  resumeBtn.setAttribute('aria-label', 'Open resume and text view');
  resumeBtn.addEventListener('pointerdown', (event) => event.stopPropagation());
  resumeBtn.addEventListener('click', () => {
    setMenuOpen(false);
    handlers.onShowText?.();
  });
  const overlaySocial = element('div', { className: 'island-social' });
  const liLink = element('a', { href: PROFILE.linkedin, className: 'social-pill' }, 'in');
  liLink.setAttribute('aria-label', 'LinkedIn');
  const ghLink = element('a', { href: PROFILE.github, className: 'social-pill' }, 'gh');
  ghLink.setAttribute('aria-label', 'GitHub');
  overlaySocial.append(liLink, ghLink);

  // Projects popover menu (grouped into Developer Tools, 3D & Apps, Blockchain)
  let menuOpen = false;
  const projectsMenu = element('div', { id: 'projects-menu', className: 'projects-menu', hidden: true });
  projectsMenu.setAttribute('role', 'region');
  projectsMenu.setAttribute('aria-label', 'Projects menu');
  projectsMenu.append(element('p', { className: 'projects-menu-note' }, 'Choose a project to sail there.'));

  function setMenuOpen(next, restoreFocus = false) {
    if (menuOpen === next) return;
    menuOpen = next;
    projectsMenu.hidden = !menuOpen;
    projectsToggle.setAttribute('aria-expanded', String(menuOpen));
    updateSteeringHint();
    if (menuOpen) {
      projectsMenu.querySelector('button')?.focus();
    } else if (restoreFocus) {
      projectsToggle.focus();
    }
  }

  for (const group of getProjectsByGroup()) {
    const section = element('div', { className: 'projects-group' });
    section.append(element('p', { className: 'projects-group-label' }, group.label));
    const list = element('div', { className: 'projects-group-list' });
    for (const project of group.projects) {
      const item = element('button', { type: 'button', className: 'project-item' });
      const copy = element('span', { className: 'project-item-copy' });
      const summary = element('span', { id: `${project.id}-menu-summary`, className: 'project-item-summary' }, project.menuSummary);
      const arrow = element('span', { className: 'project-item-arrow' }, '→');
      arrow.setAttribute('aria-hidden', 'true');
      copy.append(element('span', { className: 'project-item-title' }, project.title), summary);
      item.append(copy, arrow);
      item.setAttribute('aria-label', `Sail to ${project.title}`);
      item.setAttribute('aria-describedby', summary.id);
      item.dataset.project = project.id;
      item.addEventListener('click', () => {
        setMenuOpen(false);
        handlers.onNavigate?.({
          place: project.place,
          action: { kind: 'exhibit', target: project.exhibit, projectId: project.id },
        });
      });
      list.append(item);
    }
    section.append(list);
    projectsMenu.append(section);
  }

  projectsMenu.addEventListener('keydown', (event) => {
    if (event.code === 'Escape') {
      event.preventDefault();
      setMenuOpen(false, true);
    }
  });

  const islandNav = element('nav', { className: 'island-nav' });
  islandNav.setAttribute('aria-label', 'Harbor navigation');
  const aboutBtn = element('button', { id: 'nav-about', type: 'button', className: 'nav-pill' }, 'About');
  aboutBtn.addEventListener('click', () => {
    setMenuOpen(false);
    handlers.onNavigate?.({ place: 'house', action: { kind: 'panel', target: 'about' } });
  });
  const projectsToggle = element('button', { id: 'nav-projects', type: 'button', className: 'nav-pill' }, 'Projects');
  projectsToggle.setAttribute('aria-expanded', 'false');
  projectsToggle.setAttribute('aria-controls', 'projects-menu');
  projectsToggle.addEventListener('click', () => setMenuOpen(!menuOpen));
  const contactBtn = element('button', { id: 'nav-contact', type: 'button', className: 'nav-pill' }, 'Contact');
  contactBtn.addEventListener('click', () => {
    setMenuOpen(false);
    handlers.onNavigate?.({ place: 'lighthouse', action: { kind: 'panel', target: 'contact' } });
  });
  islandNav.append(aboutBtn, projectsToggle, contactBtn);

  const navWrap = element('div', { className: 'island-nav-wrap' });
  navWrap.append(islandNav, projectsMenu);
  const identity = element('div', { className: 'island-identity', hidden: true });
  identity.append(
    element('h1', { className: 'island-name' }, PROFILE.fullName),
    element('p', { className: 'island-role' }, PROFILE.role),
  );
  overlayTop.append(resumeBtn, navWrap, overlaySocial, identity);

  // Close the Projects popover when clicking outside it.
  document.addEventListener('pointerdown', (event) => {
    if (!menuOpen) return;
    if (!projectsMenu.contains(event.target) && event.target !== projectsToggle) {
      setMenuOpen(false);
    }
  });

  // --- Shared sailing / workshop / exhibit HUD ---------------------------
  const button = (id, text, onClick) => {
    const node = element('button', { id, type: 'button', className: 'hud-button' }, text);
    node.addEventListener('click', () => onClick());
    return node;
  };

  const bar = element('div', { className: 'hud-bar' });
  const barInfo = element('div', { className: 'hud-bar-info' });
  const help = element('p', { id: 'help' }, coarse ? `${COPY.helpTouch}. Lift to stop.` : COPY.helpDesktop);
  const steeringHint = element('p', { id: 'steering-hint', hidden: true }, COPY.helpTouch);
  let hasTouchSteered = false;
  let canShowSailingHelp = false;
  const caption = element('p', { id: 'caption' });
  caption.setAttribute('aria-live', 'polite');
  const bellNote = element('p', { id: 'bell-note' });
  bellNote.setAttribute('aria-live', 'polite');
  barInfo.append(help, caption, bellNote);

  const actions = element('div', { className: 'hud-actions' });
  const dockActions = element('div', { className: 'hud-dock-actions' });
  const ringBellBtn = element('button', { id: 'ring-bell', type: 'button', className: 'bell-pill' }, 'Ring bell');
  // Stop pointerdown from bubbling so one-thumb bell taps never start water drag steering.
  ringBellBtn.addEventListener('pointerdown', (event) => event.stopPropagation());
  ringBellBtn.addEventListener('click', () => handlers.onRingBell?.());
  const radio = button('radio', EXAMPLE_TRACE.question, handlers.onPlayRadio);
  const sketchbookBtn = button('open-sketchbook', 'Open sketchbook', () => handlers.onOpenSketchbook?.());
  sketchbookBtn.classList.add('quiet');
  const explore = button('explore', 'Explore the project', handlers.onExplore);
  const back = button('back-to-boat', 'Back to boat', handlers.onBackToBoat);
  back.classList.add('quiet');
  actions.append(dockActions, ringBellBtn, radio, sketchbookBtn, explore, back);

  bar.append(barInfo, actions);

  // Workshop: what the scene is, the answer in words, and a name tag on every machine.
  const top = element('div', { className: 'hud-top' });
  const tag = element('span', { id: 'trace-tag' }, EXAMPLE_TRACE.label);
  const answer = element('p', { id: 'answer' });
  answer.setAttribute('aria-live', 'polite');
  top.append(tag, answer);

  const labels = [EXAMPLE_TRACE.sender, ...EXAMPLE_TRACE.receivers].map((service) => {
    const node = element('div', { className: 'hud-label' });
    node.dataset.label = service.id;
    const labelCaption = element('span', {}, service.caption);
    node.append(element('strong', {}, service.id), labelCaption);
    return { id: service.id, node, caption: labelCaption };
  });

  // Dedicated mount point for Phase C interactive exhibits.
  const exhibitRoot = element('div', { id: 'exhibit-hud', hidden: true });

  root.replaceChildren(
    notice,
    overlayTop,
    top,
    exhibitRoot,
    ...labels.map((label) => label.node),
    steeringHint,
    bar,
  );

  const EDGE = 8; // px kept clear between a label and the canvas edge
  let project = null;
  let renderedPlace = null;

  function updateSteeringHint() {
    steeringHint.hidden = !coarse || !canShowSailingHelp || hasTouchSteered || menuOpen;
  }

  function renderDockActions(placeId) {
    if (renderedPlace === placeId) return;
    renderedPlace = placeId;
    dockActions.replaceChildren();
    if (!placeId || !PLACE_DOCKS[placeId]) return;
    for (const action of PLACE_DOCKS[placeId].actions) {
      const btn = element('button', {
        id: action.id,
        type: 'button',
        className: 'hud-button',
      }, action.label);
      btn.addEventListener('click', () => handlers.onDockAction?.(action));
      dockActions.append(btn);
    }
  }

  function placeLabels() {
    if (!project) return;
    for (const { id, node } of labels) {
      const spot = project(id);
      if (!spot || node.hidden) continue;
      const { offsetWidth: width, offsetHeight: height } = node;
      const clamp = (value, max) => Math.max(EDGE, Math.min(value, max - EDGE));
      node.style.left = `${clamp(spot.x - width / 2, root.clientWidth - width)}px`;
      const labelTop = spot.below ? spot.y + 6 : spot.y - height - 6;
      node.style.top = `${clamp(labelTop, root.clientHeight - height)}px`;
    }
  }

  function autopilotCaption(autopilot) {
    if (!autopilot) return '';
    const action = autopilot.action;
    if (action?.projectId) {
      const proj = getProject(action.projectId);
      if (proj) return `Sailing to ${proj.title}… Touch or press any key to steer.`;
    }
    return `Sailing to ${PLACE_NAMES[autopilot.place] ?? autopilot.place}… Touch or press any key to steer.`;
  }

  let bellTimer = 0;
  let identityVisible = true;

  function placeSteeringHint(projectBoat) {
    if (steeringHint.hidden) return;
    const { x, y } = projectBoat();
    const halfWidth = steeringHint.offsetWidth / 2;
    const left = Math.max(EDGE + halfWidth, Math.min(x, root.clientWidth - EDGE - halfWidth));
    const top = Math.max(EDGE, Math.min(y + 48, root.clientHeight - steeringHint.offsetHeight - 74));
    const leftPx = `${Math.round(left)}px`;
    const topPx = `${Math.round(top)}px`;
    if (steeringHint.style.left !== leftPx) steeringHint.style.left = leftPx;
    if (steeringHint.style.top !== topPx) steeringHint.style.top = topPx;
  }

  return {
    exhibitRoot,
    completeSteeringHint() {
      hasTouchSteered = true;
      updateSteeringHint();
    },
    placeSteeringHint,
    updateBoatFrame(projectBoat, boat) {
      placeSteeringHint(projectBoat);
      if (identity.hidden) return;
      const next = stepHomeIdentity(identityVisible, boat);
      if (next !== identityVisible) {
        identityVisible = next;
        identity.classList.toggle('is-sailed', !identityVisible);
      }
    },
    /** Pins each machine's label above it. `projectAnchor(id)` gives the anchor's canvas position. */
    placeLabels(projectAnchor) {
      project = projectAnchor;
      placeLabels();
    },
    announceBell(greeted) {
      clearTimeout(bellTimer);
      bellNote.textContent = greeted
        ? 'Bell rung — the fisherman waves back.'
        : 'Bell rung across the water.';
      bellTimer = setTimeout(() => { bellNote.textContent = ''; }, 2400);
    },
    closeMenu() {
      setMenuOpen(false);
    },
    render(state) {
      const { mode } = state;
      status.textContent = COPY[mode] ?? '';
      notice.hidden = mode !== 'loading' && mode !== 'failed';
      progress.hidden = mode !== 'loading';
      retry.hidden = mode !== 'failed';
      noticeTextBtn.hidden = mode !== 'failed';

      const showOverlay = mode === 'loading' || mode === 'sailing' || mode === 'failed';
      overlayTop.hidden = !showOverlay;
      navWrap.hidden = mode !== 'sailing';
      islandNav.hidden = mode !== 'sailing';
      identity.hidden = mode !== 'sailing';
      if (mode !== 'sailing') {
        identityVisible = true;
        identity.classList.remove('is-sailed');
        setMenuOpen(false);
        bellNote.textContent = '';
      }

      const atDesk = mode === 'workshop' || (mode === 'panel' && state.panelReturnMode === 'workshop');
      const inExhibit = mode === 'exhibit' || (mode === 'panel' && state.panelReturnMode === 'exhibit');
      const atPlace = mode === 'sailing' && Boolean(state.nearPlace) && !state.autopilot;
      overlayTop.classList.toggle('is-docked', atPlace || Boolean(state.autopilot));

      canShowSailingHelp = mode === 'sailing' && !atPlace && !state.autopilot;
      help.hidden = coarse || !canShowSailingHelp;
      updateSteeringHint();

      // Live regions stay rendered while empty (CSS collapses them): a screen reader
      // does not announce text that arrives together with the element that holds it.
      if (state.autopilot) {
        caption.textContent = autopilotCaption(state.autopilot);
      } else if (atPlace) {
        caption.textContent = PLACE_DOCKS[state.nearPlace]?.caption ?? '';
      } else {
        caption.textContent = '';
      }

      dockActions.hidden = !atPlace;
      ringBellBtn.hidden = mode !== 'sailing';
      if (atPlace) renderDockActions(state.nearPlace);

      // The desk's controls stay in place under the project panel, so focus can return to them.
      const answered = atDesk && state.radio === 'answered';
      radio.hidden = !atDesk;
      radio.textContent = answered ? 'Ask again' : EXAMPLE_TRACE.question;
      sketchbookBtn.hidden = !answered;
      explore.hidden = !answered;
      back.hidden = !atDesk && !inExhibit;
      top.hidden = !atDesk;
      exhibitRoot.hidden = !inExhibit;
      answer.textContent = answered ? EXAMPLE_TRACE.answer : '';
      for (const label of labels) {
        label.node.hidden = !atDesk;
        label.caption.hidden = !answered;
      }
      placeLabels(); // captions change a label's size
    },
  };
}
