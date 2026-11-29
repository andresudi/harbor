import { initial, transition } from './game/journey.js';
import { createHud } from './ui/hud.js';
import { createProjectPanel } from './ui/projectPanel.js';

const setSailButton = document.querySelector('#set-sail');
const harbor = document.querySelector('#harbor');
const sea = () => harbor.querySelector('#sea');

let state = initial;
let world = null;

const hud = createHud(document.querySelector('#hud'), {
  onRetry: setSail,
  onEnterWorkshop: enterWorkshop,
  onBackToBoat: backToBoat,
  onPlayRadio: playRadio,
  onExplore: () => {
    if (dispatch({ type: 'exploreProject' })) panel.open();
  },
});

const panel = createProjectPanel(document.querySelector('#project-panel'), {
  onClose: () => dispatch({ type: 'closePanel' }),
  onBackToBoat: backToBoat,
});

/** Applies a journey event. Returns false when the event did not apply in the current state. */
function dispatch(event) {
  const next = transition(state, event);
  if (next === state) return false;
  state = next;
  document.body.dataset.mode = state.mode;
  hud.render(state);
  if (state.mode !== 'panel') panel.close(); // e.g. the world failed while the panel was open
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

async function setSail() {
  if (!dispatch({ type: 'setSail' })) return;
  if (state.mode === 'sailing') {
    world.resume();
    focusSea();
    return;
  }

  const startedAt = performance.now();
  try {
    const { createWorld } = await import('./world/index.js');
    world = await createWorld({
      canvas: sea(),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      startedAt,
      onDock: (near) => dispatch({ type: 'dock', near }),
      onRadioDone: () => dispatch({ type: 'radioDone' }),
      onResize: () => hud.placeLabels(world?.project),
      onContextLost: () => {
        discardWorld();
        dispatch({ type: 'loadFailed' });
      },
    });
  } catch {
    world = null;
    dispatch({ type: 'loadFailed' });
    return;
  }

  // The visitor may have gone back to the profile while the world was loading.
  if (!dispatch({ type: 'loaded' })) {
    discardWorld();
    return;
  }
  world.resume();
  focusSea();
}

function enterWorkshop() {
  if (!dispatch({ type: 'enterWorkshop' })) return;
  world.enterWorkshop();
  hud.placeLabels(world.project);
  document.querySelector('#radio').focus();
}

function playRadio() {
  if (dispatch({ type: 'playRadio' })) world.playRadio();
}

function backToBoat() {
  if (!dispatch({ type: 'backToBoat' })) return;
  world.backToBoat();
  focusSea();
}

setSailButton.addEventListener('click', setSail);

// Enter on the water ties up at the pier. Listening on the container survives a canvas swap.
harbor.addEventListener('keydown', (event) => {
  if (event.code === 'Enter' && event.target === sea()) enterWorkshop();
});

// One touch anywhere on the desk asks the radio's question.
harbor.addEventListener('click', (event) => {
  if (event.target === sea() && state.mode === 'workshop') playRadio();
});

// Header links always lead back to the page. No preventDefault: the browser's
// own jump to the section runs after this handler has put the page back.
for (const link of document.querySelectorAll('.site-header a')) {
  link.addEventListener('click', () => {
    if (state.mode === 'profile') return;
    world?.pause();
    dispatch({ type: 'showProfile' });
  });
}

// Hooks for automated checks: a readable state dump and a deterministic clock.
window.render_game_to_text = () => JSON.stringify({
  mode: state.mode,
  nearDock: state.nearDock,
  radio: state.radio,
  ...world?.snapshot(),
});
window.advanceTime = (ms) => world?.advance(ms);

// ?stats=1 shows how long the world took to appear and how smoothly it runs,
// for reading the numbers off a real phone.
const stats = Object.assign(document.createElement('p'), { id: 'stats', hidden: true });
document.querySelector('#hud').append(stats);
if (new URLSearchParams(location.search).get('stats') === '1') {
  setInterval(() => {
    const numbers = world?.snapshot();
    stats.hidden = !numbers || numbers.loadMs === null;
    if (!stats.hidden) stats.textContent = `load ${numbers.loadMs} ms · ${numbers.fps} fps`;
  }, 500);
}

document.body.dataset.mode = state.mode;
hud.render(state);
setSailButton.hidden = false;
document.querySelector('#sail-hint').hidden = false;
