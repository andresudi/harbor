import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, ConeGeometry, CylinderGeometry,
  DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PointLight, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry,
  TubeGeometry, Vector3,
} from 'three';
import {
  CARGO_RECORDS, formatWaitingSummary, queryWaitingCargo,
} from '../../game/exhibits/mysqlYoga.js';
import { Builder, noise } from '../island/primitives.js';
import { buildCapeWater } from './capeWater.js';

const SOURCE_URL = 'https://github.com/andresudi/mysql-mcp-go';

const STYLE_CSS = `
.cl-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: max(12px, env(safe-area-inset-top)) clamp(12px, 3vw, 28px) max(74px, calc(66px + env(safe-area-inset-bottom)));
}
.cl-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.cl-badge {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #faf5e6f0;
  border: 1px solid #1c302a38;
  color: #1c302a;
  font: 600 11px/1.3 var(--mono, monospace);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  box-shadow: 0 3px 12px #1c302a24;
}
.cl-badge::before {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #2f7d5b;
}
.cl-dock {
  position: relative;
  display: grid;
  width: fit-content;
  max-width: 100%;
  gap: 6px;
}
.cl-card {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 1;
  pointer-events: auto;
  box-sizing: border-box;
  width: min(368px, calc(100vw - 2 * clamp(12px, 3vw, 28px)));
  max-height: min(340px, 48dvh);
  overflow-y: auto;
  padding: 14px 16px;
  border-radius: 12px;
  background: #faf5e8f2;
  border: 1px solid #1c302a36;
  color: #1c302a;
  box-shadow: 0 10px 28px #1c302a30;
  display: grid;
  gap: 10px;
}
.cl-title {
  margin: 0;
  font: 700 17px/1.2 var(--serif, Georgia, serif);
  letter-spacing: -0.02em;
}
.cl-sub {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: #48534a;
}
.cl-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}
.cl-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f1e9d5;
  border: 1px solid #c9be9e;
  font: 500 13px/1.35 var(--mono, monospace);
  transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.cl-row[data-highlighted="true"] {
  background: #fff3c7;
  border-color: #c98614;
  box-shadow: 0 0 0 2px #f5b93a88;
  font-weight: 700;
}
.cl-row-tag {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #1c302a14;
  color: #1c302a;
}
.cl-row[data-highlighted="true"] .cl-row-tag {
  background: #c98614;
  color: #fff;
}
.cl-status {
  justify-self: start;
  box-sizing: border-box;
  max-width: 100%;
  margin: 0;
  padding: 5px 10px;
  border: 1px solid #c49b53;
  border-radius: 12px;
  background: #fff3d3;
  color: #342719;
  font-size: 12px;
  line-height: 1.4;
  font-weight: 600;
}
.cl-status:empty {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  background: transparent;
  overflow: hidden;
}
.cl-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.cl-btn {
  pointer-events: auto;
  min-height: 40px;
  padding: 8px 14px;
  border-radius: 20px;
  border: 0;
  background: #1c302a;
  color: #fff;
  font: 600 13px/1.2 "Helvetica Neue", Arial, sans-serif;
  cursor: pointer;
}
.cl-btn:hover { background: #315044; }
.cl-btn.quiet {
  background: #f5eedb;
  color: #1c302a;
  border: 1px solid #1c302a66;
}
.cl-btn.quiet:hover { background: #e8dec4; }
.cl-details > summary {
  display: inline-flex;
  box-sizing: border-box;
  align-items: center;
  gap: 8px;
  list-style: none;
}
.cl-details > summary::-webkit-details-marker {
  display: none;
}
.cl-details > summary::after {
  content: "";
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(2px) rotate(225deg);
}
.cl-details[open] > summary::after {
  transform: translateY(-2px) rotate(45deg);
}
.cl-link {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 4px 6px;
  font: 600 13px/1.2 "Helvetica Neue", Arial, sans-serif;
  color: #1c302a;
  text-decoration: underline;
  text-underline-offset: 4px;
}
@media (max-width: 640px) {
  .cl-overlay {
    padding: max(10px, env(safe-area-inset-top)) 12px max(68px, calc(60px + env(safe-area-inset-bottom)));
  }
  .cl-card {
    padding: 11px 12px;
    gap: 8px;
  }
  .cl-row {
    padding: 6px 8px;
    font-size: 12px;
  }
  .cl-btn {
    min-height: 38px;
    padding: 7px 12px;
    font-size: 12px;
  }
}
`;

function createSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#4a98dc');
  grad.addColorStop(0.45, '#7cc0ee');
  grad.addColorStop(0.75, '#b9dff5');
  grad.addColorStop(1, '#dcebf2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createCrateLabelTexture(code) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Warm cedar plank backdrop
  ctx.fillStyle = '#c58a4b';
  ctx.fillRect(0, 0, 256, 192);

  // Subtle plank seams
  ctx.fillStyle = '#8b5727';
  ctx.fillRect(0, 44, 256, 4);
  ctx.fillRect(0, 144, 256, 4);

  // Stencil placard band
  ctx.fillStyle = '#dfba82';
  ctx.fillRect(18, 52, 220, 88);
  ctx.strokeStyle = '#73441b';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 52, 220, 88);

  // Crisp stencil code
  ctx.fillStyle = '#2e1d10';
  ctx.font = 'bold 64px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 128, 99);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function flatMat(color, extra = {}) {
  return new MeshLambertMaterial({ color, flatShading: true, ...extra });
}

function buildCrate(code, size, textures) {
  const group = new Group();
  const [w, h, d] = size;
  const bodyMat = flatMat('#b97d42');
  const trimMat = flatMat('#975e2b');
  const labelTex = createCrateLabelTexture(code);
  textures.push(labelTex);
  const labelMat = new MeshLambertMaterial({ map: labelTex, flatShading: true });

  // Core crate box with label on +Z (front) and +X/-X (sides)
  const core = new Mesh(new BoxGeometry(w, h, d), [
    labelMat, labelMat, bodyMat, bodyMat, labelMat, bodyMat,
  ]);
  group.add(core);

  // Raised wooden frame rails around edges for chunky low-poly silhouette
  const rail = 0.08;
  const pad = 0.03;
  const edgeSpecs = [
    // Vertical corners
    [-w / 2, 0, d / 2, rail, h + pad, rail],
    [w / 2, 0, d / 2, rail, h + pad, rail],
    [-w / 2, 0, -d / 2, rail, h + pad, rail],
    [w / 2, 0, -d / 2, rail, h + pad, rail],
    // Top & bottom front/back rails
    [0, h / 2, d / 2, w + pad, rail, rail],
    [0, -h / 2, d / 2, w + pad, rail, rail],
    [0, h / 2, -d / 2, w + pad, rail, rail],
    [0, -h / 2, -d / 2, w + pad, rail, rail],
    // Top & bottom side rails
    [-w / 2, h / 2, 0, rail, rail, d + pad],
    [-w / 2, -h / 2, 0, rail, rail, d + pad],
    [w / 2, h / 2, 0, rail, rail, d + pad],
    [w / 2, -h / 2, 0, rail, rail, d + pad],
  ];
  for (const [x, y, z, rw, rh, rd] of edgeSpecs) {
    const m = new Mesh(new BoxGeometry(rw, rh, rd), trimMat);
    m.position.set(x, y, z);
    group.add(m);
  }

  return group;
}

function buildCrateHighlight(size) {
  const [w, h, d] = size;
  const group = new Group();
  const glowMat = new MeshBasicMaterial({ color: '#ffd557' });
  const bar = 0.055;
  const ox = w / 2 + 0.06;
  const oy = h / 2 + 0.06;
  const oz = d / 2 + 0.06;

  const bars = [
    [-ox, 0, oz, bar, h + 0.14, bar],
    [ox, 0, oz, bar, h + 0.14, bar],
    [-ox, 0, -oz, bar, h + 0.14, bar],
    [ox, 0, -oz, bar, h + 0.14, bar],
    [0, oy, oz, w + 0.16, bar, bar],
    [0, -oy, oz, w + 0.16, bar, bar],
    [0, oy, -oz, w + 0.16, bar, bar],
    [0, -oy, -oz, w + 0.16, bar, bar],
    [-ox, oy, 0, bar, bar, d + 0.16],
    [-ox, -oy, 0, bar, bar, d + 0.16],
    [ox, oy, 0, bar, bar, d + 0.16],
    [ox, -oy, 0, bar, bar, d + 0.16],
  ];
  for (const [x, y, z, bw, bh, bd] of bars) {
    const mesh = new Mesh(new BoxGeometry(bw, bh, bd), glowMat);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }

  // Three golden starburst rays above C-07 (echoing concept art)
  const rays = new Group();
  const raySpecs = [
    [-0.28, oy + 0.28, 0, 0.35],
    [0, oy + 0.36, 0, 0],
    [0.28, oy + 0.28, 0, -0.35],
  ];
  for (const [x, y, z, rotZ] of raySpecs) {
    const ray = new Mesh(new BoxGeometry(0.08, 0.24, 0.06), glowMat);
    ray.position.set(x, y, z);
    ray.rotation.z = rotZ;
    rays.add(ray);
  }
  group.add(rays);
  group.visible = false;

  return { group, rays, glowMat };
}

function buildMooredBoat(textures) {
  const boat = new Group();

  // Hull (teal lower + cream gunwale trim + warm wood deck)
  const hull = new Mesh(new CylinderGeometry(1.15, 0.78, 0.72, 8), flatMat('#2e6f68'));
  hull.scale.set(1.22, 1, 0.78);
  hull.position.y = 0.22;
  boat.add(hull);

  const rim = new Mesh(new CylinderGeometry(1.2, 1.14, 0.14, 8), flatMat('#ede2c7'));
  rim.scale.set(1.23, 1, 0.79);
  rim.position.y = 0.56;
  boat.add(rim);

  const deck = new Mesh(new CylinderGeometry(1.06, 1.06, 0.08, 8), flatMat('#9b6c3e'));
  deck.scale.set(1.15, 1, 0.72);
  deck.position.y = 0.46;
  boat.add(deck);

  // Mast + boom + cream triangular sail
  const mast = new Mesh(new CylinderGeometry(0.045, 0.055, 2.5, 7), flatMat('#7c4c28'));
  mast.position.set(0.45, 1.55, -0.05);
  boat.add(mast);

  const boom = new Mesh(new CylinderGeometry(0.032, 0.032, 1.45, 6), flatMat('#7c4c28'));
  boom.rotation.z = Math.PI / 2 - 0.12;
  boom.position.set(1.05, 1.05, -0.05);
  boat.add(boom);

  const sail = new Mesh(new ConeGeometry(0.75, 1.75, 3), flatMat('#efe3c8'));
  sail.position.set(0.85, 1.65, -0.06);
  sail.rotation.set(0, Math.PI / 5, -0.25);
  sail.scale.set(1.05, 1, 0.14);
  boat.add(sail);

  // Crate C-12 loaded cleanly inside the moored boat
  const crateC12 = buildCrate('C-12', [0.95, 0.74, 0.82], textures);
  crateC12.position.set(-0.22, 0.86, 0.04);
  crateC12.rotation.y = -0.14;
  boat.add(crateC12);

  return boat;
}

function buildIslandShore() {
  const art = new Builder();
  const outline = [
    [-8.3, -0.2], [-7.4, 1.75], [-5.7, 2.45], [-4.1, 2.75], [-2.2, 2.25],
    [-0.4, 1.9], [1.3, 2.1], [3.15, 2.65], [4.6, 2.35], [6.1, 1.75],
    [7.9, 0.55], [7, -1.15], [5.2, -2.35], [1.9, -2.85], [-2.8, -2.7], [-6.5, -1.8],
  ];
  const top = outline.map(([x, z], i) => [x, 0.56 + noise(i, 3) * 0.08, z]);
  const bottom = outline.map(([x, z], i) => {
    const spread = 1.05 + noise(i, 5) * 0.09;
    return [x * spread, -0.72, z * spread];
  });
  for (let i = 0; i < top.length; i++) {
    const next = (i + 1) % top.length;
    art.tri([0, 0.61, 0], top[i], top[next], '#daba88', 0.90 + noise(i, 8) * 0.11);
    art.tri(bottom[i], bottom[next], top[i], '#a98a68', 0.85 + noise(i, 2) * 0.16);
    art.tri(bottom[next], top[next], top[i], '#be9e75', 0.89 + noise(i, 6) * 0.14);
  }
  for (const [x, z, scale] of [[-6.45, 2.0, 1.05], [-4.8, 2.6, 0.68], [-2.6, 2.35, 0.52], [2.6, 2.42, 0.67], [5.95, 1.8, 0.98]]) {
    art.rock(x, -0.09, z, scale * 1.12, scale * 0.65, scale * 0.86, '#9a8976', x * 0.75);
  }

  // A short timber landing on the village side, with posts reaching below the waterline.
  const landingX = -0.52;
  for (const x of [landingX - 0.46, landingX + 0.46]) {
    for (const z of [2.1, 3.3]) {
      art.beam([x, -0.58, z], [x, 0.55, z], 0.07, 0.07, '#805333', 6);
    }
  }
  for (let i = 0; i < 6; i++) {
    art.box(landingX, 0.38, 1.95 + i * 0.27, 1.16, 0.09, 0.222, i % 2 ? '#b7844e' : '#a97747');
  }

  return new Mesh(art.finish(), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

function buildDistantIsland(scene) {
  const island = new Group();
  island.position.set(0.2, 0.15, -13.5);

  // Sandy headland & rocky hill
  const shore = buildIslandShore();
  island.add(shore);

  const hill = new Mesh(new CylinderGeometry(2.55, 3.75, 0.95, 9), flatMat('#76975c'));
  hill.scale.set(1.5, 1, 0.62);
  hill.position.set(1.2, 0.73, -0.85);
  island.add(hill);

  // Red-and-white striped lighthouse on the left headland
  const lh = new Group();
  lh.position.set(-3.1, 0.6, 0.2);
  const bands = [
    [0.42, 0.48, 0.65, '#ede4cf', 0.32],
    [0.37, 0.42, 0.55, '#c94c38', 0.92],
    [0.32, 0.37, 0.55, '#ede4cf', 1.47],
    [0.27, 0.32, 0.55, '#c94c38', 2.02],
  ];
  for (const [rt, rb, h, color, y] of bands) {
    const seg = new Mesh(new CylinderGeometry(rt, rb, h, 8), flatMat(color));
    seg.position.y = y;
    lh.add(seg);
  }
  const lantern = new Mesh(new CylinderGeometry(0.24, 0.26, 0.36, 8), new MeshBasicMaterial({ color: '#ffe599' }));
  lantern.position.y = 2.48;
  lh.add(lantern);
  const cap = new Mesh(new ConeGeometry(0.32, 0.42, 8), flatMat('#c94c38'));
  cap.position.y = 2.86;
  lh.add(cap);
  island.add(lh);

  // Colorful cottages staggered along the front of the grassy terrace
  const cottages = [
    [-1.38, 1.03, 1.17, 0.95, 0.72, '#3c9a92', '#c85838'],
    [-0.22, 1.39, 0.19, 0.85, 0.68, '#d49a3a', '#4a558c'],
    [0.93, 1.49, -0.13, 1.05, 0.8, '#c75a42', '#396b67'],
    [2.18, 1.34, 0.17, 0.9, 0.7, '#7568a6', '#c85838'],
    [3.49, 0.97, 1.35, 0.8, 0.62, '#4ea07c', '#b95538'],
  ];
  const windowGeometry = new BoxGeometry(0.13, 0.16, 0.025);
  const windowMaterial = flatMat('#38524c');
  for (const [x, y, z, w, h, wall, roof] of cottages) {
    const house = new Mesh(new BoxGeometry(w, h, 0.75), flatMat(wall));
    house.position.set(x, y, z);
    island.add(house);
    for (const side of [-1, 1]) {
      const window = new Mesh(windowGeometry, windowMaterial);
      window.position.set(x + side * w * 0.23, y + 0.02, z + 0.382);
      island.add(window);
    }
    const top = new Mesh(new ConeGeometry(w * 0.76, 0.52, 4), flatMat(roof));
    top.rotation.y = Math.PI / 4;
    top.position.set(x, y + h / 2 + 0.26, z);
    island.add(top);
  }

  // Stylized coastal palm trees
  for (const [px, py, pz] of [[-1.5, 1.05, 0.5], [1.2, 1.85, -0.4], [4.3, 1.0, 0.2]]) {
    const trunk = new Mesh(new CylinderGeometry(0.06, 0.1, 1.1, 5), flatMat('#875d39'));
    trunk.position.set(px, py + 0.5, pz);
    trunk.rotation.z = 0.15;
    island.add(trunk);
    const crown = new Mesh(new SphereGeometry(0.42, 6, 5), flatMat('#4b8550'));
    crown.scale.set(1.3, 0.6, 1.1);
    crown.position.set(px - 0.08, py + 1.08, pz);
    island.add(crown);
  }

  scene.add(island);
  return shore;
}

function buildWorkshopAwning(scene) {
  const awning = new Group();
  const darkWood = flatMat('#684126');
  const midWood = flatMat('#875632');
  const tealMetal = flatMat('#2e675d');

  // Left timber wall & framing post
  const leftWall = new Mesh(new BoxGeometry(0.35, 5.2, 5.5), darkWood);
  leftWall.position.set(-3.35, 2.3, 0.9);
  awning.add(leftWall);

  const frontPost = new Mesh(new BoxGeometry(0.28, 4.8, 0.28), midWood);
  frontPost.position.set(-2.95, 2.2, -1.4);
  awning.add(frontPost);

  // Overhead awning header beam & angled timber rafters
  const header = new Mesh(new BoxGeometry(9.6, 0.34, 0.4), darkWood);
  header.position.set(0.8, 4.15, -1.4);
  awning.add(header);

  const roof = new Mesh(new BoxGeometry(9.8, 0.18, 4.2), flatMat('#55341f'));
  roof.position.set(0.8, 4.55, 0.5);
  roof.rotation.x = 0.12;
  awning.add(roof);

  for (const x of [-2.4, -0.6, 1.2, 3.0]) {
    const rafter = new Mesh(new BoxGeometry(0.18, 0.22, 3.8), midWood);
    rafter.position.set(x, 4.3, 0.3);
    rafter.rotation.x = 0.12;
    awning.add(rafter);
  }

  // Left workshop shelves + books + teal toolboxes (echoing left side of concept art)
  for (const sy of [1.55, 2.55]) {
    const shelf = new Mesh(new BoxGeometry(0.85, 0.12, 2.2), midWood);
    shelf.position.set(-2.82, sy, 0.55);
    awning.add(shelf);
  }
  const books = [
    ['#a93d28', 0.18, 0.58, 0.1],
    ['#d7c59e', 0.16, 0.5, 0.34],
    ['#5d7d57', 0.2, 0.54, 0.58],
  ];
  for (const [color, d, h, z] of books) {
    const book = new Mesh(new BoxGeometry(0.42, h, d), flatMat(color));
    book.position.set(-2.85, 2.61 + h / 2, z);
    awning.add(book);
  }
  const toolboxTop = new Mesh(new BoxGeometry(0.62, 0.55, 0.85), tealMetal);
  toolboxTop.position.set(-2.84, 1.9, 0.42);
  awning.add(toolboxTop);
  const toolboxBot = new Mesh(new BoxGeometry(0.68, 0.48, 0.95), tealMetal);
  toolboxBot.position.set(-2.82, 1.1, 0.45);
  awning.add(toolboxBot);

  // Hanging green enamel workshop pendant lamp
  const cord = new Mesh(new CylinderGeometry(0.02, 0.02, 0.9, 6), darkWood);
  cord.position.set(-1.95, 3.9, 0.15);
  awning.add(cord);
  const shade = new Mesh(new ConeGeometry(0.46, 0.34, 8), flatMat('#2b5d54'));
  shade.position.set(-1.95, 3.38, 0.15);
  awning.add(shade);
  const bulb = new Mesh(new SphereGeometry(0.14, 8, 6), new MeshBasicMaterial({ color: '#ffe091' }));
  bulb.position.set(-1.95, 3.22, 0.15);
  awning.add(bulb);

  // Foreground counter ledge + small open cream ledger book prop
  const counter = new Mesh(new BoxGeometry(7.2, 0.26, 1.4), flatMat('#9d683b'));
  counter.position.set(-0.3, 0.35, 3.15);
  awning.add(counter);

  const bookCover = new Mesh(new BoxGeometry(1.38, 0.06, 0.88), flatMat('#7c2c22'));
  bookCover.position.set(-0.95, 0.51, 3.05);
  bookCover.rotation.y = 0.08;
  awning.add(bookCover);
  const pages = new Mesh(new BoxGeometry(1.26, 0.07, 0.78), flatMat('#efe4c9'));
  pages.position.set(-0.95, 0.55, 3.05);
  pages.rotation.y = 0.08;
  awning.add(pages);

  scene.add(awning);
}

function buildDock(scene) {
  // Wooden dock deck planks
  const dock = new Group();
  const plankColors = ['#b47a45', '#a66d3b', '#bc834d'];
  for (let i = 0; i < 11; i++) {
    const plank = new Mesh(new BoxGeometry(6.6, 0.18, 0.44), flatMat(plankColors[i % plankColors.length]));
    plank.position.set(-0.7, 0.42, -1.6 + i * 0.48);
    dock.add(plank);
  }
  // Dock pilings underneath
  for (const px of [-2.4, -0.5, 1.4, 2.2]) {
    const piling = new Mesh(new CylinderGeometry(0.16, 0.18, 1.4, 7), flatMat('#684226'));
    piling.position.set(px, -0.1, -1.55);
    dock.add(piling);
  }

  // Mooring bollards with coiled hemp rope
  const bollardMat = flatMat('#794c2c');
  const ropeMat = flatMat('#d2b076');
  for (const [bx, bz] of [[-0.05, -0.65], [1.95, 0.55]]) {
    const post = new Mesh(new CylinderGeometry(0.17, 0.19, 0.72, 8), bollardMat);
    post.position.set(bx, 0.84, bz);
    dock.add(post);
    for (const ry of [0.68, 0.8, 0.92]) {
      const coil = new Mesh(new TorusGeometry(0.19, 0.045, 6, 12), ropeMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(bx, ry, bz);
      dock.add(coil);
    }
  }

  // Mooring rope connecting dock bollard to the moored boat
  const ropeCurve = new CatmullRomCurve3([
    new Vector3(1.95, 0.82, 0.55),
    new Vector3(1.75, 0.52, -0.45),
    new Vector3(1.38, 0.74, -1.45),
  ]);
  dock.add(new Mesh(new TubeGeometry(ropeCurve, 16, 0.04, 6, false), ropeMat));

  scene.add(dock);
}

export function createCargoLedgerExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const scene = new Scene();
  const textures = [];

  const skyTex = createSkyTexture();
  textures.push(skyTex);
  scene.background = skyTex;

  // Warm coastal lighting tuned for ACESFilmicToneMapping (no blown whites)
  scene.add(new HemisphereLight('#bfe4ff', '#8f6343', 0.95));
  const sun = new DirectionalLight('#ffebc6', 1.75);
  sun.position.set(-5, 9, 6);
  scene.add(sun);

  const workshopLamp = new PointLight('#ffb762', 3.4, 8.5);
  workshopLamp.position.set(-1.95, 3.05, 0.25);
  scene.add(workshopLamp);

  const crateLight = new PointLight('#ffd359', 0, 5.2);
  crateLight.position.set(-1.12, 1.55, -0.45);
  scene.add(crateLight);

  buildWorkshopAwning(scene);
  buildDock(scene);
  const shore = buildDistantIsland(scene);
  const water = buildCapeWater(shore, {
    level: -0.05,
    extent: { width: 116, depth: 88, centerZ: -28 },
    field: { minX: -17, minZ: -28, size: 34, cells: 256, maxDistance: 3 },
    shallow: '#67c9c8', deep: '#2186a8', haze: '#7fc3e9', crestStrength: 0.19,
  });
  scene.add(water.mesh);
  textures.push(water.shore);

  // Crate C-07 waiting on the workshop dock
  const crateC07Size = [1.22, 0.96, 1.05];
  const crateC07 = buildCrate('C-07', crateC07Size, textures);
  crateC07.position.set(-1.12, 0.99, -0.82);
  crateC07.rotation.y = 0.22;
  scene.add(crateC07);

  const highlight = buildCrateHighlight(crateC07Size);
  crateC07.add(highlight.group);

  // Moored boat holding Crate C-12 right beside the dock
  const boat = buildMooredBoat(textures);
  boat.position.set(1.42, 0.08, -2.35);
  boat.rotation.y = -0.18;
  scene.add(boat);

  let queried = false;
  let waitingIds = [];
  let mountedContainer = null;
  let statusNode = null;
  let queryBtn = null;
  let rowNodes = new Map();
  let cleanupListeners = [];

  function syncVisuals() {
    const active = queried && waitingIds.includes('C-07');
    highlight.group.visible = active;
    crateLight.intensity = active ? 3.2 : 0;

    if (statusNode) {
      statusNode.textContent = queried
        ? formatWaitingSummary(queryWaitingCargo(CARGO_RECORDS))
        : '';
    }
    for (const [id, node] of rowNodes) {
      node.dataset.highlighted = String(queried && waitingIds.includes(id));
    }
    if (queryBtn) {
      queryBtn.setAttribute('aria-pressed', String(queried));
    }
  }

  function runQuery() {
    const waiting = queryWaitingCargo(CARGO_RECORDS);
    queried = true;
    waitingIds = waiting.map((item) => item.id);
    syncVisuals();
  }

  function mount(container) {
    unmount();
    mountedContainer = container;

    const style = document.createElement('style');
    style.textContent = STYLE_CSS;

    const overlay = document.createElement('div');
    overlay.className = 'cl-overlay';

    const top = document.createElement('div');
    top.className = 'cl-top';
    const badge = document.createElement('span');
    badge.className = 'cl-badge';
    badge.textContent = 'Read-only demo';
    top.append(badge);

    const dock = document.createElement('section');
    dock.className = 'cl-dock';
    dock.setAttribute('aria-label', 'Cargo Ledger');

    const details = document.createElement('details');
    details.className = 'cl-details';
    const disclosure = document.createElement('summary');
    disclosure.className = 'cl-btn quiet';
    disclosure.textContent = 'Ledger details';

    const card = document.createElement('div');
    card.className = 'cl-card';
    const title = document.createElement('h2');
    title.className = 'cl-title';
    title.textContent = 'Cargo Ledger';

    const subtitle = document.createElement('p');
    subtitle.className = 'cl-sub';
    subtitle.textContent = 'Local browser demo — MySQL MCP Go is a read-only MCP server in Go for querying MySQL.';

    const list = document.createElement('ul');
    list.className = 'cl-rows';
    rowNodes = new Map();
    for (const record of CARGO_RECORDS) {
      const li = document.createElement('li');
      li.className = 'cl-row';
      li.dataset.cargoId = record.id;
      li.dataset.highlighted = 'false';

      const text = document.createElement('span');
      text.textContent = `${record.id} · ${record.location}`;
      const tag = document.createElement('span');
      tag.className = 'cl-row-tag';
      tag.textContent = record.status;

      li.append(text, tag);
      list.append(li);
      rowNodes.set(record.id, li);
    }

    statusNode = document.createElement('p');
    statusNode.className = 'cl-status';
    statusNode.setAttribute('role', 'status');

    const actions = document.createElement('div');
    actions.className = 'cl-actions';

    queryBtn = document.createElement('button');
    queryBtn.type = 'button';
    queryBtn.className = 'cl-btn';
    queryBtn.textContent = 'Which cargo is still waiting?';
    const onQueryClick = () => runQuery();
    queryBtn.addEventListener('click', onQueryClick);
    cleanupListeners.push(() => queryBtn.removeEventListener('click', onQueryClick));

    const exploreBtn = document.createElement('button');
    exploreBtn.type = 'button';
    exploreBtn.className = 'cl-btn quiet';
    exploreBtn.textContent = 'Explore the project';
    const onExploreClick = () => onOpenProject?.('mysql-mcp-go');
    exploreBtn.addEventListener('click', onExploreClick);
    cleanupListeners.push(() => exploreBtn.removeEventListener('click', onExploreClick));

    const sourceLink = document.createElement('a');
    sourceLink.className = 'cl-link';
    sourceLink.href = SOURCE_URL;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View source ↗';

    actions.append(exploreBtn, sourceLink);
    card.append(title, subtitle, list, actions);
    details.append(disclosure, card);

    const toolbar = document.createElement('div');
    toolbar.className = 'cl-actions';
    toolbar.append(queryBtn, details);
    dock.append(statusNode, toolbar);
    overlay.append(top, dock);
    container.replaceChildren(style, overlay);

    syncVisuals();
  }

  function unmount() {
    for (const off of cleanupListeners) off();
    cleanupListeners = [];
    rowNodes = new Map();
    statusNode = null;
    queryBtn = null;
    if (mountedContainer) {
      mountedContainer.replaceChildren();
      mountedContainer = null;
    }
  }

  function enter() {
    queried = false;
    waitingIds = [];
    syncVisuals();
  }

  function exit() {
    // Nothing held open outside container; visuals stay tidy on exit.
  }

  function update(_dt, clock) {
    if (reducedMotion) return;
    boat.position.y = 0.08 + Math.sin(clock * 1.8) * 0.05;
    boat.rotation.z = Math.sin(clock * 1.4 + 0.6) * 0.025;
    water.update(clock);
    if (highlight.group.visible) {
      const pulse = 0.85 + Math.sin(clock * 5.0) * 0.15;
      highlight.rays.position.y = Math.sin(clock * 5.0) * 0.04;
      crateLight.intensity = 2.6 + pulse * 1.2;
      highlight.glowMat.color.setHex(pulse > 0.92 ? 0xffe685 : 0xffd147);
    }
  }

  function render(renderer, camera) {
    const portrait = camera.aspect < 1;
    if (portrait) {
      camera.position.set(-0.08, 2.35, 6.05);
      camera.lookAt(-0.15, 0.72, -1.6);
    } else {
      camera.position.set(0.05, 2.1, 4.1);
      camera.lookAt(0.08, 1.05, -1.7);
    }
    renderer.render(scene, camera);
  }

  function snapshot() {
    return {
      queried,
      waitingIds: [...waitingIds],
    };
  }

  function dispose() {
    unmount();
    const geometries = new Set();
    const materials = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      for (const mat of [obj.material].flat()) {
        if (mat) materials.add(mat);
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    textures.length = 0;
  }

  return {
    id: 'cargo-ledger',
    projectId: 'mysql-mcp-go',
    scene,
    mount,
    unmount,
    enter,
    exit,
    update,
    render,
    snapshot,
    dispose,
  };
}
