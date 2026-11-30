// Pure rules for the player's boat bell and the western fisherman's wave greeting.
// Zero Three.js or DOM imports so every distance, cooldown and reduced-motion rule is unit-tested.

export const BELL_GREET_RANGE = 18; // world units — fisherman stays clearly visible in portrait frame
export const BELL_RING_DURATION = 0.9; // seconds of bell swing when ringing alone
export const BELL_GREET_COOLDOWN = 1.8; // seconds of cooldown while the fisherman waves

export function createBellState() {
  return {
    lastRingAt: -Infinity,
    ringingUntil: -Infinity,
    greetedUntil: -Infinity,
    rings: 0,
    greetings: 0,
  };
}

/**
 * Attempts to ring the bell at `clock`. Ignores repeated presses while a ring or
 * greeting is already in progress. Returns `{ state, rung, greeted }`.
 */
export function ringBell(state, { clock, boat, fisherman }) {
  if (!Number.isFinite(clock) || clock < state.ringingUntil) {
    return { state, rung: false, greeted: false };
  }
  const dist = fisherman && boat
    ? Math.hypot(fisherman.x - boat.x, fisherman.z - boat.z)
    : Infinity;
  const greeted = dist <= BELL_GREET_RANGE;
  const next = {
    lastRingAt: clock,
    ringingUntil: clock + (greeted ? BELL_GREET_COOLDOWN : BELL_RING_DURATION),
    greetedUntil: greeted ? clock + BELL_GREET_COOLDOWN : state.greetedUntil,
    rings: state.rings + 1,
    greetings: state.greetings + (greeted ? 1 : 0),
  };
  return { state: next, rung: true, greeted };
}

/**
 * Computes the bell's visual swing angle at `clock`, giving feedback even when audio is muted.
 * Under `reducedMotion`, holds a steady tilted pose while ringing instead of oscillating.
 */
export function bellPose(state, clock, reducedMotion = false) {
  const elapsed = clock - state.lastRingAt;
  const ringing = elapsed >= 0 && clock < state.ringingUntil;
  const greeted = clock < state.greetedUntil;
  if (!ringing) return { angle: 0, ringing: false, greeted };
  if (reducedMotion) return { angle: 0.32, ringing: true, greeted };
  const duration = Math.max(0.1, state.ringingUntil - state.lastRingAt);
  const decay = Math.max(0, 1 - elapsed / duration);
  return {
    angle: Math.sin(elapsed * 26) * 0.45 * decay,
    ringing: true,
    greeted,
  };
}
