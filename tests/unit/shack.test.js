import { test, expect } from 'vitest';
import { planIsland } from '../../src/game/islandPlan.js';
import { TERRACES } from '../../src/game/island.js';
import { buildShack } from '../../src/world/island/shack.js';
import { applyContactShade } from '../../src/world/island/chunks.js';

const plan = () => planIsland(391);
const sample = () => plan().houses.find((h) => h.level === 1 && !h.extras.stilts);

function luminance(geometry, include) {
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  let sum = 0, count = 0;
  for (let i = 0; i < position.count; i++) {
    if (!include(position.getY(i))) continue;
    sum += color.getX(i) + color.getY(i) + color.getZ(i);
    count++;
  }
  return sum / count;
}

test('the same house is built identically every time', () => {
  const house = sample();
  const first = buildShack(house).solid;
  const second = buildShack(house).solid;
  for (const name of ['position', 'normal', 'color']) {
    expect(first.getAttribute(name).array).toEqual(second.getAttribute(name).array);
  }
});

test('every house stays within its triangle budget', () => {
  for (const house of plan().houses) {
    expect(buildShack(house).solid.getAttribute('position').count / 3).toBeLessThanOrEqual(3000);
  }
});

test('contact shading darkens the foot of the walls', () => {
  const house = sample();
  const { solid } = buildShack(house);
  const ground = TERRACES[house.level].height;
  const floor = y => y < ground + 0.3;
  const before = luminance(solid, floor);
  applyContactShade(solid);
  expect(luminance(solid, floor)).toBeLessThan(before);
  expect(luminance(solid, floor)).toBeLessThan(luminance(solid, y => y > ground + 1.5 && y < ground + 2.5));
});
