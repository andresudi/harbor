import { test, expect } from 'vitest';
import { EXAMPLE_TRACE, PULSE_MS, pulseProgress } from '../../src/game/trace.js';

test('exactly one receiver gets the event, and the answer names it', () => {
  const hit = EXAMPLE_TRACE.receivers.filter((r) => r.receives);
  expect(hit).toHaveLength(1);
  expect(EXAMPLE_TRACE.answer).toContain(hit[0].id);
  expect(EXAMPLE_TRACE.answer).toContain(EXAMPLE_TRACE.sender.id);
});

test('the pulse runs 0 to 1 over PULSE_MS and clamps', () => {
  expect(pulseProgress(0, false)).toBe(0);
  expect(pulseProgress(PULSE_MS / 2, false)).toBeCloseTo(0.5);
  expect(pulseProgress(PULSE_MS * 3, false)).toBe(1);
});

test('reduced motion jumps to the end', () => {
  expect(pulseProgress(0, true)).toBe(1);
});
