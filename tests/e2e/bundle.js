// Shared by the specs; not a spec itself. Reads the build's manifest to tell what a visitor waits
// for before sailing (start-up) from what loads once the harbor is on screen (the exhibits).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

export const EXHIBIT_MODULES = {
  'cargo-ledger': 'src/world/exhibits/cargoLedgerExhibit.js',
  'pose-study': 'src/world/exhibits/poseStudyExhibit.js',
  ampera: 'src/world/exhibits/amperaExhibit.js',
  wilwatikta: 'src/world/exhibits/wilwatiktaExhibit.js',
  'voting-contract': 'src/world/exhibits/votingExhibit.js',
  'music-stream': 'src/world/exhibits/musicExhibit.js',
};

const manifest = () => JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));

/** Every file the given chunks pull in through static imports, themselves included. */
function closure(chunks, keys) {
  const files = new Set();
  const visit = (key) => {
    const chunk = chunks[key];
    if (!chunk || files.has(chunk.file)) return;
    files.add(chunk.file);
    for (const dep of chunk.imports ?? []) visit(dep);
  };
  keys.forEach(visit);
  return files;
}

/** File paths as the manifest names them, e.g. `assets/world-abc.js`. */
export function bundleSets() {
  const chunks = manifest();
  // The profile page, then what Set sail imports: the world and everything it needs at once.
  const startup = closure(chunks, ['index.html', 'src/world/index.js']);
  const exhibits = new Set([...closure(chunks, Object.values(EXHIBIT_MODULES))].filter((f) => !startup.has(f)));
  const all = readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => `assets/${f}`);
  return { startup, exhibits, all };
}

export const entryFile = (id) => manifest()[EXHIBIT_MODULES[id]].file;

export const gzipKB = (files) => [...files]
  .reduce((sum, f) => sum + gzipSync(readFileSync(`dist/${f}`)).length, 0) / 1024;

/** Holds the exhibit's own file at the network until release(); `requested` settles when the browser asks for it. */
export async function holdExhibit(page, id) {
  let markRequested;
  let release;
  const requested = new Promise((resolve) => { markRequested = resolve; });
  const released = new Promise((resolve) => { release = resolve; });
  await page.route(`**/${entryFile(id)}`, async (route) => {
    markRequested();
    await released;
    await route.continue();
  });
  return { requested, release };
}

/** Fails every request for the exhibit's own file, as a dropped connection would. */
export async function blockExhibit(page, id) {
  await page.route(`**/${entryFile(id)}`, (route) => route.abort());
}
