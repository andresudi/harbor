import { describe, expect, test } from 'vitest';
import {
  WALK_DURATION_S,
  createGateState,
  resetGate,
  stepGate,
  triggerWalkThrough,
} from '../../src/game/exhibits/wilwatiktaGate.js';

describe('wilwatiktaGate state machine', () => {
  test('starts outside on the stone steps with lamps unlit', () => {
    const state = createGateState();
    expect(state.phase).toBe('outside');
    expect(state.lampsLit).toBe(false);
    expect(state.walkProgress).toBe(0);
  });

  test('transitions outside -> walking -> courtyard over ~1.8s with eased walkProgress', () => {
    const initial = createGateState();
    const walking = triggerWalkThrough(initial, { reducedMotion: false });
    expect(walking.phase).toBe('walking');
    expect(walking.lampsLit).toBe(true);
    expect(walking.walkProgress).toBe(0);

    const quarter = stepGate(walking, WALK_DURATION_S * 0.25);
    expect(quarter.phase).toBe('walking');
    expect(quarter.lampsLit).toBe(true);
    expect(quarter.walkProgress).toBeGreaterThan(0);
    expect(quarter.walkProgress).toBeLessThan(0.5);

    const half = stepGate(quarter, WALK_DURATION_S * 0.25);
    expect(half.phase).toBe('walking');
    expect(half.walkProgress).toBeCloseTo(0.5, 4);

    const threeQuarters = stepGate(half, WALK_DURATION_S * 0.25);
    expect(threeQuarters.phase).toBe('walking');
    expect(threeQuarters.walkProgress).toBeGreaterThan(0.5);
    expect(threeQuarters.walkProgress).toBeLessThan(1);

    const arrived = stepGate(threeQuarters, WALK_DURATION_S * 0.25);
    expect(arrived.phase).toBe('courtyard');
    expect(arrived.lampsLit).toBe(true);
    expect(arrived.walkProgress).toBe(1);

    // Stepping after arrival is a no-op.
    expect(stepGate(arrived, 0.5)).toBe(arrived);
  });

  test('ignores repeat taps while walking (returns same state object)', () => {
    const started = triggerWalkThrough(createGateState(), { reducedMotion: false });
    const midWalk = stepGate(started, 0.4);
    expect(midWalk.phase).toBe('walking');

    const ignored = triggerWalkThrough(midWalk, { reducedMotion: false });
    expect(ignored).toBe(midWalk);

    const ignoredReduced = triggerWalkThrough(midWalk, { reducedMotion: true });
    expect(ignoredReduced).toBe(midWalk);
  });

  test('resetGate returns to outside with lamps unlit and progress at 0', () => {
    const courtyard = triggerWalkThrough(createGateState(), { reducedMotion: true });
    expect(courtyard.phase).toBe('courtyard');

    const fresh = resetGate();
    expect(fresh.phase).toBe('outside');
    expect(fresh.lampsLit).toBe(false);
    expect(fresh.walkProgress).toBe(0);
  });

  test('reducedMotion jumps straight to courtyard with lamps lit', () => {
    const initial = createGateState();
    const result = triggerWalkThrough(initial, { reducedMotion: true });
    expect(result.phase).toBe('courtyard');
    expect(result.lampsLit).toBe(true);
    expect(result.walkProgress).toBe(1);
  });

  test('replay from courtyard starts a fresh walk-through from progress 0', () => {
    const arrived = stepGate(
      triggerWalkThrough(createGateState(), { reducedMotion: false }),
      WALK_DURATION_S + 0.1,
    );
    expect(arrived.phase).toBe('courtyard');

    const replaying = triggerWalkThrough(arrived, { reducedMotion: false });
    expect(replaying.phase).toBe('walking');
    expect(replaying.lampsLit).toBe(true);
    expect(replaying.walkProgress).toBe(0);
  });

  test('ignores non-positive or non-finite dt and stepping while outside', () => {
    const outside = createGateState();
    expect(stepGate(outside, 0.2)).toBe(outside);

    const walking = triggerWalkThrough(outside, { reducedMotion: false });
    expect(stepGate(walking, 0)).toBe(walking);
    expect(stepGate(walking, -0.3)).toBe(walking);
    expect(stepGate(walking, Number.NaN)).toBe(walking);
  });
});
