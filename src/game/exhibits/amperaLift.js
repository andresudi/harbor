// Pure state machine for the Palembang 3D Ampera Bridge vertical-lift exhibit.
// No Three.js or DOM imports so it can be verified directly in unit tests.

export const LIFT_DURATIONS = {
  raising: 1.6,
  passing: 2.8,
  lowering: 1.5,
};

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutSine(t) {
  const x = clamp01(t);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

export function isLiftRunning(state) {
  return state.phase === 'raising' || state.phase === 'passing' || state.phase === 'lowering';
}

export function createLiftState() {
  return {
    phase: 'idle',
    phaseTime: 0,
    spanLift: 0,
    leverPull: 0,
    pinisiProgress: 0,
    cycles: 0,
  };
}

/**
 * Starts a lift cycle from idle/completed states.
 * Mid-cycle triggers are ignored (returning the same state reference).
 * Under reduced motion, jumps straight to the raised-and-passed state.
 */
export function triggerLift(state, { reducedMotion = false } = {}) {
  if (isLiftRunning(state)) return state;
  if (reducedMotion) {
    return {
      phase: 'reduced-open',
      phaseTime: 0,
      spanLift: 1,
      leverPull: 1,
      pinisiProgress: 1,
      cycles: state.cycles + 1,
    };
  }
  return {
    phase: 'raising',
    phaseTime: 0,
    spanLift: 0,
    leverPull: 0,
    pinisiProgress: 0,
    cycles: state.cycles,
  };
}

/**
 * Advances the lift cycle by `dt` seconds.
 * Guarantees the pinisi stays waiting (`pinisiProgress === 0`) until `spanLift === 1`,
 * and the span stays fully raised (`spanLift === 1`) until the pinisi clears (`pinisiProgress === 1`).
 */
export function stepLift(state, dt) {
  if (!Number.isFinite(dt) || dt <= 0 || !isLiftRunning(state)) return state;

  let phase = state.phase;
  let phaseTime = state.phaseTime;
  let cycles = state.cycles;
  let remaining = dt;

  // Carry excess dt across phase boundaries so large steps resolve cleanly.
  while (remaining > 0 && (phase === 'raising' || phase === 'passing' || phase === 'lowering')) {
    const duration = LIFT_DURATIONS[phase];
    const needed = duration - phaseTime;
    if (remaining < needed) {
      phaseTime += remaining;
      remaining = 0;
    } else {
      remaining -= needed;
      phaseTime = 0;
      if (phase === 'raising') phase = 'passing';
      else if (phase === 'passing') phase = 'lowering';
      else {
        phase = 'done';
        cycles += 1;
        remaining = 0;
      }
    }
  }

  if (phase === 'raising') {
    const t = clamp01(phaseTime / LIFT_DURATIONS.raising);
    return {
      phase,
      phaseTime,
      spanLift: easeInOutCubic(t),
      leverPull: easeOutCubic(clamp01(t / 0.45)),
      pinisiProgress: 0,
      cycles,
    };
  }

  if (phase === 'passing') {
    const t = clamp01(phaseTime / LIFT_DURATIONS.passing);
    return {
      phase,
      phaseTime,
      spanLift: 1,
      leverPull: 1,
      pinisiProgress: easeInOutSine(t),
      cycles,
    };
  }

  if (phase === 'lowering') {
    const t = clamp01(phaseTime / LIFT_DURATIONS.lowering);
    return {
      phase,
      phaseTime,
      spanLift: 1 - easeInOutCubic(t),
      leverPull: 1 - easeInOutCubic(clamp01(t / 0.5)),
      pinisiProgress: 1,
      cycles,
    };
  }

  return {
    phase: 'done',
    phaseTime: 0,
    spanLift: 0,
    leverPull: 0,
    pinisiProgress: 1,
    cycles,
  };
}
