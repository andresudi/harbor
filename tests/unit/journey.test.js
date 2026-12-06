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

test('multi-place docking, autopilot, and panel opening from sailing', () => {
  const sailing = run('setSail', 'loaded');
  const auto = transition(sailing, {
    type: 'startAutopilot',
    place: 'lighthouse',
    action: { kind: 'panel', target: 'contact' },
  });
  expect(auto.autopilot).toEqual({ place: 'lighthouse', action: { kind: 'panel', target: 'contact' } });
  expect(transition(auto, { type: 'cancelAutopilot' }).autopilot).toBeNull();

  const arrived = transition(auto, { type: 'arriveAutopilot' });
  expect(arrived).toMatchObject({ autopilot: null, nearDock: true, nearPlace: 'lighthouse' });

  const opened = transition(arrived, { type: 'openPanel', panelId: 'contact' });
  expect(opened).toMatchObject({ mode: 'panel', activePanel: 'contact', panelReturnMode: 'sailing' });
  expect(transition(opened, { type: 'closePanel' }).mode).toBe('sailing');
});

test('entering and leaving a non-workshop exhibit keeps panel return clean', () => {
  const s = run('setSail', 'loaded', { type: 'dock', near: true, place: 'ampera' }, {
    type: 'enterExhibit',
    exhibit: 'ampera',
    projectId: 'palembang-3d',
  });
  expect(s).toMatchObject({ mode: 'exhibit', activeExhibit: 'ampera', activePanel: 'palembang-3d' });
  const paneled = transition(s, { type: 'openPanel', panelId: 'palembang-3d' });
  expect(transition(paneled, { type: 'closePanel' }).mode).toBe('exhibit');
  expect(transition(s, { type: 'backToBoat' })).toMatchObject({ mode: 'sailing', activeExhibit: null, nearPlace: 'ampera' });
});

test('text version can be opened while loading or sailing and returns cleanly', () => {
  const fromLoading = run('setSail', 'showText', 'loaded');
  expect(fromLoading).toMatchObject({ mode: 'text', loaded: true });
  expect(transition(fromLoading, { type: 'closeText' }).mode).toBe('sailing');

  const fromSailing = run('setSail', 'loaded', 'showText');
  expect(fromSailing.mode).toBe('text');
  expect(transition(fromSailing, { type: 'closeText' }).mode).toBe('sailing');
});

test('opening text directly from profile returns to profile on closeText for lazy 3D boot', () => {
  const resume = run('showText');
  expect(resume).toMatchObject({ mode: 'text', loaded: false, textReturnMode: 'profile' });
  const closed = transition(resume, { type: 'closeText' });
  expect(closed).toMatchObject({ mode: 'profile', loaded: false, textReturnMode: null });
  expect(transition(closed, { type: 'setSail' }).mode).toBe('loading');
});

test('a world failure while reading text makes closeText return to failed for clean retry', () => {
  const failedInText = run('setSail', 'showText', 'loadFailed');
  expect(failedInText).toMatchObject({ mode: 'text', loaded: false, textReturnMode: 'failed' });
  const closed = transition(failedInText, { type: 'closeText' });
  expect(closed.mode).toBe('failed');
  expect(transition(closed, { type: 'setSail' }).mode).toBe('loading');
});
