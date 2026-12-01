// The six interactive project exhibits. Each one is its own file, fetched after the harbor is on
// screen (see loader.js), so Set sail never waits for them; a scene is built on its first visit.
// Each value resolves to the exhibit's factory, called with { reducedMotion, onOpenProject }.
export const EXHIBIT_LOADERS = new Map([
  ['cargo-ledger', () => import('./cargoLedgerExhibit.js').then((m) => m.createCargoLedgerExhibit)],
  ['pose-study', () => import('./poseStudyExhibit.js').then((m) => m.createPoseStudyExhibit)],
  ['ampera', () => import('./amperaExhibit.js').then((m) => m.createAmperaExhibit)],
  ['wilwatikta', () => import('./wilwatiktaExhibit.js').then((m) => m.createWilwatiktaExhibit)],
  ['voting-contract', () => import('./votingExhibit.js').then((m) => m.createVotingExhibit)],
  ['music-stream', () => import('./musicExhibit.js').then((m) => m.createMusicExhibit)],
]);
