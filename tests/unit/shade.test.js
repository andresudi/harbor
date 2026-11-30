import { test, expect } from 'vitest';
import { contactShade } from '../../src/game/shade.js';

test('the foot of a wall is darkest', () => { expect(contactShade(0, 0)).toBeCloseTo(0.6); });
test('high up there is no darkening', () => { expect(contactShade(2, 0)).toBe(1); });
test('darkening fades in with height', () => { expect(contactShade(0.3, 0)).toBeLessThan(contactShade(0.9, 0)); });
test('undersides such as eaves are darker still', () => { expect(contactShade(2, -1)).toBeCloseTo(0.65); });
