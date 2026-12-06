// Pure data module for the 4-spread "Behind the Build" engineering notebook.
// Rich text uses plain strings and `{ code }` tokens so the UI renders with zero innerHTML.
// No Three.js or DOM imports.

export const SKETCHBOOK_ORDER = ['repo-qa-mcp', 'mysql-mcp-go', 'palembang-3d', 'harbor'];

export const SKETCHBOOKS = {
  'repo-qa-mcp': {
    id: 'repo-qa-mcp',
    project: 'Repo Q&A MCP',
    title: 'Behind the Build',
    problem: [
      'New engineers ask “Where is this handled?”, “Who owns this?”, and “Which service consumes this event?” dozens of times in their first weeks. In a microservices workspace, one flow can span several repositories.',
    ],
    diagramLabel: 'Ink diagram showing a workspace folder with multiple repositories linked by an event arrow to repo-qa-mcp over stdio',
    decision: [
      'A single local Go binary over stdio uses plain regex and ',
      { code: 'git' },
      '. Point it at a folder of repos and it works right away, with no embeddings, API keys, or indexing step.',
    ],
    tradeoff: [
      'The search matches words and patterns across repos. Code that uses different terms can be missed. Use ',
      { code: 'read_source' },
      ' to verify the exact lines behind an answer.',
    ],
    note: [
      'The services on the desk (',
      { code: 'checkout-api' },
      ', ',
      { code: 'invoice-worker' },
      ', ',
      { code: 'email-worker' },
      ') are made-up examples.',
    ],
    links: [
      { label: 'View source ↗', href: 'https://github.com/andresudi/repo-qa-mcp', primary: true },
    ],
  },
  'mysql-mcp-go': {
    id: 'mysql-mcp-go',
    project: 'MySQL MCP Go',
    title: 'Behind the Build',
    problem: [
      'Letting an AI client query a real MySQL database is useful for debugging, but naive read-only tricks leak writes: in MySQL, DDL statements cause an implicit commit that exits ',
      { code: 'START TRANSACTION READ ONLY' },
      ' before dropping or creating tables.',
    ],
    diagramLabel: 'Ink diagram showing four read-only safety layers from MCP client to MySQL: startup SHOW GRANTS check, statement allow-list, read-only transaction with row and timeout limits, and JSONL audit log',
    decision: [
      'Enforce database privileges as the real security boundary: at startup the server runs ',
      { code: 'SHOW GRANTS FOR CURRENT_USER()' },
      ' and refuses to boot unless every grant is strictly ',
      { code: 'SELECT' },
      ', ',
      { code: 'SHOW VIEW' },
      ', or ',
      { code: 'USAGE' },
      '. Three helper layers add statement allow-listing (',
      { code: 'multiStatements' },
      ' off), ',
      { code: 'MCP_MAX_ROWS=200' },
      ' + ',
      { code: '5000 ms' },
      ' query caps, and a JSONL audit log of every call (including refused writes). ',
      { code: 'DECIMAL' },
      ' values return as strings to avoid float rounding.',
    ],
    tradeoff: [
      'Fail-closed grant parsing intentionally rejects role grants, column-level grants, and partial revokes — operators must provision a dedicated single-schema read-only user (never ',
      { code: '*.*' },
      ', which can still read ',
      { code: 'mysql.user' },
      ').',
    ],
    note: [
      'The harbor’s cargo ledger demo runs locally in your browser with sample records (',
      { code: 'C-07' },
      ', ',
      { code: 'C-12' },
      ').',
    ],
    links: [
      { label: 'View source ↗', href: 'https://github.com/andresudi/mysql-mcp-go', primary: true },
    ],
  },
  'palembang-3d': {
    id: 'palembang-3d',
    project: 'Palembang 3D',
    title: 'Behind the Build',
    problem: [
      'Interactive 3D city maps usually rely on paid tile API keys or stop working offline, while standalone miniature dioramas lose real-world GPS geography along the Musi River corridor.',
    ],
    diagramLabel: 'Ink diagram showing Palembang 3D switching between Real Satellite 3D using MapLibre GL plus Three.js GPS overlays and an offline procedural Three.js PBR diorama',
    decision: [
      'Ship a dual-mode Vite + Three.js app with zero paid API keys. Real Satellite 3D pairs ',
      { code: 'MapLibre GL JS' },
      ' with Esri World Imagery, OpenFreeMap/OSM 3D buildings, AWS Terrarium terrain, and custom true-scale Three.js hero overlays (Ampera Bridge, Masjid Agung, Kemaro Pagoda, LRT viaduct). One click switches to a 100% offline procedural PBR diorama with ',
      { code: 'PMREMGenerator' },
      ' reflections.',
    ],
    tradeoff: [
      'Satellite mode depends on free public tile endpoints and network/CORS availability, and maintaining two rendering modes means keeping landmark animations synced across both GPS scale and miniature diorama coordinates.',
    ],
    note: [
      'The harbor’s Ampera pier shows a compact vertical-lift bridge miniature; open the live app for the full city.',
    ],
    links: [
      { label: 'View source ↗', href: 'https://github.com/andresudi/palembang-3d', primary: true },
      { label: 'Live demo ↗', href: 'https://andresudi.github.io/palembang-3d/', primary: false },
    ],
  },
  harbor: {
    id: 'harbor',
    project: 'Harbor (This Site)',
    title: 'Behind the Build',
    problem: [
      '3D web portfolios often ship multi-megabyte GLTF/texture bundles, stall the main thread on startup, drop frames on Retina displays, and lock out keyboard, no-JS, or hurried recruiter visitors.',
    ],
    diagramLabel: 'Ink diagram showing Harbor layered into pure rules in src/game, procedural Three.js in src/world with lazy exhibits, plain HTML HUD in src/ui, and a zero-3D static resume path',
    decision: [
      'Build every mesh procedurally from Three.js primitives with zero external model, texture, font, or audio files, isolating pure physics and journey rules in ',
      { code: 'src/game/' },
      ' (unit-tested without WebGL). Exhibits code-split dynamically after the harbor loads. A measured 3-pass optimization (',
      { code: 'd08ce83..18b7e85' },
      ') capped DPR at ',
      { code: '1.5' },
      ', dropped dual TiltShift blur passes, cut the sea grid ',
      { code: '200×200 → 128×128' },
      ', and replaced per-pixel polygon scans with scanline/AABB grids — cutting scene triangles ',
      { code: '193k → 146k' },
      ', frame p95 ',
      { code: '8.9 → 5.3 ms' },
      ', and startup ',
      { code: 'buildMs 489 → 141–217 ms' },
      ' (measured on desktop Chromium high-tier sailing, DPR 2).',
    ],
    tradeoff: [
      'Procedural geometry stays stylized low-poly rather than photorealistic, and changing any landmark silhouette means adjusting code and re-running Playwright visual checks instead of dropping in a ',
      { code: '.glb' },
      ' export.',
    ],
    note: [
      'Startup JavaScript stays strictly enforced at ',
      { code: '<= 250 kB' },
      ' gzipped by an automated Playwright budget test (',
      { code: 'tests/e2e/budget.spec.js' },
      ').',
    ],
    links: [
      { label: 'View source ↗', href: 'https://github.com/andresudi/harbor', primary: true },
    ],
  },
};

export function hasSketchbook(id) {
  return typeof id === 'string' && Object.hasOwn(SKETCHBOOKS, id);
}

export function getSketchbook(id) {
  return hasSketchbook(id) ? SKETCHBOOKS[id] : SKETCHBOOKS[SKETCHBOOK_ORDER[0]];
}

export function stepSketchbookId(currentId, delta) {
  const index = Math.max(0, SKETCHBOOK_ORDER.indexOf(currentId));
  const total = SKETCHBOOK_ORDER.length;
  return SKETCHBOOK_ORDER[((index + delta) % total + total) % total];
}
