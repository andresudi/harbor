import { describe, expect, test } from 'vitest';
import {
  LIFT_DURATIONS,
  createLiftState,
  isLiftRunning,
  stepLift,
  triggerLift,
} from '../../src/game/exhibits/amperaLift.js';

describe('amperaLift state machine', () => {
  test('starts idle with lowered span, unpulled lever, and waiting pinisi', () => {
    const state = createLiftState();
    expect(state).toEqual({
      phase: 'idle',
      phaseTime: 0,
      spanLift: 0,
      leverPull: 0,
      pinisiProgress: 0,
      cycles: 0,
    });
    expect(isLiftRunning(state)).toBe(false);
    expect(stepLift(state, 0.5)).toBe(state);
  });

  test('runs full cycle idle -> raising -> passing -> lowering -> done while enforcing clearance', () => {
    let state = triggerLift(createLiftState(), { reducedMotion: false });
    expect(state.phase).toBe('raising');
    expect(state.spanLift).toBe(0);
    expect(state.pinisiProgress).toBe(0);

    const seenPhases = new Set([state.phase]);
    const dt = 0.05;
    let maxSpanDuringRaise = 0;
    let minSpanDuringPass = 1;
    let minPinisiDuringLower = 1;

    // Step through more than the full duration in small increments.
    const totalSteps = Math.ceil(
      (LIFT_DURATIONS.raising + LIFT_DURATIONS.passing + LIFT_DURATIONS.lowering + 0.5) / dt,
    );
    for (let i = 0; i < totalSteps; i += 1) {
      state = stepLift(state, dt);
      seenPhases.add(state.phase);

      if (state.phase === 'raising') {
        // Pinisi must stay completely clear in front of the bridge until span is fully raised.
        expect(state.pinisiProgress).toBe(0);
        maxSpanDuringRaise = Math.max(maxSpanDuringRaise, state.spanLift);
      } else if (state.phase === 'passing') {
        // Span must remain locked at full height for the entire vessel passage.
        expect(state.spanLift).toBe(1);
        expect(state.leverPull).toBe(1);
        minSpanDuringPass = Math.min(minSpanDuringPass, state.spanLift);
      } else if (state.phase === 'lowering') {
        // Span must not begin lowering until the pinisi stern has completely cleared.
        expect(state.pinisiProgress).toBe(1);
        minPinisiDuringLower = Math.min(minPinisiDuringLower, state.pinisiProgress);
      }
    }

    expect([...seenPhases]).toEqual(['raising', 'passing', 'lowering', 'done']);
    expect(maxSpanDuringRaise).toBeGreaterThan(0.5);
    expect(minSpanDuringPass).toBe(1);
    expect(minPinisiDuringLower).toBe(1);

    expect(state.phase).toBe('done');
    expect(state.spanLift).toBe(0);
    expect(state.leverPull).toBe(0);
    expect(state.pinisiProgress).toBe(1);
    expect(state.cycles).toBe(1);
    expect(isLiftRunning(state)).toBe(false);
  });

  test('ignores repeat triggers mid-cycle across raising, passing, and lowering', () => {
    let state = triggerLift(createLiftState());

    // Mid-raising
    state = stepLift(state, LIFT_DURATIONS.raising * 0.5);
    expect(state.phase).toBe('raising');
    expect(triggerLift(state)).toBe(state);
    expect(triggerLift(state, { reducedMotion: true })).toBe(state);

    // Mid-passing
    state = stepLift(state, LIFT_DURATIONS.raising * 0.5 + LIFT_DURATIONS.passing * 0.5);
    expect(state.phase).toBe('passing');
    expect(triggerLift(state)).toBe(state);

    // Mid-lowering
    state = stepLift(state, LIFT_DURATIONS.passing * 0.5 + LIFT_DURATIONS.lowering * 0.5);
    expect(state.phase).toBe('lowering');
    expect(triggerLift(state)).toBe(state);
  });

  test('replays cleanly after completion and resets on re-enter', () => {
    let state = triggerLift(createLiftState());
    state = stepLift(state, LIFT_DURATIONS.raising + LIFT_DURATIONS.passing + LIFT_DURATIONS.lowering + 0.1);
    expect(state.phase).toBe('done');
    expect(state.cycles).toBe(1);
    expect(state.pinisiProgress).toBe(1);

    // Triggering again resets pinisi to waiting and starts a second cycle.
    const replayed = triggerLift(state);
    expect(replayed.phase).toBe('raising');
    expect(replayed.pinisiProgress).toBe(0);
    expect(replayed.spanLift).toBe(0);
    expect(replayed.cycles).toBe(1);

    const finishedAgain = stepLift(
      replayed,
      LIFT_DURATIONS.raising + LIFT_DURATIONS.passing + LIFT_DURATIONS.lowering + 0.1,
    );
    expect(finishedAgain.phase).toBe('done');
    expect(finishedAgain.cycles).toBe(2);

    // Fresh state on re-enter returns to idle waiting state.
    const reset = createLiftState();
    expect(reset.phase).toBe('idle');
    expect(reset.spanLift).toBe(0);
    expect(reset.pinisiProgress).toBe(0);
    expect(reset.cycles).toBe(0);
  });

  test('under reducedMotion jumps immediately to raised-and-passed state', () => {
    const idle = createLiftState();
    const open = triggerLift(idle, { reducedMotion: true });

    expect(open).toEqual({
      phase: 'reduced-open',
      phaseTime: 0,
      spanLift: 1,
      leverPull: 1,
      pinisiProgress: 1,
      cycles: 1,
    });
    expect(isLiftRunning(open)).toBe(false);
    // Stepping holds the open-and-passed state without motion.
    expect(stepLift(open, 2.0)).toBe(open);
  });

  test('ignores non-positive or non-finite dt steps', () => {
    const running = triggerLift(createLiftState());
    expect(stepLift(running, 0)).toBe(running);
    expect(stepLift(running, -0.5)).toBe(running);
    expect(stepLift(running, Number.NaN)).toBe(running);
  });
});
