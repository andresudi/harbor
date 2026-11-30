import { PLACE_DOCKS } from './game/catalog.js';
import { initial, transition } from './game/journey.js';
import { createHud } from './ui/hud.js';
import { createProjectPanel } from './ui/projectPanel.js';

const setSailButton = document.querySelector('#set-sail');
const returnHarborButton = document.querySelector('#return-harbor');
const sketchbookDialog = document.querySelector('#sketchbook-panel');
const harbor = document.querySelector('#harbor');
const sea = () => harbor.querySelector('#sea');

const query = new URLSearchParams(location.search);
const variant = query.get('island') === '1' ? 'island' : 'harbor';
const isIsland = variant === 'island';
document.body.dataset.variant = variant;

let state = initial;
// `world` exists exactly while `state.loaded` is true. Everything that creates or
// drops it goes through loadWorld() and discardWorld(), so the two cannot disagree.
let world = null;
let pending = null; // the load in flight, shared by every Set sail that arrives meanwhile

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
}, { variant });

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
      variant,
      quality: query.get('quality'),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      startedAt,
      onDock: (info) => dispatch({ type: 'dock', near: info.near, place: info.place }),
      onRadioDone: () => dispatch({ type: 'radioDone' }),
      onOpenProject: (projectId) => openInfoPanel(projectId),
      onAutopilotArrive: handleAutopilotArrive,
      onAutopilotCancel: () => dispatch({ type: 'cancelAutopilot' }),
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

  // The visitor may have switched to the profile or text view while loading. Keep it waiting.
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

function runDockAction(action) {
  if (!action) return;
  if (action.kind === 'panel') {
    openInfoPanel(action.target);
    return;
  }
  if (action.target === 'workshop') {
    enterWorkshop();
    return;
  }
  if (world?.hasExhibit(action.target)) {
    if (dispatch({ type: 'enterExhibit', exhibit: action.target, projectId: action.projectId })) {
      world.enterExhibit(action.target);
    }
    return;
  }
  // Exhibits whose 3D close-up scenes are scheduled for Phase C open their full project panel directly.
  openInfoPanel(action.projectId ?? action.target);
}

function navigateTo({ place, action }) {
  if (!isIsland || !world) return;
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
  if (state.mode !== 'workshop' || state.radio !== 'answered') return;
  if (!sketchbookDialog.open) sketchbookDialog.showModal();
}

function triggerBell() {
  if (!isIsland || state.mode !== 'sailing') return;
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
  } else if (state.mode === 'failed') {
    setSail();
  }
}

setSailButton.addEventListener('click', setSail);
returnHarborButton.addEventListener('click', closeTextVersion);

// Enter on the water ties up at the pier; KeyB rings the boat bell on the island.
harbor.addEventListener('keydown', (event) => {
  if (event.repeat || event.target !== sea()) return;
  if (isIsland && event.code === 'KeyB' && state.mode === 'sailing') {
    event.preventDefault();
    triggerBell();
    return;
  }
  // A held key repeats; without this check, holding Enter on Back to boat walks straight back in.
  if (event.code !== 'Enter') return;
  if (isIsland) {
    if (!state.nearPlace || state.autopilot) return;
    const primary = PLACE_DOCKS[state.nearPlace]?.actions[0];
    if (!primary) return;
    event.preventDefault();
    runDockAction(primary);
    return;
  }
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
    if (state.mode === 'profile' || state.mode === 'text') return;
    // Leaving from the desk steps back onto the boat first, so the world's view
    // and the journey agree when the visitor sets sail again.
    if (state.mode === 'workshop' || state.mode === 'exhibit' || state.mode === 'panel') backToBoat();
    world?.pause();
    dispatch({ type: isIsland ? 'showText' : 'showProfile' });
  });
}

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
if (isIsland) {
  // Stage 2 opens directly into the 3D harbor (no front profile page).
  setSail();
} else {
  setSailButton.hidden = false;
  document.querySelector('#sail-hint').hidden = false;
}
