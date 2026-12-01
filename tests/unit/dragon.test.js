import { expect, test } from 'vitest';
import { dragonPassAt } from '../../src/game/dragon.js';

test('the first jump starts behind the volcano after 2.5 seconds and ends at 10', () => {
  expect(dragonPassAt(0)).toBeNull();
  expect(dragonPassAt(2.499)).toBeNull();
  expect(dragonPassAt(2.5)).toEqual({ route: 'volcano', elapsed: 0 });
  expect(dragonPassAt(9.75)).toEqual({ route: 'volcano', elapsed: 7.25 });
  expect(dragonPassAt(10)).toBeNull();
});

test('the dragon alternates landmarks with 18 seconds between jumps', () => {
  expect(dragonPassAt(27.999)).toBeNull();
  expect(dragonPassAt(28)).toEqual({ route: 'waterfall', elapsed: 0 });
  expect(dragonPassAt(35.25)).toEqual({ route: 'waterfall', elapsed: 7.25 });
  expect(dragonPassAt(35.5)).toBeNull();
  expect(dragonPassAt(53.499)).toBeNull();
  expect(dragonPassAt(53.5)).toEqual({ route: 'volcano', elapsed: 0 });
});
