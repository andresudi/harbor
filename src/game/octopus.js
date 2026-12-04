// A large octopus in the open water north-west of the island, in front of the basalt rocks.
// It dives when the visitor's boat comes close, tentacles first, and surfaces again once the
// boat has gone. Scenery only: it blocks nothing and offers no action. World coordinates. No Three.js.

export const OCTOPUS = {
  // North-west of the harbor, in clear navigable water beyond the western village and lighthouse.
  x: -82,
  z: -62,
  // Starts diving inside `dive`; surfaces again beyond `surface`, so a boat idling between the
  // two never makes it bob up and down.
  dive: 14.5,
  surface: 20.5,
  diveTime: 0.66,
  // The tentacles are under by this share of the dive, the head by HEAD_UNDER.
  tentaclesUnder: 0.36,
  // How far its 1.15x-scaled tentacles and head reach from its centre.
  reach: 11.5,
  headRadius: 4.6,
};

// The head starts down once the tentacles are well on their way, and is under early enough that
// a boat at full speed (11 units/s) from the edge of the range never meets it above water.
const HEAD_START = 0.35;
const HEAD_UNDER = 0.85;
const SWAY_PERIOD = 7;

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const ease = (n) => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};

export function createOctopusState() {
  return { phase: 'up', progress: 0, clock: 0 };
}

function pose(state, still = false) {
  return {
    phase: state.phase,
    progress: state.progress,
    tentacleSink: ease(state.progress / OCTOPUS.tentaclesUnder),
    headSink: ease((state.progress - HEAD_START) / (HEAD_UNDER - HEAD_START)),
    sway: still ? 0 : Math.sin((state.clock / SWAY_PERIOD) * Math.PI * 2),
    clock: state.clock,
  };
}

/** Advances the octopus by `dt` seconds and returns how far it has dived. */
export function stepOctopus(state, { dt = 0, boat = null, reducedMotion = false } = {}) {
  const d = boat ? Math.hypot(boat.x - OCTOPUS.x, boat.z - OCTOPUS.z) : Infinity;
  if (reducedMotion) {
    // No dive to watch: it is simply gone while the boat is close, and back once it has left.
    if (state.phase !== 'under' && d < OCTOPUS.dive) Object.assign(state, { phase: 'under', progress: 1 });
    else if (state.phase !== 'up' && d > OCTOPUS.surface) Object.assign(state, { phase: 'up', progress: 0 });
    return pose(state, true);
  }
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  state.clock += step;

  if ((state.phase === 'up' || state.phase === 'surfacing') && d < OCTOPUS.dive) state.phase = 'diving';
  else if ((state.phase === 'under' || state.phase === 'diving') && d > OCTOPUS.surface) state.phase = 'surfacing';

  const rate = step / OCTOPUS.diveTime;
  if (state.phase === 'diving') {
    state.progress = Math.min(1, state.progress + rate);
    if (state.progress === 1) state.phase = 'under';
  } else if (state.phase === 'surfacing') {
    state.progress = Math.max(0, state.progress - rate);
    if (state.progress === 0) state.phase = 'up';
  }
  return pose(state);
}
