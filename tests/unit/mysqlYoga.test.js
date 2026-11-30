import { describe, expect, test } from 'vitest';
import {
  CARGO_RECORDS,
  INITIAL_POSE_ANGLE,
  POSE_STEP,
  dragToDelta,
  formatWaitingSummary,
  poseDegrees,
  queryWaitingCargo,
  stepPoseAngle,
  wrapPoseAngle,
} from '../../src/game/exhibits/mysqlYoga.js';

describe('MySQL MCP Go cargo ledger logic', () => {
  test('default CARGO_RECORDS defines C-07 waiting on dock and C-12 loaded on boat', () => {
    expect(CARGO_RECORDS).toEqual([
      { id: 'C-07', status: 'Waiting', location: 'Workshop dock' },
      { id: 'C-12', status: 'Loaded', location: 'Docked boat' },
    ]);
  });

  test('queryWaitingCargo returns only C-07 (not C-12) from default records', () => {
    const waiting = queryWaitingCargo();
    expect(waiting).toHaveLength(1);
    expect(waiting[0].id).toBe('C-07');
    expect(waiting.map((r) => r.id)).not.toContain('C-12');
  });

  test('queryWaitingCargo derives its answer dynamically from record statuses', () => {
    const swapped = [
      { id: 'C-07', status: 'Loaded', location: 'Docked boat' },
      { id: 'C-12', status: 'Waiting', location: 'Workshop dock' },
    ];
    expect(queryWaitingCargo(swapped).map((r) => r.id)).toEqual(['C-12']);

    const allLoaded = CARGO_RECORDS.map((r) => ({ ...r, status: 'Loaded' }));
    expect(queryWaitingCargo(allLoaded)).toEqual([]);

    const allWaiting = CARGO_RECORDS.map((r) => ({ ...r, status: 'Waiting' }));
    expect(queryWaitingCargo(allWaiting).map((r) => r.id)).toEqual(['C-07', 'C-12']);
  });

  test('formatWaitingSummary builds readable English status lines', () => {
    expect(formatWaitingSummary(queryWaitingCargo())).toBe('C-07 is still waiting at the workshop dock.');
    expect(formatWaitingSummary([])).toBe('No cargo is waiting right now.');
    expect(formatWaitingSummary([
      { id: 'C-07', status: 'Waiting', location: 'Workshop dock' },
      { id: 'C-12', status: 'Waiting', location: 'Workshop dock' },
    ])).toBe('C-07, C-12 are still waiting.');
  });
});

describe('Yoga Fieldbook pose study turntable logic', () => {
  test('stepPoseAngle rotates left and right cleanly from initial angle', () => {
    const right = stepPoseAngle(INITIAL_POSE_ANGLE, POSE_STEP);
    const left = stepPoseAngle(INITIAL_POSE_ANGLE, -POSE_STEP);

    expect(right).toBeCloseTo(INITIAL_POSE_ANGLE + POSE_STEP, 10);
    expect(left).toBeCloseTo(INITIAL_POSE_ANGLE - POSE_STEP, 10);
    expect(stepPoseAngle(right, -POSE_STEP)).toBeCloseTo(INITIAL_POSE_ANGLE, 10);
  });

  test('stepPoseAngle and wrapPoseAngle wrap cleanly into [-Math.PI, Math.PI]', () => {
    const pastPos = stepPoseAngle(Math.PI - 0.1, 0.4);
    expect(pastPos).toBeGreaterThanOrEqual(-Math.PI);
    expect(pastPos).toBeLessThanOrEqual(Math.PI);
    expect(pastPos).toBeCloseTo(-Math.PI + 0.3, 10);

    const pastNeg = stepPoseAngle(-Math.PI + 0.1, -0.4);
    expect(pastNeg).toBeGreaterThanOrEqual(-Math.PI);
    expect(pastNeg).toBeLessThanOrEqual(Math.PI);
    expect(pastNeg).toBeCloseTo(Math.PI - 0.3, 10);

    expect(wrapPoseAngle(Math.PI * 3)).toBeCloseTo(Math.PI, 10);
    expect(wrapPoseAngle(-Math.PI * 3)).toBeCloseTo(-Math.PI, 10);
    expect(Object.is(wrapPoseAngle(0), 0)).toBe(true);
  });

  test('dragToDelta converts horizontal pointer movement to signed radians', () => {
    expect(dragToDelta(0, 400)).toBe(0);
    expect(dragToDelta(100, 400)).toBeCloseTo(Math.PI / 2, 10);
    expect(dragToDelta(-200, 400)).toBeCloseTo(-Math.PI, 10);
    expect(dragToDelta(400, 400)).toBeCloseTo(Math.PI * 2, 10);
    expect(dragToDelta(50, 0)).toBe(0);
    expect(dragToDelta(50, -100)).toBe(0);
  });

  test('poseDegrees normalizes angles into [0, 359]', () => {
    expect(poseDegrees(0)).toBe(0);
    expect(poseDegrees(Math.PI / 2)).toBe(90);
    expect(poseDegrees(-Math.PI / 2)).toBe(270);
    expect(poseDegrees(INITIAL_POSE_ANGLE)).toBe(Math.round((INITIAL_POSE_ANGLE * 180) / Math.PI));
  });
});
