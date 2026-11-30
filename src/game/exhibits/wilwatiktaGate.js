// Pure state machine for the Wilwatikta candi bentar walk-through exhibit.
// No Three.js or DOM imports so it stays trivially testable.

export const WALK_DURATION_S = 1.8;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Initial exhibit state: standing outside on the stone steps with both oil lamps unlit. */
export function createGateState() {
  return {
    phase: 'outside',
    lampsLit: false,
    walkProgress: 0,
    elapsed: 0,
  };
}

/** Resets the gate exhibit back to the outer stone steps with lamps unlit. */
export function resetGate() {
  return createGateState();
}

/**
 * Triggers the one-tap walk-through: ignites the oil lamps immediately and starts
 * gliding through the candi bentar into the courtyard.
 * Repeat taps while already `'walking'` are ignored (returns the exact same state object).
 * Under `reducedMotion: true`, jumps straight into the lit courtyard.
 */
export function triggerWalkThrough(state, { reducedMotion = false } = {}) {
  if (state.phase === 'walking') return state;
  if (reducedMotion) {
    return {
      phase: 'courtyard',
      lampsLit: true,
      walkProgress: 1,
      elapsed: WALK_DURATION_S,
    };
  }
  return {
    phase: 'walking',
    lampsLit: true,
    walkProgress: 0,
    elapsed: 0,
  };
}

/**
 * Advances an active walk-through by `dt` seconds.
 * Smoothly eases `walkProgress` from 0 to 1 over `WALK_DURATION_S`, then lands in `'courtyard'`.
 */
export function stepGate(state, dt) {
  if (state.phase !== 'walking') return state;
  if (!Number.isFinite(dt) || dt <= 0) return state;

  const elapsed = Math.min(WALK_DURATION_S, state.elapsed + dt);
  if (elapsed >= WALK_DURATION_S) {
    return {
      phase: 'courtyard',
      lampsLit: true,
      walkProgress: 1,
      elapsed: WALK_DURATION_S,
    };
  }

  const t = elapsed / WALK_DURATION_S;
  return {
    phase: 'walking',
    lampsLit: true,
    walkProgress: easeInOutCubic(t),
    elapsed,
  };
}
