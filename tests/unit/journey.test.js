import { test, expect } from 'vitest';
import { initial, transition } from '../../src/game/journey.js';

const run = (...events) =>
  events.reduce((s, e) => transition(s, typeof e === 'string' ? { type: e } : e), initial);
const docked = ['setSail', 'loaded', { type: 'dock', near: true }];

test('the full journey', () => {
  const s = run(...docked, 'enterWorkshop', 'playRadio', 'radioDone', 'exploreProject');
  expect(s.mode).toBe('panel');
  expect(transition(s, { type: 'backToBoat' })).toMatchObject({ mode: 'sailing', nearDock: true });
});

test('cannot enter the workshop away from the pier', () => {
  const s = run('setSail', 'loaded');
  expect(transition(s, { type: 'enterWorkshop' })).toBe(s);
});

test('Set sail while loading is ignored', () => {
  const s = run('setSail');
  expect(transition(s, { type: 'setSail' })).toBe(s);
});

test('playRadio mid-pulse is ignored, and replays once answered', () => {
  const playing = run(...docked, 'enterWorkshop', 'playRadio');
  expect(transition(playing, { type: 'playRadio' })).toBe(playing);
  expect(run(...docked, 'enterWorkshop', 'playRadio', 'radioDone', 'playRadio').radio).toBe('playing');
});

test('the panel needs an answer first', () => {
  const s = run(...docked, 'enterWorkshop');
  expect(transition(s, { type: 'exploreProject' })).toBe(s);
});

test('closing the panel keeps the answer on the desk', () => {
  expect(run(...docked, 'enterWorkshop', 'playRadio', 'radioDone', 'exploreProject', 'closePanel'))
    .toMatchObject({ mode: 'workshop', radio: 'answered' });
});

test('leaving for the profile and returning skips loading', () => {
  expect(run('setSail', 'loaded', 'showProfile', 'setSail').mode).toBe('sailing');
});

test('a failed load can be retried', () => {
  expect(run('setSail', 'loadFailed').mode).toBe('failed');
  expect(run('setSail', 'loadFailed', 'setSail').mode).toBe('loading');
});

test('losing the world while on the profile forces a reload on the next Set sail', () => {
  const s = run('setSail', 'loaded', 'showProfile', 'loadFailed');
  expect(s).toMatchObject({ mode: 'profile', loaded: false });
  expect(transition(s, { type: 'setSail' }).mode).toBe('loading');
});

test('a load that finishes after the visitor returned to the profile is kept', () => {
  const s = run('setSail', 'showProfile', 'loaded');
  expect(s).toMatchObject({ mode: 'profile', loaded: true });
  expect(transition(s, { type: 'setSail' }).mode).toBe('sailing');
});

test('losing the world mid-journey fails and forces a reload', () => {
  expect(run(...docked, 'enterWorkshop', 'loadFailed')).toMatchObject({ mode: 'failed', loaded: false });
});
