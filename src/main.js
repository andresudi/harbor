import { PLACE_DOCKS } from './game/catalog.js';
import { initial, transition } from './game/journey.js';
import { createHud } from './ui/hud.js';
import { createProjectPanel } from './ui/projectPanel.js';

const returnHarborButton = document.querySelector('#return-harbor');
const sketchbookDialog = document.querySelector('#sketchbook-panel');
const harbor = document.querySelector('#harbor');
const sea = () => harbor.querySelector('#sea');

const query = new URLSearchParams(location.search);
const variant = 'island';
document.body.dataset.variant = variant;

let state = initial;
// `world` exists exactly while `state.loaded` is true. Everything that creates or
// drops it goes through loadWorld() and discardWorld(), so the two cannot disagree.
let world = null;
let pending = null; // the load in flight, shared by every retry that arrives meanwhile

const hud = createHud(document.querySelector('#hud'), {
  onRetry: setSail,
  onEnterWorkshop: enterWorkshop,
  onDockAction: runDockAction,
  onNavigate: navigateTo,
  onShowText: showTextVersion,
  onBackToBoat: backToBoat,
  onPlayRadio: playRadio,
  onOpenSketchbook: openSketchbook,
  onRingBell: triggerBell,
  onExplore: () => {
    if (dispatch({ type: 'exploreProject' })) panel.open('repo-qa-mcp');
  },
});

// The dock action that opened the panel. Its button is hidden while the panel is open, so the
// dialog cannot hand focus back to it on its own.
let panelOpener = null;

const panel = createProjectPanel(document.querySelector('#project-panel'), {
  onClose: () => {
    const opener = panelOpener;
    panelOpener = null;
    if (!dispatch({ type: 'closePanel' }) || state.mode !== 'sailing') return;
    const button = opener && document.getElementById(opener);
    if (button && !button.closest('[hidden]')) button.focus();
    else focusSea();
  },
  onBackToBoat: backToBoat,
});

/** Applies a journey event. Returns false when the event did not apply in the current state. */
function dispatch(event) {
  const next = transition(state, event);
  if (next === state) return false;
  state = next;
  document.body.dataset.mode = state.mode;
  returnHarborButton.hidden = state.mode !== 'text';
  hud.render(state);
  if (state.mode !== 'panel') panel.close(); // e.g. the world failed while the panel was open
  if (state.mode !== 'workshop' && sketchbookDialog.open) sketchbookDialog.close();
  return true;
}

function focusSea() {
  sea().focus({ preventScroll: true });
}

/** Drops the world and gives the next attempt a clean canvas (a lost WebGL context stays lost). */
function discardWorld() {
  world?.dispose();
  world = null;
  const stale = sea();
  stale.replaceWith(stale.cloneNode(false));
}

/** Starts loading the world, or joins the load already running. Never two at once on one canvas. */
function loadWorld() {
  const startedAt = performance.now();
  pending ??= import('./world/index.js')
    .then(({ createWorld }) => createWorld({
      canvas: sea(),
      exhibitContainer: hud.exhibitRoot,
      quality: query.get('quality'),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      startedAt,
      onDock: (info) => dispatch({ type: 'dock', near: info.near, place: info.place }),
      onRadioDone: () => dispatch({ type: 'radioDone' }),
      onOpenProject: (projectId) => openInfoPanel(projectId),
      onAutopilotArrive: handleAutopilotArrive,
      onAutopilotCancel: () => dispatch({ type: 'cancelAutopilot' }),
      onResize: () => hud.placeLabels(world?.project),
      onBoatFrame: hud.placeSteeringHint,
      onFirstTouchSteer: hud.completeSteeringHint,
      onContextLost: () => {
        discardWorld();
        dispatch({ type: 'loadFailed' });
      },
    }))
    .finally(() => {
      pending = null;
    });
  return pending;
}

async function setSail() {
  if (!dispatch({ type: 'setSail' })) return;

  if (state.mode === 'loading') {
    try {
      world = await loadWorld();
    } catch {
      dispatch({ type: 'loadFailed' });
      return;
    }
    dispatch({ type: 'loaded' });
  }

  // The visitor may have switched to the text view while loading. Keep it waiting.
  if (state.mode !== 'sailing') return;
  world.resume();
  focusSea();
}

function enterWorkshop() {
  if (!dispatch({ type: 'enterWorkshop' })) return;
  world.enterWorkshop();
  hud.placeLabels(world.project);
  document.querySelector('#radio').focus();
}

function openInfoPanel(panelId) {
  if (!dispatch({ type: 'openPanel', panelId })) return;
  panel.open(panelId);
}

/** `returnFocusTo` is the button to focus when a panel it opens closes; null hands focus to the sea. */
function runDockAction(action, returnFocusTo = action?.id ?? null) {
  if (!action) return;
  // Choosing anything else at the pier drops an exhibit still waiting for its code.
  if (action.kind !== 'exhibit' || action.target === 'workshop') exhibitRequest = null;
  if (action.kind === 'panel') {
    panelOpener = returnFocusTo;
    openInfoPanel(action.target);
    return;
  }
  if (action.target === 'workshop') {
    enterWorkshop();
    return;
  }
  if (world?.hasExhibit(action.target)) {
    openExhibit(action, returnFocusTo);
    return;
  }
  openInfoPanel(action.projectId ?? action.target);
}

// The press still waiting for its exhibit's code: { id, world, place }; null when none is.
let exhibitRequest = null;

function openExhibit(action, returnFocusTo) {
  const id = action.target;
  if (world.exhibitReady(id)) {
    exhibitRequest = null;
    if (dispatch({ type: 'enterExhibit', exhibit: id, projectId: action.projectId })) world.enterExhibit(id);
    return;
  }
  // Pressed again while waiting: the first press already asked for it.
  if (exhibitRequest?.id === id) return;
  const request = { id, world, place: state.nearPlace };
  exhibitRequest = request;
  world.prepareExhibit(id).then((ready) => {
    if (exhibitRequest !== request) return; // a later choice replaced it
    exhibitRequest = null;
    // Only if the visitor is still on the same boat, at the same pier, doing nothing else.
    if (world !== request.world || state.mode !== 'sailing' || state.nearPlace !== request.place) return;
    if (ready) {
      if (dispatch({ type: 'enterExhibit', exhibit: id, projectId: action.projectId })) world.enterExhibit(id);
      return;
    }
    // The code could not be fetched: show the project's page instead of nothing.
    panelOpener = returnFocusTo;
    openInfoPanel(action.projectId ?? id);
  });
}

function navigateTo({ place, action }) {
  if (!world) return;
  exhibitRequest = null;
  if (state.mode === 'workshop' || state.mode === 'exhibit' || state.mode === 'panel') {
    backToBoat();
  }
  if (!dispatch({ type: 'startAutopilot', place, action })) return;
  world.startAutopilot(place);
}

function handleAutopilotArrive() {
  const pendingAction = state.autopilot?.action ?? null;
  if (!dispatch({ type: 'arriveAutopilot' })) return;
  if (pendingAction) runDockAction(pendingAction);
}

function playRadio() {
  if (dispatch({ type: 'playRadio' })) world.playRadio();
}

function openSketchbook() {
  if (state.mode !== 'workshop' || state.radio !== 'answered' || sketchbookDialog.open) return;
  sketchbookDialog.showModal();
  sketchbookDialog.querySelector('.sketchbook-reading').scrollTop = 0;
}

function triggerBell() {
  if (state.mode !== 'sailing') return;
  const result = world?.ringBell();
  if (result?.rung) hud.announceBell(result.greeted);
}

sketchbookDialog.querySelector('#sketchbook-close').addEventListener('click', () => {
  sketchbookDialog.close();
});
// WebKit/iOS does not focus a button on click before opening a modal dialog, so
// explicitly restore focus to Open sketchbook when closing while still in the workshop.
sketchbookDialog.addEventListener('close', () => {
  if (state.mode === 'workshop') document.querySelector('#open-sketchbook')?.focus();
});

function backToBoat() {
  if (!dispatch({ type: 'backToBoat' })) return;
  world.backToBoat();
  focusSea();
}

function showTextVersion() {
  exhibitRequest = null;
  if (state.mode === 'workshop' || state.mode === 'exhibit' || state.mode === 'panel') {
    backToBoat();
  }
  world?.pause();
  dispatch({ type: 'showText' });
  window.scrollTo({ top: 0 });
}

function closeTextVersion() {
  if (!dispatch({ type: 'closeText' })) return;
  if (state.mode === 'sailing') {
    world?.resume();
    focusSea();
  } else if (state.mode === 'loading') {
    // Re-trigger load if the world was lost while reading the text version.
    if (!pending && !world) {
      state = { ...state, mode: 'failed', loaded: false };
      setSail();
    }
  } else if (state.mode === 'failed') {
    setSail();
  }
}

returnHarborButton.addEventListener('click', closeTextVersion);

// Enter on the water opens the primary dock action; KeyB rings the boat bell.
harbor.addEventListener('keydown', (event) => {
  if (event.repeat || event.target !== sea()) return;
  if (event.code === 'KeyB' && state.mode === 'sailing') {
    event.preventDefault();
    triggerBell();
    return;
  }
  if (event.code !== 'Enter') return;
  if (!state.nearPlace || state.autopilot) return;
  const primary = PLACE_DOCKS[state.nearPlace]?.actions[0];
  if (!primary) return;
  event.preventDefault();
  // The sea opened it, so the sea gets focus back and the keys keep steering.
  runDockAction(primary, null);
});

// One touch anywhere on the desk asks the radio's question.
harbor.addEventListener('click', (event) => {
  if (event.target === sea() && state.mode === 'workshop') playRadio();
});

// Hooks for automated checks: a readable state dump and a deterministic clock.
window.render_game_to_text = () => JSON.stringify({
  mode: state.mode,
  nearDock: state.nearDock,
  nearPlace: state.nearPlace,
  autopilot: state.autopilot?.place ?? null,
  activeExhibit: state.activeExhibit,
  activePanel: state.activePanel,
  radio: state.radio,
  ...world?.snapshot(),
});
window.placeBoat = (x, z) => world?.placeBoat(x, z) ?? false;
window.advanceTime = (ms) => world?.advance(ms);

// ?stats=1 shows how long the world took to appear and how smoothly it runs,
// for reading the numbers off a real phone.
const stats = Object.assign(document.createElement('p'), { id: 'stats', hidden: true });
document.querySelector('#hud').append(stats);
if (query.get('stats') === '1') {
  setInterval(() => {
    const numbers = world?.snapshot();
    stats.hidden = !numbers || numbers.loadMs === null;
    if (!stats.hidden) stats.textContent = `load ${numbers.loadMs} ms · ${numbers.fps} fps${numbers.tier ? ` · ${numbers.tier}` : ''}`;
  }, 500);
}

document.body.dataset.mode = state.mode;
hud.render(state);
// Open directly into the 3D harbor (the HTML text page remains intact for no-JS and Text version).
setSail();
