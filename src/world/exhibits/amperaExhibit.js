import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
} from 'three';
import { Builder, noise } from '../island/primitives.js';
import { buildMusiRiver, buildPinisiWake } from './amperaWater.js';
import { buildCapeWater } from './capeWater.js';
import {
  createLiftState,
  isLiftRunning,
  stepLift,
  triggerLift,
} from '../../game/exhibits/amperaLift.js';

const DEMO_URL = 'https://andresudi.github.io/palembang-3d/';
const SOURCE_URL = 'https://github.com/andresudi/palembang-3d';

const INTRO_COPY = 'Raise the Ampera Bridge’s central span to let a pinisi sail through. Then explore the city in Palembang 3D.';

const STATUS_COPY = {
  idle: '',
  raising: 'Raising the central span of Ampera Bridge.',
  passing: 'The central span is raised. The pinisi is sailing underneath.',
  lowering: 'The pinisi has cleared the bridge. Lowering the central span.',
  done: 'The central span is lowered again. Ready to raise again.',
  'reduced-open': 'The central span is raised and the pinisi has passed underneath.',
};

// Bridge and channel dimensions (world origin is the center of the Musi river surface).
const BRIDGE_Z = -0.35;
const TOWER_X = 1.35;
const SPAN_REST_Y = 0.72;
const SPAN_TRAVEL = 1.32;
const CABLE_TOP_Y = 2.94;
const PINISI_START_Z = 1.32;
const PINISI_END_Z = -1.42;
const PINISI_X = 0.04;

function createSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext?.('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#2e8be2');
    gradient.addColorStop(0.38, '#5eb9f2');
    gradient.addColorStop(0.72, '#a7dff7');
    gradient.addColorStop(1, '#d7eef7');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createPlaqueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext?.('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#e3ba5a');
    grad.addColorStop(0.5, '#d4a13f');
    grad.addColorStop(1, '#bd892c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#8b5e1a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    ctx.fillStyle = '#5f3d10';
    for (const rx of [28, canvas.width - 28]) {
      for (const ry of [28, canvas.height - 28]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#3a2208';
    ctx.font = 'italic 700 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Palembang 3D', canvas.width / 2, canvas.height / 2 + 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function meshFromBuilder(builder, material) {
  const geometry = builder.finish();
  return geometry ? new Mesh(geometry, material) : null;
}

function buildTableAndBanks() {
  const art = new Builder();

  // Wide warm sunlit pier deck planking underneath the diorama table.
  const plankColors = ['#a86231', '#b56c38', '#9c582a', '#b06734'];
  for (let i = -10; i <= 10; i += 1) {
    art.box(i * 1.16, -0.66, 2.2, 1.11, 0.16, 16, plankColors[Math.abs(i) % plankColors.length]);
    art.box(i * 1.16 + 0.58, -0.68, 2.2, 0.05, 0.15, 16, '#5c3114');
  }

  // Beveled wooden diorama tray walls surrounding the Musi river basin.
  art.box(0, -0.34, 0, 7.6, 0.44, 4.7, '#9e582a'); // base body
  art.box(0, -0.06, 2.22, 7.68, 0.62, 0.28, '#b56a36'); // front rim
  art.box(0, -0.06, -2.22, 7.68, 0.62, 0.28, '#a45d2d'); // back rim
  art.box(-3.68, -0.06, 0, 0.30, 0.62, 4.72, '#ad6332'); // left rim
  art.box(3.68, -0.06, 0, 0.30, 0.62, 4.72, '#ad6332'); // right rim
  // Subtle warm top bevel trim along the tray edges.
  art.box(0, 0.26, 2.22, 7.72, 0.06, 0.32, '#cb7e44');
  art.box(0, 0.26, -2.22, 7.72, 0.06, 0.32, '#ba7039');
  art.box(-3.68, 0.26, 0, 0.34, 0.06, 4.74, '#c4773e');
  art.box(3.68, 0.26, 0, 0.34, 0.06, 4.74, '#c4773e');

  // Front-right protruding wooden plinth for the brass lift lever.
  art.box(2.74, -0.04, 1.96, 1.56, 0.64, 0.96, '#ab6131');
  art.box(2.74, 0.29, 1.96, 1.60, 0.06, 1.00, '#c87b42');

  // Recessed river bed beneath the translucent water surface.
  art.box(0, -0.14, 0, 7.1, 0.06, 4.2, '#135f6d');

  // Left and right stone-walled embankments with sandy/grassy terraces.
  for (const side of [-1, 1]) {
    // Upper embankment behind & beside bridge approaches
    art.box(side * 2.74, 0.16, -0.78, 1.58, 0.36, 2.66, '#d9cfb8'); // stone quay wall
    art.box(side * 2.82, 0.36, -0.82, 1.44, 0.08, 2.52, '#d5ba86'); // sandy ground
    art.box(side * 2.86, 0.41, -1.16, 1.32, 0.06, 1.64, '#79a444'); // grassy lawn
    // Front embankment wing curving inward toward the foreground
    art.box(side * 3.16, 0.16, 1.18, 0.74, 0.36, 1.72, '#dfd5bf');
    art.box(side * 3.20, 0.36, 1.18, 0.64, 0.08, 1.60, '#80ab48');
  }

  // Miniature low-poly Palembang riverbank houses on both banks.
  const houses = [
    { x: -2.72, z: -1.36, roof: '#cc4b34', yaw: 0.12 },
    { x: -2.28, z: -1.12, roof: '#d65d3f', yaw: -0.08 },
    { x: 2.38, z: -1.18, roof: '#cc4b34', yaw: 0.06 },
    { x: 2.94, z: -1.22, roof: '#3b7db3', yaw: -0.10 },
  ];
  for (const h of houses) {
    art.box(h.x, 0.58, h.z, 0.44, 0.30, 0.38, '#efe1c4', 1, h.yaw);
    // Pitched roof built as stacked bevels
    art.box(h.x, 0.77, h.z, 0.50, 0.10, 0.44, h.roof, 1, h.yaw);
    art.box(h.x, 0.85, h.z, 0.32, 0.09, 0.32, h.roof, 0.94, h.yaw);
    // Warm tiny door & window accents on front face
    art.box(h.x - 0.08, 0.54, h.z + 0.19, 0.08, 0.14, 0.03, '#57361e', 1, h.yaw);
    art.box(h.x + 0.09, 0.60, h.z + 0.19, 0.08, 0.08, 0.03, '#2d474e', 1, h.yaw);
  }

  // Faceted low-poly trees and bushes clustered on both embankments.
  const foliage = [
    [-3.18, 0.66, -1.62, 0.24, '#6a9836'],
    [-2.82, 0.64, -1.78, 0.22, '#82af42'],
    [-2.20, 0.60, -1.68, 0.20, '#5a882d'],
    [-3.26, 0.56, -0.88, 0.21, '#79a63e'],
    [-3.22, 0.56, 0.86, 0.22, '#78a53d'],
    [-3.14, 0.54, 1.38, 0.20, '#89b449'],
    [-3.28, 0.52, 1.72, 0.18, '#629032'],
    [2.16, 0.60, -1.64, 0.22, '#6d9b37'],
    [2.64, 0.64, -1.72, 0.24, '#83b043'],
    [3.22, 0.62, -1.58, 0.21, '#5d8a2f'],
    [3.24, 0.56, -0.78, 0.20, '#7ca840'],
    [3.20, 0.56, 0.72, 0.22, '#7ba73f'],
    [3.24, 0.54, 1.24, 0.19, '#649233'],
  ];
  for (const [fx, fy, fz, radius, paint] of foliage) {
    art.box(fx, fy - radius * 0.85, fz, 0.06, 0.18, 0.06, '#6d4425');
    art.rock(fx, fy, fz, radius, radius * 0.92, radius, paint, fx * 2.1);
  }

  return art;
}

function buildStaticBridge() {
  const art = new Builder();

  // Concrete piers & iconic red Ampera towers on both sides of the river channel.
  for (const side of [-1, 1]) {
    const tx = side * TOWER_X;

    // Stepped stone pier in the water
    art.box(tx, 0.14, BRIDGE_Z, 0.72, 0.44, 1.14, '#e3d9c5');
    art.box(tx, 0.37, BRIDGE_Z, 0.62, 0.08, 1.02, '#cfc3ab');

    // Twin front & back red tower columns + side infill panels
    for (const dz of [-0.30, 0.30]) {
      art.box(tx, 1.72, BRIDGE_Z + dz, 0.48, 2.66, 0.24, '#b3392b');
    }
    // Outer wall & upper crown infill
    art.box(tx + side * 0.16, 1.72, BRIDGE_Z, 0.16, 2.66, 0.56, '#9c2d21');
    art.box(tx, 2.74, BRIDGE_Z, 0.46, 0.62, 0.68, '#b3392b');
    // Dark recessed vertical guide track facing the center span
    art.box(tx - side * 0.22, 1.62, BRIDGE_Z, 0.06, 2.38, 0.26, '#6f1f17');

    // Cream-white tower capstone
    art.box(tx, 3.12, BRIDGE_Z, 0.58, 0.14, 0.98, '#f3ebda');
    art.box(tx, 3.21, BRIDGE_Z, 0.42, 0.06, 0.76, '#e3d8c2');

    // Upper tower observation windows on the front & back faces
    for (const fz of [0.43, -0.43]) {
      art.box(tx, 2.72, BRIDGE_Z + fz, 0.24, 0.26, 0.03, '#efe6d5');
      art.box(tx, 2.72, BRIDGE_Z + fz + Math.sign(fz) * 0.012, 0.17, 0.19, 0.02, '#8ac6d4');
    }

    // Fixed approach road spans (left: -3.55..-1.60, right: +1.60..+3.55)
    const spanCenter = side * 2.58;
    const spanLen = 1.94;
    // Red lower girders
    art.box(spanCenter, SPAN_REST_Y - 0.10, BRIDGE_Z, spanLen, 0.14, 0.76, '#b3392b');
    // Asphalt roadbed
    art.box(spanCenter, SPAN_REST_Y + 0.01, BRIDGE_Z, spanLen, 0.08, 0.66, '#4b5057');
    // White dashed center lane markings
    for (let i = -2; i <= 2; i += 1) {
      art.box(spanCenter + i * 0.36, SPAN_REST_Y + 0.055, BRIDGE_Z, 0.18, 0.012, 0.05, '#f5f2e6');
    }
    // Red side railings along front and back of approaches
    for (const rz of [-0.34, 0.34]) {
      art.box(spanCenter, SPAN_REST_Y + 0.15, BRIDGE_Z + rz, spanLen, 0.04, 0.04, '#c94332');
      for (let p = -3; p <= 3; p += 1) {
        art.box(spanCenter + p * 0.28, SPAN_REST_Y + 0.08, BRIDGE_Z + rz, 0.035, 0.14, 0.035, '#b3392b');
      }
    }
    // Concrete support columns under approach spans
    for (const cx of [1.96, 2.56, 3.16]) {
      for (const cz of [-0.24, 0.24]) {
        art.box(side * cx, 0.42, BRIDGE_Z + cz, 0.13, 0.50, 0.13, '#ded4be');
      }
    }
  }

  // Iconic top red steel truss joining the two Ampera towers near the crown.
  const trussBottomY = 2.54;
  const trussTopY = 2.86;
  const trussSpan = (TOWER_X - 0.24) * 2;
  for (const tz of [-0.26, 0.26]) {
    art.box(0, trussBottomY, BRIDGE_Z + tz, trussSpan, 0.07, 0.07, '#b3392b');
    art.box(0, trussTopY, BRIDGE_Z + tz, trussSpan, 0.07, 0.07, '#b3392b');
    const bays = 6;
    const xStart = -(TOWER_X - 0.26);
    const step = (trussSpan - 0.04) / bays;
    for (let i = 0; i < bays; i += 1) {
      const x0 = xStart + i * step;
      const x1 = x0 + step;
      const z = BRIDGE_Z + tz;
      art.beam([x0, trussBottomY, z], [x0, trussTopY, z], 0.026, 0.026, '#b3392b', 4);
      if (i % 2 === 0) {
        art.beam([x0, trussBottomY, z], [x1, trussTopY, z], 0.022, 0.022, '#c54334', 4);
      } else {
        art.beam([x0, trussTopY, z], [x1, trussBottomY, z], 0.022, 0.022, '#c54334', 4);
      }
    }
  }
  // Lateral struts connecting front and back top truss frames
  for (const sx of [-0.72, 0, 0.72]) {
    art.box(sx, trussTopY, BRIDGE_Z, 0.06, 0.06, 0.56, '#9c2d21');
    art.box(sx, trussBottomY, BRIDGE_Z, 0.06, 0.06, 0.56, '#9c2d21');
  }

  return art;
}

function buildLiftSpan(material) {
  const group = new Group();
  const art = new Builder();
  const spanLen = (TOWER_X - 0.24) * 2 - 0.04; // fits snugly inside the tower tracks

  // Brighter red-vermilion central lift girders so the moving span reads clearly.
  art.box(0, -0.10, 0, spanLen, 0.15, 0.78, '#d0563f');
  art.box(0, -0.18, 0, spanLen - 0.12, 0.05, 0.64, '#a63426');
  // Asphalt road surface flush with approaches at rest
  art.box(0, 0.01, 0, spanLen, 0.08, 0.66, '#4b5057');
  // White dashed center lane markings
  for (let i = -2; i <= 2; i += 1) {
    art.box(i * 0.40, 0.055, 0, 0.20, 0.012, 0.05, '#f5f2e6');
  }
  // Red guardrails along front and back of lifting span
  for (const rz of [-0.34, 0.34]) {
    art.box(0, 0.15, rz, spanLen, 0.04, 0.04, '#dc6049');
    for (let p = -3; p <= 3; p += 1) {
      art.box(p * 0.31, 0.08, rz, 0.035, 0.14, 0.035, '#c44230');
    }
  }
  // Steel guide shoes engaging the left/right tower tracks
  for (const sx of [-1, 1]) {
    art.box(sx * (spanLen / 2 + 0.02), -0.02, 0, 0.06, 0.28, 0.22, '#626970');
  }

  const mesh = meshFromBuilder(art, material);
  if (mesh) group.add(mesh);
  group.position.set(0, SPAN_REST_Y, BRIDGE_Z);
  return group;
}

function buildPinisi(material) {
  const group = new Group();
  const art = new Builder();

  // Traditional Indonesian two-masted wooden pinisi facing -Z (toward the bridge).
  // Lower dark hull & varnished teak upper strakes
  art.box(0, 0.07, 0.02, 0.34, 0.14, 0.78, '#7a3d1e');
  art.box(0, 0.15, 0.02, 0.38, 0.08, 0.84, '#9e562c');
  // Pointed bow prow (-Z) and raised stern (+Z)
  art.beam([0, 0.10, -0.36], [0, 0.18, -0.56], 0.15, 0.03, '#8f4a24', 5);
  art.box(0, 0.19, 0.40, 0.32, 0.10, 0.18, '#a75f32');
  // Warm cream gunwale trim & deck
  art.box(0, 0.20, 0.02, 0.34, 0.03, 0.78, '#d9aa6e');
  // Projecting bowsprit
  art.beam([0, 0.20, -0.44], [0, 0.32, -0.78], 0.022, 0.012, '#7b4924', 5);

  // Wooden deckhouse cabin with tiny dark windows
  art.box(0, 0.31, 0.14, 0.24, 0.18, 0.32, '#c89056');
  art.box(0, 0.41, 0.14, 0.27, 0.04, 0.35, '#e8d5b2');
  for (const wx of [-0.125, 0.125]) {
    art.box(wx, 0.32, 0.08, 0.02, 0.06, 0.06, '#2a231e');
    art.box(wx, 0.32, 0.20, 0.02, 0.06, 0.06, '#2a231e');
  }

  // Twin tall wooden masts (foremast & mainmast) kept cleanly below raised span underside (1.88).
  art.beam([0, 0.20, -0.18], [0, 1.40, -0.18], 0.024, 0.014, '#6f4222', 6); // foremast
  art.beam([0, 0.20, 0.18], [0, 1.32, 0.18], 0.022, 0.013, '#6f4222', 6); // mainmast

  // Gaff booms & rolled/trimmed cream pinisi sails
  art.beam([0, 0.48, -0.18], [0, 0.56, 0.24], 0.016, 0.014, '#7b4a26', 5);
  art.beam([0, 0.44, 0.18], [0, 0.50, 0.44], 0.014, 0.012, '#7b4a26', 5);
  // Cream triangular/trapezoidal trimmed sails + jib sail
  art.quad(
    [-0.01, 0.54, -0.16],
    [0.01, 0.54, -0.16],
    [0.02, 1.24, -0.16],
    [-0.02, 1.24, -0.16],
    '#f4ecd8',
  );
  // Furled cream sail rolls resting cleanly along the booms (matching concept art silhouette)
  art.beam([0, 0.52, -0.22], [0, 0.60, 0.22], 0.055, 0.045, '#f4ecd8', 6);
  art.beam([0, 0.48, 0.16], [0, 0.54, 0.42], 0.045, 0.036, '#efe5ce', 6);
  // Subtle trimmed cream gaff sail panels catching sunlight
  art.tri([0, 1.32, -0.18], [0.06, 0.58, -0.18], [0.04, 0.64, 0.12], '#f6efe0');
  art.tri([0, 1.32, -0.18], [0.04, 0.64, 0.12], [-0.04, 0.58, -0.18], '#ede3cb');
  art.tri([0, 1.22, 0.18], [0.05, 0.54, 0.18], [0.03, 0.58, 0.38], '#f6efe0');
  art.tri([0, 1.22, 0.18], [0.03, 0.58, 0.38], [-0.04, 0.54, 0.18], '#ede3cb');
  // Rigging stays connecting bowsprit, masts, and stern
  art.beam([0, 0.31, -0.74], [0, 1.36, -0.18], 0.008, 0.008, '#dfd3ba', 4);
  art.beam([0, 1.36, -0.18], [0, 1.28, 0.18], 0.008, 0.008, '#dfd3ba', 4);
  art.beam([0, 1.28, 0.18], [0, 0.24, 0.46], 0.008, 0.008, '#dfd3ba', 4);
  for (const sx of [-0.15, 0.15]) {
    art.beam([sx, 0.20, -0.16], [0, 1.34, -0.18], 0.007, 0.007, '#dfd3ba', 4);
    art.beam([sx, 0.20, 0.18], [0, 1.26, 0.18], 0.007, 0.007, '#dfd3ba', 4);
  }

  const hull = meshFromBuilder(art, material);
  if (hull) group.add(hull);

  group.position.set(PINISI_X, 0, PINISI_START_Z);
  return group;
}

function buildLever() {
  const root = new Group();
  root.position.set(2.74, 0.32, 1.96);

  const brassMat = new MeshStandardMaterial({
    color: '#dca843',
    roughness: 0.36,
    metalness: 0.42,
    flatShading: true,
  });
  const slotMat = new MeshLambertMaterial({ color: '#462c13', flatShading: true });
  const knobMat = new MeshStandardMaterial({
    color: '#cf3a24',
    roughness: 0.28,
    metalness: 0.1,
  });

  // Brass mounting baseplate with 4 corner screws
  const base = new Mesh(new BoxGeometry(0.96, 0.09, 0.62), brassMat);
  base.position.y = 0.045;
  root.add(base);

  const screwGeo = new CylinderGeometry(0.035, 0.035, 0.05, 8);
  for (const sx of [-0.38, 0.38]) {
    for (const sz of [-0.21, 0.21]) {
      const screw = new Mesh(screwGeo, brassMat);
      screw.position.set(sx, 0.10, sz);
      root.add(screw);
    }
  }

  // Dual curved brass quadrant plates flanking the lever slot
  const quadGeo = new CylinderGeometry(0.32, 0.32, 0.07, 14, 1, false, 0, Math.PI);
  quadGeo.rotateZ(Math.PI / 2);
  for (const qx of [-0.14, 0.14]) {
    const quad = new Mesh(quadGeo, brassMat);
    quad.position.set(qx, 0.08, 0);
    root.add(quad);
  }
  const slot = new Mesh(new BoxGeometry(0.18, 0.22, 0.44), slotMat);
  slot.position.y = 0.14;
  root.add(slot);

  // Pivoting brass handle rod & glossy red ball knob
  const pivot = new Group();
  pivot.position.set(0, 0.18, 0);
  const rod = new Mesh(new CylinderGeometry(0.045, 0.06, 0.88, 10), brassMat);
  rod.position.y = 0.44;
  const knob = new Mesh(new SphereGeometry(0.18, 14, 12), knobMat);
  knob.position.y = 0.92;
  pivot.add(rod, knob);
  root.add(pivot);

  return { root, pivot };
}

// Keep the sand and grass in the same outline, with the green terrace set back from the water.
function buildBackdropShore(art, z) {
  const outline = [
    [-17, 0.5], [-15, 2.4], [-11.5, 3.6], [-8, 2.6], [-4, 1.6], [0, 2.9],
    [4.5, 2.1], [8, 3.5], [11.5, 2.35], [15, 3.1], [17, 0.65],
    [15, -3.3], [7, -4.2], [-3, -4.4], [-13, -3.5],
  ];
  for (const [scale, offset, surface, base, color] of [
    [1, 0, -0.55, -2.12, '#d0b684'],
    [0.88, -0.8, 0.12, -0.61, '#719a46'],
  ]) {
    const top = outline.map(([x, dz]) => [x * scale, surface, z + offset + dz * scale]);
    const foot = outline.map(([x, dz], i) => {
      const slope = 1.05 + noise(i, 7) * 0.11;
      return [x * scale * slope, base, z + offset + dz * scale * slope];
    });
    for (let i = 0; i < top.length; i++) {
      const next = (i + 1) % top.length;
      art.tri([0, surface, z + offset], top[i], top[next], color);
      art.tri(foot[i], foot[next], top[i], color, 0.87 + noise(i, 2) * 0.13);
      art.tri(foot[next], top[next], top[i], color, 0.94 + noise(i, 4) * 0.10);
    }
  }

  for (const [x, dz, scale] of [[-15, 2.3, 1.3], [-10.6, 3.4, 0.92], [3.2, 2.8, 0.78], [8.6, 3.6, 1.18], [15.2, 2.3, 1.32]]) {
    art.rock(x, -1.15, z + dz, scale * 1.5, scale, scale, '#a58d73', x);
  }
}

function buildPavilionAndBackdrop(material) {
  const art = new Builder();

  // Pier railings & rope-wrapped wooden mooring bollards behind the table.
  art.box(0, 0.56, -3.5, 13.5, 0.22, 0.22, '#9e5d30');
  art.box(0, -0.02, -3.5, 13.5, 0.18, 0.18, '#8d5027');
  for (const bx of [-4.75, 4.75]) {
    art.beam([bx, -0.65, -2.1], [bx, 1.35, -2.1], 0.42, 0.38, '#b5743f', 10);
    art.box(bx, 1.38, -2.1, 0.72, 0.10, 0.72, '#c8864d');
    // Braided golden mooring rope wraps around each bollard
    for (const ry of [0.58, 0.78, 0.98]) {
      art.beam([bx, ry - 0.08, -2.1], [bx, ry + 0.08, -2.1], 0.48, 0.48, '#e3b869', 10);
    }
    // Second pair of smaller bollards further along the pier
    art.beam([bx * 0.78, -0.65, -4.1], [bx * 0.78, 1.12, -4.1], 0.34, 0.31, '#9c6033', 8);
  }

  // Timber pier pavilion side columns & high overhead beams (placed clear of portrait sightlines).
  for (const px of [-5.8, 5.8]) {
    art.box(px, 2.3, -2.0, 0.55, 6.4, 0.55, '#965429');
    art.beam([px, 3.8, -2.0], [px - Math.sign(px) * 1.4, 5.2, -2.0], 0.18, 0.18, '#874921', 6);
  }
  art.box(0, 5.45, -1.8, 13.2, 0.38, 0.42, '#8b4c24');
  art.box(0, 5.85, -0.6, 13.6, 0.26, 2.6, '#7b411d');

  // Hanging dark-teal faceted pendant lamp on the upper left.
  const lampX = -2.95;
  const lampY = 4.05;
  const lampZ = -0.25;
  art.beam([lampX, 5.6, lampZ], [lampX, lampY + 0.55, lampZ], 0.06, 0.06, '#264f48', 6);
  art.beam([lampX, lampY + 0.55, lampZ], [lampX, lampY + 0.28, lampZ], 0.18, 0.28, '#2d6157', 8);
  art.beam([lampX, lampY + 0.28, lampZ], [lampX, lampY, lampZ], 0.28, 0.68, '#27574e', 8);

  // Distant colorful harbor island silhouette across the sunlit bay.
  const islandZ = -26;
  // Distant misty headlands on far left and right
  art.rock(-22, -0.4, -36, 9, 4.2, 6, '#79acd8', 0.3);
  art.rock(24, -0.6, -38, 10, 3.8, 6, '#79acd8', -0.4);
  // Sandy island shoreline & green hills
  buildBackdropShore(art, islandZ);
  for (let i = -5; i <= 5; i += 1) {
    art.rock(i * 2.8, 0.5 + (Math.abs(i) % 2) * 0.45, islandZ - 2.4, 2.4, 1.5, 2.0, i % 2 ? '#5a8b34' : '#74a540', i * 0.9);
  }

  // Iconic red-and-white striped lighthouse on the distant left headland
  const lhX = -10.8;
  const lhZ = islandZ + 1.4;
  for (let band = 0; band < 5; band += 1) {
    const rBot = 0.85 - band * 0.08;
    const rTop = 0.77 - band * 0.08;
    art.beam(
      [lhX, -0.6 + band * 0.82, lhZ],
      [lhX, -0.6 + (band + 1) * 0.82, lhZ],
      rBot,
      rTop,
      band % 2 === 0 ? '#f3efe6' : '#c93c2b',
      10,
    );
  }
  art.beam([lhX, 3.5, lhZ], [lhX, 4.05, lhZ], 0.48, 0.48, '#f6e7ae', 10);
  art.beam([lhX, 4.05, lhZ], [lhX, 4.65, lhZ], 0.56, 0.05, '#c93c2b', 10);

  // Colorful distant stilt village houses (teal, purple, yellow, coral-red, blue)
  const village = [
    { x: -6.8, w: 2.0, h: 1.5, body: '#24a59a', roof: '#1d7873' },
    { x: -4.4, w: 1.7, h: 1.3, body: '#7c5bc2', roof: '#593d96' },
    { x: -2.0, w: 1.9, h: 1.45, body: '#e5a73b', roof: '#c46c29' },
    { x: 1.4, w: 2.3, h: 1.75, body: '#d84a3d', roof: '#9f2c22' },
    { x: 4.3, w: 1.8, h: 1.4, body: '#3e88ce', roof: '#295f94' },
    { x: 6.8, w: 2.1, h: 1.6, body: '#e5a73b', roof: '#c24334' },
    { x: 9.6, w: 1.9, h: 1.45, body: '#24a59a', roof: '#216964' },
    { x: 12.2, w: 1.8, h: 1.35, body: '#7c5bc2', roof: '#563c8f' },
  ];
  for (const v of village) {
    const vz = islandZ + 3.0 + (noise(v.x, 9) - 0.5) * 0.9;
    // Stilts down into the harbor water
    for (const sx of [-v.w * 0.38, v.w * 0.38]) {
      for (const sz of [-0.43, 0.56]) {
        art.box(v.x + sx, -1.26, vz + sz, 0.17, 1.9, 0.17, '#7a4d2a');
      }
    }
    art.box(v.x, -0.35 + v.h / 2, vz, v.w, v.h, 1.4, v.body);
    art.box(v.x, -0.35 + v.h + 0.25, vz, v.w + 0.3, 0.45, 1.65, v.roof);
    art.box(v.x, -0.35 + v.h + 0.62, vz, v.w * 0.65, 0.32, 1.15, v.roof, 0.92);
  }

  // Stylized palm silhouettes rising behind the distant houses
  for (const px of [-7.8, -3.1, 3.1, 8.2, 11.4]) {
    art.beam([px, 0.4, islandZ - 1.5], [px + 0.4, 3.5, islandZ - 1.5], 0.16, 0.10, '#855530', 6);
    for (let f = 0; f < 5; f += 1) {
      const a = (f * Math.PI * 2) / 5;
      art.beam(
        [px + 0.4, 3.5, islandZ - 1.5],
        [px + 0.4 + Math.cos(a) * 1.4, 3.15, islandZ - 1.5 + Math.sin(a) * 1.1],
        0.16,
        0.04,
        '#5a9132',
        4,
      );
    }
  }

  const group = new Group();
  const shoreMesh = meshFromBuilder(art, material);
  group.add(shoreMesh);

  // Warm glowing bulb tucked under the pendant lamp shade
  const bulb = new Mesh(
    new SphereGeometry(0.22, 10, 8),
    new MeshBasicMaterial({ color: '#ffe591' }),
  );
  bulb.position.set(lampX, lampY + 0.04, lampZ);
  group.add(bulb);

  return { group, shoreMesh };
}

function buildBayClouds() {
  const art = new Builder();
  // Flatter clouds frame the miniature without filling the gap between the towers.
  for (const [x, y, z, scale] of [[-10.2, 5.8, -37, 1.4], [10.1, 5.6, -41, 1.32], [17, 6.8, -53, 1.1]]) {
    art.rock(x - 1.2 * scale, y - 0.11, z + 0.26, 1.26 * scale, 0.34 * scale, 0.6, '#d5e8f5', 0.75);
    art.rock(x - 0.42 * scale, y + 0.12, z, 1.42 * scale, 0.53 * scale, 0.84, '#f3f9fd', 0.35);
    art.rock(x + 0.64 * scale, y - 0.1, z + 0.12, 1.36 * scale, 0.42 * scale, 0.72, '#e8f3fa', 0.9);
    art.rock(x + 1.73 * scale, y - 0.18, z + 0.11, 0.82 * scale, 0.25 * scale, 0.65, '#dcecf7', 1.1);
  }
  return new Mesh(art.finish(), new MeshBasicMaterial({ vertexColors: true }));
}

function buildChannelSignals() {
  const group = new Group();
  const housingMaterial = new MeshLambertMaterial({ color: '#334248' });
  const lensMaterial = new MeshBasicMaterial({ color: '#435e55' });
  const housing = new BoxGeometry(0.16, 0.18, 0.13);
  const lens = new SphereGeometry(0.052, 10, 8);
  for (const side of [-1, 1]) {
    const x = TOWER_X * side;
    const casing = new Mesh(housing, housingMaterial);
    casing.position.set(x, 0.49, BRIDGE_Z + 0.56);
    const bulb = new Mesh(lens, lensMaterial);
    bulb.scale.z = 0.55;
    bulb.position.set(x, 0.50, BRIDGE_Z + 0.63);
    group.add(casing, bulb);
  }
  return {
    group,
    setOpen(open) { lensMaterial.color.set(open ? '#abff99' : '#435e55'); },
  };
}

function buildLiftCables() {
  const cableMat = new MeshLambertMaterial({ color: '#5b636b', flatShading: true });
  const cableGeo = new CylinderGeometry(0.016, 0.016, 1, 6);
  const cables = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-0.28, 0.28]) {
      const cable = new Mesh(cableGeo, cableMat);
      cable.position.set(sx * (TOWER_X - 0.26), 1.8, BRIDGE_Z + sz);
      cables.push(cable);
    }
  }
  return cables;
}

function createExhibitHudStyle() {
  const style = document.createElement('style');
  style.textContent = `
    .ampera-hud {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 9;
    }
    .ampera-card {
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      left: clamp(12px, 3vw, 24px);
      right: clamp(12px, 3vw, 24px);
      max-width: 440px;
      padding: 12px 15px;
      border-radius: 12px;
      background: rgba(250, 247, 239, 0.92);
      border: 1px solid rgba(28, 48, 42, 0.22);
      box-shadow: 0 6px 20px rgba(28, 48, 42, 0.16);
      color: var(--ink, #1c302a);
      pointer-events: auto;
      display: grid;
      gap: 6px;
    }
    .ampera-kicker {
      display: flex;
      align-items: center;
      gap: 8px;
      font: 600 11px/1.3 var(--mono, monospace);
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--rust, #a73d25);
    }
    .ampera-kicker::before {
      content: "";
      width: 20px;
      height: 2px;
      background: var(--rust, #a73d25);
    }
    .ampera-title {
      margin: 0;
      font: 700 clamp(20px, 3vw, 26px)/1.12 var(--serif, Georgia, serif);
      letter-spacing: -0.02em;
    }
    .ampera-intro {
      margin: 0;
      font-size: 14px;
      line-height: 1.45;
      color: var(--muted, #48534a);
    }
    .ampera-status {
      margin: 2px 0 0;
      padding: 6px 10px;
      border-radius: 6px;
      background: rgba(167, 61, 37, 0.10);
      border-left: 3px solid var(--rust, #a73d25);
      font-size: 13px;
      font-weight: 600;
      line-height: 1.4;
      color: var(--ink, #1c302a);
    }
    .ampera-status:empty {
      display: block;
      padding: 0;
      margin: 0;
      border: 0;
      background: transparent;
      min-height: 0;
    }
    .ampera-controls {
      position: absolute;
      left: clamp(12px, 3vw, 28px);
      right: clamp(12px, 3vw, 28px);
      bottom: max(12px, env(safe-area-inset-bottom));
      padding-right: 148px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      pointer-events: none;
    }
    .ampera-controls > * {
      pointer-events: auto;
    }
    .ampera-raise {
      background: var(--rust, #a73d25);
      color: #fff;
    }
    .ampera-raise:hover:not(:disabled) {
      background: #8d301c;
    }
    .ampera-raise:disabled {
      opacity: 0.72;
      cursor: default;
    }
    .ampera-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 9px 15px;
      border-radius: 22px;
      background: rgba(250, 247, 239, 0.94);
      border: 1px solid rgba(28, 48, 42, 0.32);
      color: var(--ink, #1c302a);
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }
    .ampera-link:hover {
      background: #ebe6cd;
    }
    @media (max-width: 680px) {
      .ampera-card {
        padding: 10px 12px;
        gap: 4px;
      }
      .ampera-intro {
        font-size: 13px;
      }
      .ampera-controls {
        bottom: calc(max(12px, env(safe-area-inset-bottom)) + 56px);
        padding-right: 0;
      }
      .ampera-link,
      .ampera-controls .hud-button {
        font-size: 13px;
        padding: 8px 13px;
        min-height: 40px;
      }
    }
  `;
  return style;
}

/**
 * Interactive 3D exhibit for Palembang 3D at Ampera pier.
 * Visitors raise Ampera Bridge's central vertical-lift span so a miniature
 * Indonesian pinisi can sail underneath, then explore the full Palembang 3D project.
 */
export function createAmperaExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const scene = new Scene();
  const skyTexture = createSkyTexture();
  scene.background = skyTexture;

  // Balanced daylight + cozy pier pendant lighting tuned for ACESFilmicToneMapping.
  const hemi = new HemisphereLight('#d8f0ff', '#b37142', 1.15);
  const sun = new DirectionalLight('#ffefd0', 1.9);
  sun.position.set(-7, 13, 10);
  const lampLight = new PointLight('#ffc878', 12, 14);
  lampLight.position.set(-2.95, 3.45, -0.15);
  scene.add(hemi, sun, lampLight);

  const vertexMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

  const tableMesh = meshFromBuilder(buildTableAndBanks(), vertexMat);
  const staticBridgeMesh = meshFromBuilder(buildStaticBridge(), vertexMat);
  const liftSpan = buildLiftSpan(vertexMat);
  const pinisi = buildPinisi(vertexMat);
  const lever = buildLever();
  const backdrop = buildPavilionAndBackdrop(vertexMat);
  const bay = buildCapeWater(backdrop.shoreMesh, {
    level: -1.85,
    extent: { width: 160, depth: 96, centerZ: -36 },
    field: { minX: -42, minZ: -62, size: 84, cells: 384, maxDistance: 3 },
    shallow: '#6ec5c7', deep: '#258eaf', haze: '#80c3e4', crestStrength: 0.13,
  });
  const river = buildMusiRiver(TOWER_X, BRIDGE_Z);
  const wake = buildPinisiWake();
  const signals = buildChannelSignals();
  const cables = buildLiftCables();

  // Front wooden tray brass nameplate ("Palembang 3D")
  const plaqueTexture = createPlaqueTexture();
  const plaqueMat = new MeshStandardMaterial({
    map: plaqueTexture,
    roughness: 0.38,
    metalness: 0.25,
  });
  const plaque = new Mesh(new BoxGeometry(2.58, 0.50, 0.06), plaqueMat);
  plaque.position.set(-0.36, -0.11, 2.38);

  if (tableMesh) scene.add(tableMesh);
  if (staticBridgeMesh) scene.add(staticBridgeMesh);
  scene.add(liftSpan, pinisi, lever.root, backdrop.group, buildBayClouds(),
    bay.mesh, river.mesh, wake.mesh, signals.group, plaque, ...cables);

  let state = createLiftState();
  let active = false;
  let mountedContainer = null;
  let mountedCanvas = null;
  let canvasTapHandler = null;
  let raiseBtn = null;
  let statusNode = null;
  let lastPhase = state.phase;

  function syncScene(clock = 0) {
    const spanY = SPAN_REST_Y + state.spanLift * SPAN_TRAVEL;
    liftSpan.position.y = spanY;

    // Keep the four lift cables anchored between tower crowns and the moving span corners.
    const cableBottom = spanY + 0.02;
    const cableLen = Math.max(0.08, CABLE_TOP_Y - cableBottom);
    const cableMidY = cableBottom + cableLen / 2;
    for (const cable of cables) {
      cable.scale.y = cableLen;
      cable.position.y = cableMidY;
    }

    // Pivot lever backwards smoothly as the mechanism engages.
    lever.pivot.rotation.x = 0.46 - state.leverPull * 0.90;

    // Advance the pinisi through the channel once the span reaches full height.
    const z = PINISI_START_Z + (PINISI_END_Z - PINISI_START_Z) * state.pinisiProgress;
    const alignT = Math.min(1, state.pinisiProgress / 0.25);
    const yaw = -0.16 * (1 - alignT);
    const bob = reducedMotion ? 0 : Math.sin(clock * 2.3) * 0.018;
    const roll = reducedMotion ? 0 : Math.cos(clock * 1.9) * 0.024;
    pinisi.position.set(PINISI_X, bob, z);
    pinisi.rotation.set(0, yaw, roll);

    const passing = state.phase === 'passing';
    wake.update(PINISI_X, z, yaw, passing ? state.pinisiProgress : 0);
    signals.setOpen(passing || state.phase === 'reduced-open');
  }

  function syncHud() {
    if (!raiseBtn || !statusNode) return;
    const running = isLiftRunning(state);
    raiseBtn.disabled = running;
    if (state.phase === 'raising') {
      raiseBtn.textContent = 'Raising span…';
    } else if (state.phase === 'passing') {
      raiseBtn.textContent = 'Pinisi passing…';
    } else if (state.phase === 'lowering') {
      raiseBtn.textContent = 'Lowering span…';
    } else if (state.cycles > 0) {
      raiseBtn.textContent = 'Raise again';
    } else {
      raiseBtn.textContent = 'Raise the span';
    }

    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      statusNode.textContent = STATUS_COPY[state.phase] ?? '';
    }
  }

  function handleTrigger() {
    if (!active) return;
    const next = triggerLift(state, { reducedMotion });
    if (next === state) return;
    state = next;
    syncScene();
    syncHud();
    if (reducedMotion && statusNode) {
      // Ensure repeated reduced-motion triggers announce clearly even if phase stays reduced-open.
      statusNode.textContent = STATUS_COPY['reduced-open'];
    }
  }

  function unmount() {
    if (mountedCanvas && canvasTapHandler) {
      mountedCanvas.removeEventListener('click', canvasTapHandler);
    }
    mountedCanvas = null;
    canvasTapHandler = null;
    if (mountedContainer) {
      mountedContainer.replaceChildren();
    }
    mountedContainer = null;
    raiseBtn = null;
    statusNode = null;
  }

  syncScene(0);

  return {
    id: 'ampera',
    projectId: 'palembang-3d',
    scene,

    mount(container, { canvas } = {}) {
      unmount();
      mountedContainer = container;

      const root = document.createElement('div');
      root.className = 'ampera-hud';
      root.setAttribute('role', 'region');
      root.setAttribute('aria-label', 'Palembang 3D exhibit');

      const card = document.createElement('section');
      card.className = 'ampera-card';

      const kicker = document.createElement('p');
      kicker.className = 'ampera-kicker';
      kicker.textContent = 'Ampera Pier · Miniature';

      const title = document.createElement('h2');
      title.className = 'ampera-title';
      title.textContent = 'Palembang 3D';

      const intro = document.createElement('p');
      intro.className = 'ampera-intro';
      intro.textContent = INTRO_COPY;

      statusNode = document.createElement('p');
      statusNode.id = 'ampera-status';
      statusNode.className = 'ampera-status';
      statusNode.setAttribute('role', 'status');
      statusNode.setAttribute('aria-live', 'polite');
      statusNode.textContent = STATUS_COPY[state.phase] ?? '';

      card.append(kicker, title, intro, statusNode);

      const controls = document.createElement('div');
      controls.className = 'ampera-controls';

      raiseBtn = document.createElement('button');
      raiseBtn.id = 'ampera-raise';
      raiseBtn.type = 'button';
      raiseBtn.className = 'hud-button ampera-raise';
      raiseBtn.textContent = 'Raise the span';
      raiseBtn.addEventListener('click', handleTrigger);

      const demoLink = document.createElement('a');
      demoLink.id = 'ampera-demo';
      demoLink.className = 'ampera-link';
      demoLink.href = DEMO_URL;
      demoLink.target = '_blank';
      demoLink.rel = 'noopener noreferrer';
      demoLink.textContent = 'Explore Palembang 3D ↗';

      const sourceLink = document.createElement('a');
      sourceLink.id = 'ampera-source';
      sourceLink.className = 'ampera-link';
      sourceLink.href = SOURCE_URL;
      sourceLink.target = '_blank';
      sourceLink.rel = 'noopener noreferrer';
      sourceLink.textContent = 'View source ↗';

      const projectBtn = document.createElement('button');
      projectBtn.id = 'ampera-explore';
      projectBtn.type = 'button';
      projectBtn.className = 'hud-button quiet';
      projectBtn.textContent = 'Explore the project';
      projectBtn.addEventListener('click', () => onOpenProject?.('palembang-3d'));

      controls.append(raiseBtn, demoLink, sourceLink, projectBtn);
      root.append(card, controls);

      container.replaceChildren(createExhibitHudStyle(), root);

      if (canvas) {
        mountedCanvas = canvas;
        canvasTapHandler = (event) => {
          if (!active) return;
          if (event.button && event.button !== 0) return;
          handleTrigger();
        };
        canvas.addEventListener('click', canvasTapHandler);
      }

      lastPhase = state.phase;
      syncHud();
    },

    unmount,

    enter() {
      active = true;
      state = createLiftState();
      lastPhase = state.phase;
      syncScene(0);
      if (statusNode) statusNode.textContent = '';
      syncHud();
      raiseBtn?.focus({ preventScroll: true });
    },

    exit() {
      active = false;
      if (isLiftRunning(state)) {
        state = createLiftState();
        lastPhase = state.phase;
        syncScene(0);
        if (statusNode) statusNode.textContent = '';
        syncHud();
      }
    },

    update(dt, clock = 0) {
      if (!active) return;
      state = stepLift(state, dt);
      if (!reducedMotion) bay.update(clock);
      river.update(reducedMotion ? 0 : clock, state.spanLift);
      syncScene(clock);
      syncHud();
    },

    render(renderer, camera) {
      const aspect = camera.aspect || 1;
      const portrait = aspect < 1;
      const vFovRad = (camera.fov * Math.PI) / 180;
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * aspect;

      const targetX = 0;
      const targetY = portrait ? 1.05 : 1.12;
      const targetZ = -0.15;

      // Fit both red towers, full vertical clearance, pinisi, plaque, and front-right lever
      // comfortably inside the viewport on portrait phones and wide desktop monitors alike.
      const distForWidth = 3.92 / Math.max(tanHalfH, 0.22) + 2.4;
      const distForHeight = 2.85 / Math.max(tanHalfV, 0.22) + 1.0;
      const dist = Math.max(distForWidth, distForHeight, 7.1);
      const elevAngle = portrait ? 0.36 : 0.34;

      camera.position.set(
        targetX,
        targetY + Math.sin(elevAngle) * dist,
        targetZ + Math.cos(elevAngle) * dist,
      );
      camera.lookAt(targetX, targetY, targetZ);
      renderer.render(scene, camera);
    },

    snapshot() {
      return {
        phase: state.phase,
        spanLift: state.spanLift,
        pinisiProgress: state.pinisiProgress,
        cycles: state.cycles,
      };
    },

    dispose() {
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
      skyTexture.dispose();
      plaqueTexture.dispose();
      bay.shore.dispose();
    },
  };
}
