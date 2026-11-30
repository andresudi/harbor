import { test, expect } from 'vitest';
import { planRoute, stepAutopilot, isSegmentClear } from '../../src/game/autopilot.js';
import { stepBoat } from '../../src/game/boat.js';
import { BOAT_START, PLACES, DOCK_RADIUS, isWater, nearestPlace } from '../../src/game/island.js';

function simulateTrip(start, targetPlace) {
  let route = planRoute(start, targetPlace);
  expect(route, `route to ${targetPlace}`).not.toBeNull();
  const boat = { x: start.x, z: start.z, heading: 0 };
  let arrived = false;
  for (let i = 0; i < 600; i += 1) {
    const step = stepAutopilot(route, boat);
    route = step.remaining;
    if (step.arrived) {
      arrived = true;
      break;
    }
    stepBoat(boat, step.vector, 0.05, isWater);
    expect(isWater(boat.x, boat.z), `wet during trip to ${targetPlace}`).toBe(true);
  }
  return { boat, arrived };
}

test('planRoute returns null for an unknown place', () => {
  expect(planRoute(BOAT_START, 'nowhere')).toBeNull();
});

test('every planned leg stays on water from BOAT_START to each of the 5 docks', () => {
  for (const placeId of Object.keys(PLACES)) {
    const route = planRoute(BOAT_START, placeId);
    let prev = [BOAT_START.x, BOAT_START.z];
    for (const wp of route) {
      expect(isSegmentClear(prev, wp), `segment to ${placeId}`).toBe(true);
      prev = wp;
    }
    const { boat, arrived } = simulateTrip(BOAT_START, placeId);
    expect(arrived, `arrived at ${placeId}`).toBe(true);
    expect(nearestPlace(boat.x, boat.z)).toBe(placeId);
  }
});

test('autopilot sails cleanly between every pair of island docks without getting stuck', () => {
  const ids = Object.keys(PLACES);
  for (const fromId of ids) {
    for (const toId of ids) {
      if (fromId === toId) continue;
      const { boat, arrived } = simulateTrip(PLACES[fromId].dock, toId);
      expect(arrived, `${fromId} -> ${toId}`).toBe(true);
      const dist = Math.hypot(boat.x - PLACES[toId].dock.x, boat.z - PLACES[toId].dock.z);
      expect(dist, `${fromId} -> ${toId}`).toBeLessThan(DOCK_RADIUS);
    }
  }
});

test('autopilot gets clear from anywhere within reach of a dock, even tucked behind a pier', () => {
  const ids = Object.keys(PLACES);
  const stuck = [];
  for (const fromId of ids) {
    const { x: cx, z: cz } = PLACES[fromId].dock;
    for (let ox = -DOCK_RADIUS; ox <= DOCK_RADIUS; ox += 1) {
      for (let oz = -DOCK_RADIUS; oz <= DOCK_RADIUS; oz += 1) {
        const start = { x: cx + ox, z: cz + oz };
        if (Math.hypot(ox, oz) >= DOCK_RADIUS || !isWater(start.x, start.z)) continue;
        for (const toId of ids) {
          if (toId !== fromId && !simulateTrip(start, toId).arrived) stuck.push(`${start.x},${start.z} -> ${toId}`);
        }
      }
    }
  }
  expect(stuck).toEqual([]);
});

test('stepAutopilot reports immediate arrival when already at the dock', () => {
  const dock = PLACES.gate.dock;
  const route = planRoute(dock, 'gate');
  expect(stepAutopilot(route, dock)).toMatchObject({ vector: [0, 0], arrived: true });
});
