import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DirectionalLight,
  Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Quaternion, Scene, SphereGeometry,
  SRGBColorSpace, Vector3,
} from 'three';
import {
  dragToDelta, INITIAL_POSE_ANGLE, POSE_STEP, poseDegrees, stepPoseAngle, wrapPoseAngle,
} from '../../game/exhibits/mysqlYoga.js';
import { buildCapeWater } from './capeWater.js';

const FIELDBOOK_URL = 'https://yoga-fieldbook.netlify.app/poses';
const SOURCE_URL = 'https://github.com/andresudi/your-practice';
const EASE_RATE = 12;

const STYLE_CSS = `
.ps-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: max(12px, env(safe-area-inset-top)) clamp(12px, 3vw, 28px) max(74px, calc(66px + env(safe-area-inset-bottom)));
}
.ps-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ps-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border-radius: 999px;
  background: #faf5e8f2;
  border: 1px solid #1c302a36;
  color: #1c302a;
  font: 700 13px/1.25 var(--mono, monospace);
  box-shadow: 0 4px 14px #1c302a22;
}
.ps-hint {
  pointer-events: none;
  padding: 5px 11px;
  border-radius: 999px;
  background: #1c302acc;
  color: #faf7ef;
  font: 500 12px/1.3 "Helvetica Neue", Arial, sans-serif;
}
.ps-bar {
  pointer-events: auto;
  width: fit-content;
  max-width: 100%;
  padding: 10px 12px;
  border-radius: 14px;
  background: #faf5e8f2;
  border: 1px solid #1c302a36;
  color: #1c302a;
  box-shadow: 0 10px 28px #1c302a2e;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ps-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 14px;
  border-radius: 20px;
  border: 0;
  background: #1c302a;
  color: #fff;
  font: 600 13px/1.2 "Helvetica Neue", Arial, sans-serif;
  text-decoration: none;
  cursor: pointer;
}
.ps-btn:hover { background: #315044; }
.ps-btn.quiet {
  background: #f3ecda;
  color: #1c302a;
  border: 1px solid #1c302a66;
}
.ps-btn.quiet:hover { background: #e6dcc2; }
.ps-link {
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
  .ps-overlay {
    padding: max(10px, env(safe-area-inset-top)) 12px max(68px, calc(60px + env(safe-area-inset-bottom)));
  }
  .ps-bar {
    width: 100%;
    padding: 9px 10px;
    gap: 6px;
  }
  .ps-btn {
    min-height: 38px;
    padding: 7px 11px;
    font-size: 12px;
  }
}
`;

function flatMat(color, extra = {}) {
  return new MeshLambertMaterial({ color, flatShading: true, ...extra });
}

function createSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#3e8fdb');
  grad.addColorStop(0.5, '#6eb7ec');
  grad.addColorStop(0.82, '#b0dcf6');
  grad.addColorStop(1, '#d7ebf5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createTurntableTopTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256;
  const cy = 256;

  // Warm concentric turned wood surface
  const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 256);
  grad.addColorStop(0, '#d69d63');
  grad.addColorStop(0.7, '#c28349');
  grad.addColorStop(0.93, '#a46834');
  grad.addColorStop(1, '#8c5527');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle wood grain rings
  ctx.strokeStyle = 'rgba(110, 62, 24, 0.22)';
  ctx.lineWidth = 3;
  for (const r of [68, 128, 186, 226]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Painted curved double-headed rotation arrow on the front rim (+Z corresponds to bottom of texture)
  const arrowR = 198;
  const startA = Math.PI * 0.34;
  const endA = Math.PI * 0.66;
  ctx.strokeStyle = '#f5eedc';
  ctx.fillStyle = '#f5eedc';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, arrowR, startA, endA);
  ctx.stroke();

  const drawHead = (angle, dir) => {
    const x = cx + Math.cos(angle) * arrowR;
    const y = cy + Math.sin(angle) * arrowR;
    const tx = -Math.sin(angle) * dir;
    const ty = Math.cos(angle) * dir;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(x + tx * 20, y + ty * 20);
    ctx.lineTo(x - tx * 10 + nx * 13, y - ty * 10 + ny * 13);
    ctx.lineTo(x - tx * 10 - nx * 13, y - ty * 10 - ny * 13);
    ctx.closePath();
    ctx.fill();
  };
  drawHead(startA, -1);
  drawHead(endA, 1);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const UP = new Vector3(0, 1, 0);

/** Creates a tapered low-poly limb mesh spanning exact points `from` to `to`. */
function createLimb(from, to, rStart, rEnd, material, sides = 8) {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const dir = new Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new CylinderGeometry(rEnd, rStart, len, sides);
  const mesh = new Mesh(geo, material);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, dir.normalize()));
  return mesh;
}

function createJoint(pos, radius, material) {
  const mesh = new Mesh(new IcosahedronGeometry(radius, 1), material);
  mesh.position.set(...pos);
  return mesh;
}

/**
 * Articulated low-poly wooden Warrior II (Virabhadrasana II) figure.
 * Stance: chest & pelvis open toward +Z, front bent leg (~90° knee) toward +X,
 * straight back leg toward -X, arms extended horizontally along X, head gazing over front (+X) hand.
 */
function buildWarriorFigure() {
  const figure = new Group();

  const woodMat = flatMat('#deb080');
  const jointMat = flatMat('#b36d47');
  const topMat = flatMat('#bb5e39');
  const leggingMat = flatMat('#7a8762');
  const hairMat = flatMat('#594650');

  // Key anatomical points (y = 0 sits flush on the turntable top)
  const hipR = [0.14, 0.90, 0.02];
  const kneeR = [0.64, 0.84, 0.04]; // Front knee bent ~90°, stacked directly over ankle
  const ankleR = [0.64, 0.14, 0.04];

  const hipL = [-0.14, 0.90, 0.0];
  const kneeL = [-0.45, 0.52, 0.0]; // Back leg straight & anchored
  const ankleL = [-0.76, 0.14, 0.0];

  const shoulderL = [-0.21, 1.53, 0.0];
  const elbowL = [-0.62, 1.53, 0.0];
  const wristL = [-1.00, 1.53, 0.0];

  const shoulderR = [0.21, 1.53, 0.0];
  const elbowR = [0.62, 1.53, 0.0];
  const wristR = [1.00, 1.53, 0.0];

  // Pelvis / hips
  const pelvis = new Mesh(new CylinderGeometry(0.16, 0.19, 0.22, 8), leggingMat);
  pelvis.scale.set(1.25, 1, 0.78);
  pelvis.position.set(0, 0.93, 0.01);
  figure.add(pelvis);

  // Legs (front bent right leg + straight back left leg)
  figure.add(
    createLimb(hipR, kneeR, 0.115, 0.088, leggingMat),
    createLimb(kneeR, ankleR, 0.082, 0.056, leggingMat),
    createLimb(hipL, kneeL, 0.115, 0.086, leggingMat),
    createLimb(kneeL, ankleL, 0.082, 0.056, leggingMat),
  );

  // Feet planted firmly on turntable
  const frontFoot = new Mesh(new BoxGeometry(0.26, 0.09, 0.12), woodMat);
  frontFoot.position.set(0.71, 0.045, 0.04);
  figure.add(frontFoot);

  const backFoot = new Mesh(new BoxGeometry(0.25, 0.09, 0.12), woodMat);
  backFoot.position.set(-0.80, 0.045, 0.03);
  backFoot.rotation.y = 0.26;
  figure.add(backFoot);

  // Wooden knee, ankle & hip accent joints
  figure.add(
    createJoint(kneeR, 0.075, jointMat),
    createJoint(kneeL, 0.068, jointMat),
    createJoint(ankleR, 0.054, woodMat),
    createJoint(ankleL, 0.054, woodMat),
  );

  // Midriff / waist
  const midriff = new Mesh(new CylinderGeometry(0.135, 0.145, 0.16, 8), woodMat);
  midriff.scale.set(1.15, 1, 0.78);
  midriff.position.set(0, 1.11, 0.0);
  figure.add(midriff);

  // Upright torso in terracotta athletic top
  const torso = new Mesh(new CylinderGeometry(0.20, 0.14, 0.42, 8), topMat);
  torso.scale.set(1.18, 1, 0.74);
  torso.position.set(0, 1.38, 0.0);
  figure.add(torso);

  // Extended horizontal arms (left and right)
  figure.add(
    createLimb(shoulderL, elbowL, 0.064, 0.052, woodMat),
    createLimb(elbowL, wristL, 0.050, 0.038, woodMat),
    createLimb(shoulderR, elbowR, 0.064, 0.052, woodMat),
    createLimb(elbowR, wristR, 0.050, 0.038, woodMat),
    createJoint(shoulderL, 0.068, jointMat),
    createJoint(shoulderR, 0.068, jointMat),
    createJoint(elbowL, 0.052, jointMat),
    createJoint(elbowR, 0.052, jointMat),
  );

  // Flat wooden hands, palms facing down
  const handL = new Mesh(new BoxGeometry(0.18, 0.042, 0.095), woodMat);
  handL.position.set(-1.09, 1.53, 0.0);
  const handR = new Mesh(new BoxGeometry(0.18, 0.042, 0.095), woodMat);
  handR.position.set(1.09, 1.53, 0.0);
  figure.add(handL, handR);

  // Neck
  const neck = new Mesh(new CylinderGeometry(0.056, 0.064, 0.15, 7), woodMat);
  neck.position.set(0, 1.66, 0.0);
  figure.add(neck);

  // Head turned to gaze over front (+X) hand
  const headGroup = new Group();
  headGroup.position.set(0, 1.84, 0.0);
  headGroup.rotation.y = Math.PI / 2 - 0.08;

  const skull = new Mesh(new IcosahedronGeometry(0.165, 1), woodMat);
  skull.scale.set(0.88, 1.08, 0.96);
  headGroup.add(skull);

  // Subtle nose bridge facing +Z in headGroup's local space (world +X)
  const nose = new Mesh(new ConeGeometry(0.032, 0.075, 4), woodMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.16);
  headGroup.add(nose);

  // Hair cap + neat high bun at back of crown
  const hairCap = new Mesh(new IcosahedronGeometry(0.172, 1), hairMat);
  hairCap.scale.set(0.92, 1.02, 0.96);
  hairCap.position.set(0, 0.04, -0.05);
  headGroup.add(hairCap);

  const bun = new Mesh(new IcosahedronGeometry(0.095, 1), hairMat);
  bun.position.set(0, 0.17, -0.14);
  headGroup.add(bun);

  figure.add(headGroup);
  return figure;
}

function buildTerraceEnvironment(scene) {
  const env = new Group();

  // Sunlit wooden terrace table / deck
  const tableTop = new Mesh(new BoxGeometry(9.2, 0.24, 5.2), flatMat('#bd814a'));
  tableTop.position.set(0.2, -0.22, 0.6);
  env.add(tableTop);

  // Open fieldbook sketchbook & yellow pencil prop on front-left of terrace table
  const cover = new Mesh(new BoxGeometry(1.05, 0.045, 0.72), flatMat('#8b3428'));
  cover.position.set(-1.55, -0.075, 1.55);
  cover.rotation.y = 0.24;
  env.add(cover);
  const pages = new Mesh(new BoxGeometry(0.95, 0.055, 0.64), flatMat('#efe4cb'));
  pages.position.set(-1.55, -0.045, 1.55);
  pages.rotation.y = 0.24;
  env.add(pages);
  const pencil = new Mesh(new CylinderGeometry(0.028, 0.028, 0.62, 6), flatMat('#e5b43c'));
  pencil.rotation.set(0, 0.55, Math.PI / 2);
  pencil.position.set(-0.85, -0.065, 1.72);
  env.add(pencil);

  // Wooden terrace railing behind the turntable
  const railMat = flatMat('#a36638');
  const railTop = new Mesh(new BoxGeometry(8.5, 0.14, 0.18), railMat);
  railTop.position.set(1.2, 1.05, -2.15);
  env.add(railTop);
  const railMid = new Mesh(new BoxGeometry(8.5, 0.08, 0.12), railMat);
  railMid.position.set(1.2, 0.35, -2.15);
  env.add(railMid);
  for (let x = -1.8; x <= 4.6; x += 0.82) {
    const post = new Mesh(new BoxGeometry(0.14, 1.25, 0.14), railMat);
    post.position.set(x, 0.45, -2.15);
    env.add(post);
  }

  // Andre's sunlit mustard-yellow stucco house wall on the left
  const wall = new Mesh(new BoxGeometry(2.6, 5.2, 3.2), flatMat('#e2a53b'));
  wall.position.set(-2.95, 2.25, -1.6);
  env.add(wall);

  // Overhanging terracotta roof eaves & timber rafters at top-left
  const eave = new Mesh(new BoxGeometry(3.3, 0.32, 3.8), flatMat('#b74f32'));
  eave.position.set(-2.7, 4.75, -1.4);
  eave.rotation.z = -0.14;
  env.add(eave);
  for (const rz of [-2.4, -1.5, -0.6, 0.2]) {
    const beam = new Mesh(new BoxGeometry(1.1, 0.18, 0.18), flatMat('#7c4927'));
    beam.position.set(-1.55, 4.42, rz);
    env.add(beam);
  }

  // Blue louvered shutter window on the yellow wall
  const windowGroup = new Group();
  windowGroup.position.set(-2.0, 2.45, -0.02);
  const frameMat = flatMat('#2e629c');
  const shutterMat = flatMat('#3c78b8');
  const glass = new Mesh(new BoxGeometry(1.15, 1.75, 0.08), flatMat('#1f3b58'));
  windowGroup.add(glass);
  const frameTop = new Mesh(new BoxGeometry(1.36, 0.14, 0.18), frameMat);
  frameTop.position.y = 0.92;
  const frameBot = new Mesh(new BoxGeometry(1.42, 0.14, 0.22), frameMat);
  frameBot.position.y = -0.92;
  windowGroup.add(frameTop, frameBot);

  // Open hinged blue shutter panels on left & right of window
  const leftShutter = new Mesh(new BoxGeometry(0.56, 1.72, 0.08), shutterMat);
  leftShutter.position.set(-0.78, 0, 0.22);
  leftShutter.rotation.y = 0.45;
  const rightShutter = new Mesh(new BoxGeometry(0.56, 1.72, 0.08), shutterMat);
  rightShutter.position.set(0.76, 0, 0.28);
  rightShutter.rotation.y = -0.58;
  windowGroup.add(leftShutter, rightShutter);
  env.add(windowGroup);

  // Terracotta flower pot with green leaves & bright coral-pink blooms
  const potGroup = new Group();
  potGroup.position.set(-2.05, -0.1, 0.48);
  const pot = new Mesh(new CylinderGeometry(0.36, 0.25, 0.62, 8), flatMat('#bc5734'));
  pot.position.y = 0.31;
  const potRim = new Mesh(new CylinderGeometry(0.4, 0.37, 0.12, 8), flatMat('#ca623d'));
  potRim.position.y = 0.62;
  potGroup.add(pot, potRim);

  const leafMat = flatMat('#4f8f45');
  const leafSpecs = [
    [-0.18, 0.92, 0.14, 0.45, 0.35],
    [0.24, 0.98, 0.18, -0.55, -0.25],
    [0.04, 1.25, 0.08, 0.15, 0.4],
    [-0.22, 1.55, -0.05, 0.4, -0.2],
    [0.12, 1.85, -0.08, -0.35, 0.3],
    [-0.16, 2.35, -0.12, 0.3, 0.1],
    [-0.08, 2.95, -0.15, -0.2, 0.35],
  ];
  for (const [lx, ly, lz, rx, rz] of leafSpecs) {
    const leaf = new Mesh(new IcosahedronGeometry(0.28, 0), leafMat);
    leaf.scale.set(1.25, 0.48, 0.68);
    leaf.position.set(lx, ly, lz);
    leaf.rotation.set(rx, 0.4, rz);
    potGroup.add(leaf);
  }

  const bloomMat = flatMat('#e25663');
  const bloomCenterMat = flatMat('#f2c752');
  for (const [bx, by, bz] of [[-0.22, 2.02, 0.12], [0.05, 2.75, 0.08]]) {
    const bloom = new Mesh(new IcosahedronGeometry(0.18, 0), bloomMat);
    bloom.scale.set(1.1, 1.1, 0.55);
    bloom.position.set(bx, by, bz);
    const center = new Mesh(new SphereGeometry(0.055, 6, 5), bloomCenterMat);
    center.position.set(bx, by, bz + 0.08);
    potGroup.add(bloom, center);
  }
  env.add(potGroup);

  // Distant island & red-and-white striped lighthouse on the right horizon
  const headland = new Group();
  headland.position.set(6.8, -1.5, -18.5);
  const rock = new Mesh(new CylinderGeometry(2.6, 3.6, 1.4, 8), flatMat('#c99a69'));
  rock.scale.set(1.5, 1, 0.7);
  headland.add(rock);
  const foliage = new Mesh(new CylinderGeometry(1.7, 2.5, 1.1, 7), flatMat('#6c965c'));
  foliage.position.set(-0.3, 0.9, -0.2);
  headland.add(foliage);

  const lhBands = [
    [0.32, 0.38, 0.55, '#ede4cf', 1.45],
    [0.28, 0.32, 0.48, '#c94c38', 1.95],
    [0.24, 0.28, 0.48, '#ede4cf', 2.43],
    [0.2, 0.24, 0.45, '#c94c38', 2.9],
  ];
  for (const [rt, rb, h, color, y] of lhBands) {
    const seg = new Mesh(new CylinderGeometry(rt, rb, h, 8), flatMat(color));
    seg.position.set(0.8, y, 0);
    headland.add(seg);
  }
  const lhLight = new Mesh(new CylinderGeometry(0.18, 0.2, 0.3, 8), new MeshBasicMaterial({ color: '#ffe599' }));
  lhLight.position.set(0.8, 3.28, 0);
  const lhCap = new Mesh(new ConeGeometry(0.26, 0.36, 8), flatMat('#c94c38'));
  lhCap.position.set(0.8, 3.6, 0);
  headland.add(lhLight, lhCap);

  for (const [hx, hy, hz, color, roof] of [
    [-1.4, 1.0, 0.3, '#3b9b92', '#c85838'],
    [-0.5, 1.15, 0.2, '#7368a4', '#d49a3a'],
  ]) {
    const house = new Mesh(new BoxGeometry(0.75, 0.58, 0.65), flatMat(color));
    house.position.set(hx, hy, hz);
    const roofMesh = new Mesh(new ConeGeometry(0.58, 0.42, 4), flatMat(roof));
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.set(hx, hy + 0.5, hz);
    headland.add(house, roofMesh);
  }
  env.add(headland);

  scene.add(env);
  return rock;
}

export function createPoseStudyExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const scene = new Scene();
  const textures = [];

  const skyTex = createSkyTexture();
  textures.push(skyTex);
  scene.background = skyTex;

  // Warm coastal sunlight balanced for ACESFilmicToneMapping
  scene.add(new HemisphereLight('#c4e5ff', '#9f6c47', 0.95));
  const sun = new DirectionalLight('#ffebd0', 1.75);
  sun.position.set(4.5, 8.5, 6.5);
  scene.add(sun);

  const fill = new DirectionalLight('#ffd6a3', 0.45);
  fill.position.set(-5, 3, 4);
  scene.add(fill);

  const shoreRock = buildTerraceEnvironment(scene);
  const water = buildCapeWater(shoreRock, {
    shallow: '#65c6cc', deep: '#206e9e', haze: '#61a7d9', crestStrength: 0.16,
  });
  scene.add(water.mesh);
  textures.push(water.shore);

  // Rotating circular wooden turntable + Warrior II figure
  const turntable = new Group();
  turntable.position.set(0.15, 0.0, 0.15);

  const topTex = createTurntableTopTexture();
  textures.push(topTex);
  const sideMat = flatMat('#9b5f31');
  const topMat = new MeshLambertMaterial({ map: topTex, flatShading: true });
  const base = new Mesh(new CylinderGeometry(1.16, 1.24, 0.2, 24), [sideMat, topMat, sideMat]);
  base.position.y = 0.0;
  turntable.add(base);

  const figure = buildWarriorFigure();
  figure.position.y = 0.1;
  turntable.add(figure);
  scene.add(turntable);

  let targetAngle = INITIAL_POSE_ANGLE;
  let displayAngle = INITIAL_POSE_ANGLE;
  turntable.rotation.y = displayAngle;

  let mountedContainer = null;
  let mountedCanvas = null;
  let previousCursor = '';
  let statusNode = null;
  let activePointerId = null;
  let lastPointerX = 0;
  let cleanupListeners = [];

  function syncStatus() {
    if (statusNode) {
      statusNode.textContent = `Warrior II · ${poseDegrees(targetAngle)}°`;
    }
  }

  function applyStep(delta) {
    targetAngle = stepPoseAngle(targetAngle, delta);
    if (reducedMotion) {
      displayAngle = targetAngle;
      turntable.rotation.y = displayAngle;
    }
    syncStatus();
  }

  function releaseDrag() {
    activePointerId = null;
    if (mountedCanvas) mountedCanvas.style.cursor = 'grab';
  }

  function mount(container, { canvas } = {}) {
    unmount();
    mountedContainer = container;
    mountedCanvas = canvas ?? null;

    const style = document.createElement('style');
    style.textContent = STYLE_CSS;

    const overlay = document.createElement('div');
    overlay.className = 'ps-overlay';

    const top = document.createElement('div');
    top.className = 'ps-top';

    statusNode = document.createElement('p');
    statusNode.className = 'ps-pill';
    statusNode.setAttribute('aria-live', 'polite');

    const hint = document.createElement('span');
    hint.className = 'ps-hint';
    hint.textContent = 'Drag figure or use buttons to rotate';

    top.append(statusNode, hint);

    const bar = document.createElement('div');
    bar.className = 'ps-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Warrior II pose study controls');

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'ps-btn';
    leftBtn.textContent = 'Rotate left';
    leftBtn.setAttribute('aria-label', 'Rotate left');
    const onLeft = () => applyStep(-POSE_STEP);
    leftBtn.addEventListener('click', onLeft);
    cleanupListeners.push(() => leftBtn.removeEventListener('click', onLeft));

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'ps-btn';
    rightBtn.textContent = 'Rotate right';
    rightBtn.setAttribute('aria-label', 'Rotate right');
    const onRight = () => applyStep(POSE_STEP);
    rightBtn.addEventListener('click', onRight);
    cleanupListeners.push(() => rightBtn.removeEventListener('click', onRight));

    const fieldbookLink = document.createElement('a');
    fieldbookLink.className = 'ps-btn quiet';
    fieldbookLink.href = FIELDBOOK_URL;
    fieldbookLink.target = '_blank';
    fieldbookLink.rel = 'noopener noreferrer';
    fieldbookLink.textContent = 'Open Fieldbook ↗';

    const exploreBtn = document.createElement('button');
    exploreBtn.type = 'button';
    exploreBtn.className = 'ps-btn quiet';
    exploreBtn.textContent = 'Explore the project';
    const onExplore = () => onOpenProject?.('yoga-fieldbook');
    exploreBtn.addEventListener('click', onExplore);
    cleanupListeners.push(() => exploreBtn.removeEventListener('click', onExplore));

    const sourceLink = document.createElement('a');
    sourceLink.className = 'ps-link';
    sourceLink.href = SOURCE_URL;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View source ↗';

    bar.append(leftBtn, rightBtn, fieldbookLink, exploreBtn, sourceLink);
    overlay.append(top, bar);
    container.replaceChildren(style, overlay);

    if (mountedCanvas) {
      previousCursor = mountedCanvas.style.cursor;
      mountedCanvas.style.cursor = 'grab';

      const onPointerDown = (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        lastPointerX = e.clientX;
        mountedCanvas.style.cursor = 'grabbing';
        try { mountedCanvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
      };

      const onPointerMove = (e) => {
        if (activePointerId === null || e.pointerId !== activePointerId) return;
        const dx = e.clientX - lastPointerX;
        lastPointerX = e.clientX;
        const width = mountedCanvas.clientWidth || window.innerWidth || 600;
        const delta = dragToDelta(dx, width);
        targetAngle = stepPoseAngle(targetAngle, delta);
        displayAngle = targetAngle;
        turntable.rotation.y = displayAngle;
        syncStatus();
      };

      const onPointerEnd = (e) => {
        if (activePointerId !== null && e.pointerId === activePointerId) {
          releaseDrag();
        }
      };

      const onKeyDown = (e) => {
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          applyStep(-POSE_STEP);
        } else if (e.code === 'ArrowRight') {
          e.preventDefault();
          applyStep(POSE_STEP);
        }
      };

      const bindings = [
        [mountedCanvas, 'pointerdown', onPointerDown],
        [mountedCanvas, 'pointermove', onPointerMove],
        [mountedCanvas, 'pointerup', onPointerEnd],
        [mountedCanvas, 'pointercancel', onPointerEnd],
        [mountedCanvas, 'lostpointercapture', onPointerEnd],
        [mountedCanvas, 'keydown', onKeyDown],
      ];
      for (const [target, type, fn] of bindings) {
        target.addEventListener(type, fn);
        cleanupListeners.push(() => target.removeEventListener(type, fn));
      }
    }

    syncStatus();
  }

  function unmount() {
    for (const off of cleanupListeners) off();
    cleanupListeners = [];
    activePointerId = null;
    if (mountedCanvas) {
      mountedCanvas.style.cursor = previousCursor;
      mountedCanvas = null;
    }
    statusNode = null;
    if (mountedContainer) {
      mountedContainer.replaceChildren();
      mountedContainer = null;
    }
  }

  function enter() {
    activePointerId = null;
    targetAngle = INITIAL_POSE_ANGLE;
    displayAngle = INITIAL_POSE_ANGLE;
    turntable.rotation.y = displayAngle;
    syncStatus();
  }

  function exit() {
    releaseDrag();
  }

  function update(dt, clock) {
    if (reducedMotion) {
      displayAngle = targetAngle;
    } else {
      water.update(clock);
      const diff = wrapPoseAngle(targetAngle - displayAngle);
      if (Math.abs(diff) < 0.0005) {
        displayAngle = targetAngle;
      } else {
        displayAngle = wrapPoseAngle(displayAngle + diff * (1 - Math.exp(-EASE_RATE * dt)));
      }
    }
    turntable.rotation.y = displayAngle;
  }

  function render(renderer, camera) {
    const portrait = camera.aspect < 1;
    if (portrait) {
      camera.position.set(0.1, 2.05, 6.2);
      camera.lookAt(0.1, 0.92, 0.0);
    } else {
      camera.position.set(0.12, 1.95, 4.75);
      camera.lookAt(0.1, 1.12, 0.0);
    }
    renderer.render(scene, camera);
  }

  function snapshot() {
    return {
      angle: targetAngle,
      degrees: poseDegrees(targetAngle),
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
    id: 'pose-study',
    projectId: 'yoga-fieldbook',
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
