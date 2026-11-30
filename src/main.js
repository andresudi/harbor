import { initial, transition } from './game/journey.js';
import { createHud } from './ui/hud.js';
import { createProjectPanel } from './ui/projectPanel.js';

const setSailButton = document.querySelector('#set-sail');
const harbor = document.querySelector('#harbor');
const sea = () => harbor.querySelector('#sea');

const query = new URLSearchParams(location.search);
const variant = query.get('island') === '1' ? 'island' : 'harbor';
document.body.dataset.variant = variant;
let state = initial;
// `world` exists exactly while `state.loaded` is true. Everything that creates or
// drops it goes through loadWorld() and discardWorld(), so the two cannot disagree.
let world = null;
let pending = null; // the load in flight, shared by every Set sail that arrives meanwhile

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

/** Starts loading the world, or joins the load already running. Never two at once on one canvas. */
function loadWorld() {
  const startedAt = performance.now();
  pending ??= import('./world/index.js')
    .then(({ createWorld }) => createWorld({
      canvas: sea(),
      variant,
      quality: query.get('quality'),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      startedAt,
      onDock: (near) => dispatch({ type: 'dock', near }),
      onRadioDone: () => dispatch({ type: 'radioDone' }),
      onResize: () => hud.placeLabels(world?.project),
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

  // The visitor may have gone back to the profile while the world loaded. It waits for them there.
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
  // A held key repeats; without this check, holding Enter on Back to boat walks straight back in.
  if (event.code !== 'Enter' || event.repeat || event.target !== sea()) return;
  // The radio takes focus next. Left alone, this same key press would click it as well.
  event.preventDefault();
  enterWorkshop();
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
    // Leaving from the desk steps back onto the boat first, so the world's view
    // and the journey agree when the visitor sets sail again.
    if (state.mode === 'workshop' || state.mode === 'panel') backToBoat();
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
setSailButton.hidden = false;
document.querySelector('#sail-hint').hidden = false;
