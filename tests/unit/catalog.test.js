import { test, expect } from 'vitest';
import {
  PROFILE, PROJECT_GROUPS, PROJECTS, PLACE_DOCKS, exhibitsAt, getProject, getProjectsByGroup, getPanelContent,
} from '../../src/game/catalog.js';
import { PLACES } from '../../src/game/island.js';

test('catalog holds all 7 projects across 3 groups, each bound to a real island place', () => {
  expect(PROJECTS).toHaveLength(7);
  expect(PROJECT_GROUPS.map((g) => g.id)).toEqual(['tools', 'worlds', 'blockchain']);
  for (const project of PROJECTS) {
    expect(PLACES[project.place], project.id).toBeDefined();
    expect(project.sourceUrl).toMatch(/^https:\/\/github\.com\/andresudi\//);
  }
  const groupedCount = getProjectsByGroup().reduce((sum, g) => sum + g.projects.length, 0);
  expect(groupedCount).toBe(7);
});

test('every island place has at least one dock action and caption', () => {
  for (const placeId of Object.keys(PLACES)) {
    const dock = PLACE_DOCKS[placeId];
    expect(dock, placeId).toBeDefined();
    expect(dock.caption.length).toBeGreaterThan(0);
    expect(dock.actions.length).toBeGreaterThan(0);
  }
  expect(PLACE_DOCKS.workshop.actions.map((a) => a.label)).toEqual(['Enter workshop', 'Cargo ledger']);
  expect(PLACE_DOCKS.house.actions.map((a) => a.label)).toEqual(['About', 'Pose study']);
  expect(PLACE_DOCKS.lighthouse.actions.map((a) => a.label)).toEqual(['Contact', 'Voting contract', 'Music stream']);
});

test('the lookout dock offers its note, which has no links', () => {
  expect(PLACE_DOCKS.lookout.caption).toBe('Lookout islet. A lantern marks the pier.');
  expect(PLACE_DOCKS.lookout.actions).toEqual([
    { id: 'open-lookout-note', label: 'Read the lookout note', kind: 'panel', target: 'lookout-note' },
  ]);
  expect(getPanelContent('lookout-note')).toEqual({
    id: 'lookout-note', kicker: 'Lookout islet', title: 'Lookout note',
    paragraphs: ['Look for the whale and her calves on the west side of the harbor entrance. Sail a little closer and you may see her tail before she dives.'],
    note: '', links: [],
  });
});

test('getPanelContent resolves about, contact, and every project with verified links', () => {
  expect(PROFILE.role).toBe('Software engineer');
  const about = getPanelContent('about');
  expect(about).toMatchObject({ kicker: 'About', title: 'About Andre' });
  expect(about.paragraphs.join(' ')).toContain('Software Engineer');
  expect(about.paragraphs.join(' ')).toContain('7+ years');
  expect(getPanelContent('contact').links.map((l) => l.href)).toEqual([PROFILE.linkedin, PROFILE.github]);
  expect(getPanelContent('palembang-3d').links.map((l) => l.href)).toEqual([
    'https://andresudi.github.io/palembang-3d/',
    'https://github.com/andresudi/palembang-3d',
  ]);
  expect(getPanelContent('yoga-fieldbook').links.map((l) => l.href)).toEqual([
    'https://yoga-fieldbook.netlify.app/poses',
    'https://github.com/andresudi/your-practice',
  ]);
  expect(getPanelContent('wilwatikta').links.map((l) => l.href)).toEqual([
    'https://github.com/andresudi/wilwatikta',
  ]);
  expect(getProject('voting-smart-contract').sourceUrl).toBe('https://github.com/andresudi/Voting-Smart-Contract');
  expect(getProject('dindie-music').sourceUrl).toBe('https://github.com/andresudi/DIndieMusicStreaming');
});

test('each pier names the exhibits a visitor can enter there, without the workshop', () => {
  expect(exhibitsAt('workshop')).toEqual(['cargo-ledger']);
  expect(exhibitsAt('lighthouse')).toEqual(['voting-contract', 'music-stream']);
  expect(exhibitsAt('house')).toEqual(['pose-study']);
  expect(exhibitsAt('ampera')).toEqual(['ampera']);
  expect(exhibitsAt('lookout')).toEqual([]);
  expect(exhibitsAt(null)).toEqual([]);
});
