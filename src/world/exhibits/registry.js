// Lazy factory map for all Stage 2 interactive exhibits on the island variant.
// Loaded only for `?island=1` so the legacy harbor never downloads exhibit code,
// and instantiated on first visit so initial island build time stays unaffected.

import { createCargoLedgerExhibit } from './cargoLedgerExhibit.js';
import { createPoseStudyExhibit } from './poseStudyExhibit.js';
import { createAmperaExhibit } from './amperaExhibit.js';
import { createWilwatiktaExhibit } from './wilwatiktaExhibit.js';
import { createVotingExhibit } from './votingExhibit.js';
import { createMusicExhibit } from './musicExhibit.js';

export function createExhibitFactories({ reducedMotion, onOpenProject }) {
  const options = { reducedMotion, onOpenProject };
  return new Map([
    ['cargo-ledger', () => createCargoLedgerExhibit(options)],
    ['pose-study', () => createPoseStudyExhibit(options)],
    ['ampera', () => createAmperaExhibit(options)],
    ['wilwatikta', () => createWilwatiktaExhibit(options)],
    ['voting-contract', () => createVotingExhibit(options)],
    ['music-stream', () => createMusicExhibit(options)],
  ]);
}
