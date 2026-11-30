import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  PointLight,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { splitPayout } from '../../game/contracts.js';
import { Builder } from '../island/primitives.js';

const SOURCE_URL = 'https://github.com/andresudi/DIndieMusicStreaming';
const TABLE_Y = 1.22;
const PEDESTAL_TOP = 2.02;
const PAYOUT = splitPayout(10);
const COIN_STAGGER = 0.11;
const COIN_TRAVEL = 0.56;
const PAID_MESSAGE = `Paid ${PAYOUT.total} tokens: ${PAYOUT.artist} to Artist (${PAYOUT.artistPct}%), ${PAYOUT.platform} to Platform (${PAYOUT.platformPct}%).`;

function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#62c4f5');
    grad.addColorStop(0.42, '#9ce0fc');
    grad.addColorStop(0.68, '#d4f3ff');
    grad.addColorStop(1, '#bfeaf2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function makeJarLabelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#faf5e6';
    ctx.beginPath();
    ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 22);
    ctx.fill();
    ctx.strokeStyle = '#9a7a52';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = '#1c302a';
    ctx.font = '700 38px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function addDistantIsland(art) {
  // Same terraced coastal island across the turquoise bay as the Voting exhibit.
  art.rock(8.4, -0.55, -16.2, 4.6, 1.9, 3.6, '#c96f41', 0.25);
  art.rock(11.6, -0.85, -15.4, 3.2, 1.6, 2.8, '#d5814f', 1.1);
  art.rock(5.7, -1.25, -14.8, 1.9, 1.1, 1.8, '#bd6439', 0.7);
  art.rock(2.1, -1.55, -12.6, 0.9, 0.55, 0.85, '#b86238', 0.4);

  for (let i = 0; i < 6; i += 1) {
    art.box(9.0 + i * 0.14, -1.42 + i * 0.24, -13.4 - i * 0.25, 1.35, 0.22, 0.36, '#d98c5c', 0.95);
  }
  art.box(11.0, -1.48, -12.2, 2.8, 0.14, 0.75, '#a66c3e');
  for (const px of [9.9, 11.0, 12.1]) {
    art.beam([px, -2.1, -12.5], [px, -1.25, -12.5], 0.08, 0.08, '#7c4d2c', 5);
    art.beam([px, -2.1, -11.9], [px, -1.25, -11.9], 0.08, 0.08, '#7c4d2c', 5);
  }

  const houses = [
    { x: 6.3, y: 0.75, z: -15.6, w: 2.0, h: 1.85, d: 1.7, wall: '#2a9c8f', roof: '#c4583b', yaw: 0.15 },
    { x: 8.5, y: 0.7, z: -15.1, w: 2.1, h: 2.05, d: 1.8, wall: '#e4b44c', roof: '#45617d', yaw: -0.05 },
    { x: 11.1, y: 0.65, z: -15.5, w: 1.9, h: 1.7, d: 1.7, wall: '#7f6496', roof: '#46516b', yaw: -0.18 },
    { x: 7.6, y: 2.35, z: -17.0, w: 1.85, h: 1.8, d: 1.6, wall: '#2f968e', roof: '#c95c3f', yaw: 0.08 },
    { x: 9.8, y: 2.65, z: -17.3, w: 2.0, h: 2.1, d: 1.65, wall: '#df6952', roof: '#8c4935', yaw: -0.08 },
  ];
  for (const h of houses) {
    art.box(h.x, h.y + h.h / 2, h.z, h.w, h.h, h.d, h.wall, 1, h.yaw);
    art.box(h.x, h.y + h.h + 0.2, h.z, h.w + 0.25, 0.4, h.d + 0.2, h.roof, 1, h.yaw);
    art.box(h.x, h.y + h.h + 0.52, h.z, h.w * 0.72, 0.34, h.d * 0.75, h.roof, 0.92, h.yaw);
    art.box(h.x, h.y + h.h + 0.78, h.z, h.w * 0.36, 0.24, h.d * 0.4, h.roof, 0.85, h.yaw);
    art.box(h.x - 0.38, h.y + h.h * 0.56, h.z + h.d / 2 + 0.04, 0.36, 0.44, 0.06, '#39464c', 1, h.yaw);
    art.box(h.x + 0.38, h.y + h.h * 0.56, h.z + h.d / 2 + 0.04, 0.36, 0.44, 0.06, '#39464c', 1, h.yaw);
  }

  for (const [bx, by, bz, r, col] of [
    [5.2, 0.6, -15.3, 0.75, '#4d9b52'],
    [12.3, 0.65, -14.9, 0.85, '#68b454'],
    [6.5, 2.25, -16.8, 0.7, '#3f8a4c'],
    [11.5, 2.15, -16.9, 0.8, '#5ca84f'],
  ]) {
    art.rock(bx, by, bz, r, r * 0.75, r, col, bx);
  }
}

function buildPorchBackdrop() {
  const art = new Builder();

  // Coastal rock foundation beneath the lighthouse & porch.
  art.rock(-4.3, -1.0, -1.6, 3.0, 1.7, 2.8, '#b86d42', 0.3);
  art.rock(-2.2, -1.3, -2.5, 2.1, 1.2, 1.9, '#c77a4d', 1.1);

  // Red-and-white striped lighthouse tower on the left.
  const bands = 5;
  const bottom = -0.1;
  const top = 8.4;
  for (let i = 0; i < bands; i += 1) {
    const y0 = bottom + ((top - bottom) * i) / bands;
    const y1 = bottom + ((top - bottom) * (i + 1)) / bands;
    const r0 = 1.82 - (0.46 * i) / bands;
    const r1 = 1.82 - (0.46 * (i + 1)) / bands;
    art.beam([-4.25, y0, -1.45], [-4.25, y1, -1.45], r0, r1, i % 2 === 0 ? '#d14338' : '#f2ead9', 10);
  }

  // Timber porch roof post & overhead beam on the left (framing the jukebox porch).
  art.box(-1.55, 2.9, -1.85, 0.28, 5.8, 0.28, '#8a5532');
  art.box(-2.85, 5.55, -1.85, 3.2, 0.34, 0.38, '#7a4929');

  // Porch deck planks & stone/timber steps.
  art.box(0.0, -0.14, 0.2, 9.8, 0.28, 5.4, '#ae703f');
  for (let i = 0; i < 10; i += 1) {
    const z = -1.9 + i * 0.44;
    art.box(0.0, 0.02, z, 9.2, 0.06, 0.38, i % 2 ? '#bc7f4c' : '#ac6e3e');
  }

  // Porch railing along the back-left & back-right cliff overlook.
  for (let x = -2.6; x <= 3.6; x += 0.85) {
    art.beam([x, 0.0, -2.15], [x, 1.28, -2.15], 0.065, 0.065, '#86522f', 6);
  }
  art.box(0.5, 1.26, -2.15, 6.6, 0.12, 0.15, '#9d643b');
  art.box(0.5, 0.62, -2.15, 6.6, 0.08, 0.1, '#8c5733');

  // Sturdy wooden jukebox pedestal behind the foreground jar table.
  art.box(-0.32, PEDESTAL_TOP / 2, -0.78, 1.32, PEDESTAL_TOP, 1.06, '#9c6439');
  art.box(-0.32, PEDESTAL_TOP - 0.06, -0.78, 1.48, 0.14, 1.2, '#b67844');

  // Foreground wooden table for the two glass jars.
  for (let i = 0; i < 4; i += 1) {
    const pz = 0.05 + i * 0.45;
    const shade = 0.95 + (i % 2) * 0.06;
    art.box(0.14, TABLE_Y - 0.07, pz, 3.85, 0.14, 0.4, '#bd7e48', shade);
  }
  art.box(0.14, TABLE_Y - 0.24, 0.72, 3.4, 0.18, 1.5, '#925a33');
  for (const lx of [-1.42, 1.7]) {
    for (const lz of [0.15, 1.32]) {
      art.box(lx, (TABLE_Y - 0.26) / 2, lz, 0.22, TABLE_Y - 0.26, 0.22, '#84502d');
    }
  }

  addDistantIsland(art);

  const geometry = art.finish();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new Mesh(geometry, material);
}

function buildJukebox() {
  const group = new Group();
  group.position.set(-0.32, PEDESTAL_TOP, -0.78);
  group.rotation.y = 0.08;

  const walnutMat = new MeshLambertMaterial({ color: '#7b4626', flatShading: true });
  const oakMat = new MeshLambertMaterial({ color: '#c48348', flatShading: true });
  const brassMat = new MeshLambertMaterial({ color: '#ddb054', flatShading: true });
  const grilleBackMat = new MeshLambertMaterial({ color: '#4d2b17', flatShading: true });
  const domeMat = new MeshLambertMaterial({
    color: '#ffe596',
    emissive: '#f0a22e',
    emissiveIntensity: 0.7,
    flatShading: true,
  });

  // Base plinth & cabinet body.
  const base = new Mesh(new BoxGeometry(1.24, 0.14, 0.82), walnutMat);
  base.position.set(0, 0.07, 0);
  const body = new Mesh(new BoxGeometry(1.14, 1.12, 0.72), walnutMat);
  body.position.set(0, 0.68, 0);

  // Classic arched top hood.
  const archOuter = new Mesh(new CylinderGeometry(0.57, 0.57, 0.72, 16, 1, false, 0, Math.PI), walnutMat);
  archOuter.rotation.z = Math.PI / 2;
  archOuter.rotation.y = Math.PI / 2;
  archOuter.position.set(0, 1.24, 0);

  // Warm oak front frame pillars + arched rim.
  for (const sx of [-0.46, 0.46]) {
    const pillar = new Mesh(new BoxGeometry(0.18, 1.12, 0.1), oakMat);
    pillar.position.set(sx, 0.68, 0.35);
    group.add(pillar);
  }
  const archRim = new Mesh(new TorusGeometry(0.46, 0.09, 8, 18, Math.PI), oakMat);
  archRim.position.set(0, 1.22, 0.35);

  // Glowing warm dome window inside the arch.
  const dome = new Mesh(new CylinderGeometry(0.37, 0.37, 0.1, 16, 1, false, 0, Math.PI), domeMat);
  dome.rotation.z = Math.PI / 2;
  dome.rotation.y = Math.PI / 2;
  dome.position.set(0, 1.22, 0.34);

  // Brass selector strip & horizontal bars below the dome.
  const strip = new Mesh(new BoxGeometry(0.76, 0.22, 0.08), brassMat);
  strip.position.set(0, 1.0, 0.36);
  for (const sy of [0.95, 1.05]) {
    const bar = new Mesh(new BoxGeometry(0.68, 0.035, 0.1), walnutMat);
    bar.position.set(0, sy, 0.37);
    group.add(bar);
  }

  // Speaker grille with cross-hatched brass lattice.
  const grilleBack = new Mesh(new BoxGeometry(0.66, 0.64, 0.06), grilleBackMat);
  grilleBack.position.set(0, 0.5, 0.35);
  const grilleFrame = new Mesh(new BoxGeometry(0.74, 0.72, 0.04), brassMat);
  grilleFrame.position.set(0, 0.5, 0.33);
  for (const offset of [-0.16, 0, 0.16]) {
    const diagA = new Mesh(new BoxGeometry(0.035, 0.62, 0.04), brassMat);
    diagA.position.set(offset, 0.5, 0.38);
    diagA.rotation.z = 0.55;
    const diagB = new Mesh(new BoxGeometry(0.035, 0.62, 0.04), brassMat);
    diagB.position.set(offset, 0.5, 0.38);
    diagB.rotation.z = -0.55;
    group.add(diagA, diagB);
  }

  // Brass coin outlet nozzle mounted on the pedestal front below the jukebox.
  const outlet = new Mesh(new CylinderGeometry(0.18, 0.18, 0.24, 12), brassMat);
  outlet.rotation.x = Math.PI / 2;
  outlet.position.set(0.18, -0.18, 0.52);

  group.add(base, body, archOuter, archRim, dome, strip, grilleFrame, grilleBack, outlet);
  return { group, domeMat };
}

function buildFloatingNotes() {
  const container = new Group();
  const noteMat = new MeshLambertMaterial({ color: '#7a4026', flatShading: true });
  const accentMat = new MeshLambertMaterial({ color: '#d8964e', flatShading: true });

  function singleNote() {
    const g = new Group();
    const head = new Mesh(new SphereGeometry(0.11, 10, 8), noteMat);
    head.scale.set(1.25, 0.9, 0.65);
    const stem = new Mesh(new BoxGeometry(0.05, 0.42, 0.05), noteMat);
    stem.position.set(0.09, 0.2, 0);
    const flag = new Mesh(new BoxGeometry(0.18, 0.08, 0.05), accentMat);
    flag.position.set(0.16, 0.36, 0);
    flag.rotation.z = -0.45;
    g.add(head, stem, flag);
    return g;
  }

  function doubleNote() {
    const g = new Group();
    for (const sx of [-0.15, 0.15]) {
      const head = new Mesh(new SphereGeometry(0.1, 10, 8), noteMat);
      head.scale.set(1.2, 0.85, 0.65);
      head.position.set(sx, 0, 0);
      const stem = new Mesh(new BoxGeometry(0.048, 0.4, 0.048), noteMat);
      stem.position.set(sx + 0.08, 0.19, 0);
      g.add(head, stem);
    }
    const beam = new Mesh(new BoxGeometry(0.36, 0.09, 0.055), accentMat);
    beam.position.set(0.08, 0.38, 0);
    beam.rotation.z = 0.14;
    g.add(beam);
    return g;
  }

  const specs = [
    { mesh: singleNote(), base: new Vector3(-0.08, 4.18, -0.72), phase: 0, rot: -0.14 },
    { mesh: singleNote(), base: new Vector3(0.38, 4.46, -0.75), phase: 1.7, rot: 0.18 },
    { mesh: doubleNote(), base: new Vector3(0.68, 3.96, -0.68), phase: 3.1, rot: -0.08 },
  ];

  for (const s of specs) {
    s.mesh.position.copy(s.base);
    s.mesh.rotation.z = s.rot;
    container.add(s.mesh);
  }

  return { container, specs };
}

function buildGlassJar(x, z, labelText) {
  const group = new Group();
  group.position.set(x, TABLE_Y, z);

  const glassMat = new MeshPhongMaterial({
    color: '#dff6ff',
    emissive: '#1e4252',
    emissiveIntensity: 0.18,
    shininess: 95,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const rimMat = new MeshPhongMaterial({
    color: '#eefaff',
    shininess: 110,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  // Main glass cylinder body + thick base + narrowed neck + threaded rim.
  const body = new Mesh(new CylinderGeometry(0.45, 0.44, 0.84, 18, 1, true), glassMat);
  body.position.set(0, 0.45, 0);
  const base = new Mesh(new CylinderGeometry(0.44, 0.42, 0.06, 18), rimMat);
  base.position.set(0, 0.03, 0);
  const shoulder = new Mesh(new CylinderGeometry(0.35, 0.45, 0.11, 18, 1, true), glassMat);
  shoulder.position.set(0, 0.92, 0);
  const neck = new Mesh(new CylinderGeometry(0.34, 0.35, 0.14, 18, 1, true), rimMat);
  neck.position.set(0, 1.03, 0);
  const lipTop = new Mesh(new TorusGeometry(0.345, 0.026, 8, 20), rimMat);
  lipTop.rotation.x = Math.PI / 2;
  lipTop.position.set(0, 1.09, 0);
  const lipMid = new Mesh(new TorusGeometry(0.35, 0.018, 8, 20), rimMat);
  lipMid.rotation.x = Math.PI / 2;
  lipMid.position.set(0, 1.02, 0);

  // Crisp 3D label plaque positioned clearly in front of each jar.
  const labelTex = makeJarLabelTexture(labelText);
  const labelMat = new MeshBasicMaterial({ map: labelTex, transparent: true });
  const labelMesh = new Mesh(new PlaneGeometry(0.98, 0.3), labelMat);
  labelMesh.position.set(x < 0 ? -0.18 : 0.18, 0.48, 0.56);
  labelMesh.rotation.y = x < 0 ? 0.12 : -0.12;

  group.add(body, base, shoulder, neck, lipTop, lipMid, labelMesh);
  return { group, labelTex };
}

function buildChuteAndPaths(artistJarPos, platformJarPos) {
  const group = new Group();

  // Shared entry spout from the jukebox pedestal into the Y-junction.
  const origin = new Vector3(-0.1, PEDESTAL_TOP - 0.16, -0.22);
  const hub = new Vector3(0.05, 1.88, 0.22);
  const artistExit = new Vector3(artistJarPos.x + 0.06, TABLE_Y + 1.15, artistJarPos.z - 0.04);
  const platformExit = new Vector3(platformJarPos.x - 0.05, TABLE_Y + 1.15, platformJarPos.z - 0.04);

  const trunkCurve = new CatmullRomCurve3([
    origin,
    new Vector3(-0.02, 1.9, 0.02),
    hub,
  ]);
  const artistBranch = new CatmullRomCurve3([
    hub,
    new Vector3(-0.38, 1.86, 0.48),
    artistExit,
  ]);
  const platformBranch = new CatmullRomCurve3([
    hub,
    new Vector3(0.56, 1.84, 0.44),
    platformExit,
  ]);

  const chuteMat = new MeshPhongMaterial({
    color: '#e5f8ff',
    emissive: '#1f4454',
    emissiveIntensity: 0.16,
    shininess: 95,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const collarMat = new MeshPhongMaterial({
    color: '#f2fcff',
    shininess: 110,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const trunkMesh = new Mesh(new TubeGeometry(trunkCurve, 12, 0.16, 12, false), chuteMat);
  const artistMesh = new Mesh(new TubeGeometry(artistBranch, 16, 0.16, 12, false), chuteMat);
  const platformMesh = new Mesh(new TubeGeometry(platformBranch, 16, 0.145, 12, false), chuteMat);

  // Junction hub & open cuff rings so the Y-chute silhouette reads cleanly.
  const hubBulb = new Mesh(new SphereGeometry(0.18, 12, 10), collarMat);
  hubBulb.position.copy(hub);

  const addRing = (pos, tangent) => {
    const ring = new Mesh(new TorusGeometry(0.16, 0.018, 8, 18), collarMat);
    ring.position.copy(pos);
    ring.lookAt(pos.clone().add(tangent));
    group.add(ring);
  };
  addRing(artistExit, artistBranch.getTangent(1));
  addRing(platformExit, platformBranch.getTangent(1));

  group.add(trunkMesh, artistMesh, platformMesh, hubBulb);

  return {
    group,
    origin,
    hub,
    artistExit,
    platformExit,
  };
}

function buildCoinPool(chute, artistJarPos, platformJarPos) {
  const coinGeom = new CylinderGeometry(0.145, 0.145, 0.042, 16);
  const innerGeom = new CylinderGeometry(0.105, 0.105, 0.048, 14);
  const goldMat = new MeshLambertMaterial({
    color: '#f6c945',
    emissive: '#6e4708',
    emissiveIntensity: 0.45,
    flatShading: true,
  });
  const rimGoldMat = new MeshLambertMaterial({
    color: '#d9961e',
    emissive: '#593605',
    emissiveIntensity: 0.35,
    flatShading: true,
  });

  // Pre-computed natural resting positions for 9 Artist coins & 1 Platform coin inside the jars.
  const artistRestOffsets = [
    [-0.14, 0.08, 0.08, 0.05, 0.0, 0.06],
    [0.14, 0.08, 0.05, -0.04, 0.4, -0.08],
    [0.0, 0.08, -0.14, 0.06, 0.8, 0.04],
    [-0.12, 0.15, -0.04, -0.12, 0.2, 0.18],
    [0.11, 0.15, 0.12, 0.14, 0.6, -0.15],
    [-0.02, 0.21, 0.04, 0.08, 1.0, 0.1],
    [-0.17, 0.27, 0.08, 0.24, 0.3, 0.65],
    [0.14, 0.27, -0.08, -0.22, 0.9, -0.58],
    [0.02, 0.34, 0.11, 0.38, 0.5, 0.32],
  ];

  const platformRestOffset = [0.02, 0.08, 0.03, 0.03, 0.2, -0.04];

  const group = new Group();
  const coins = [];
  let artistIdx = 0;

  // 10 total coins: coin #4 (middle of drop) routes to Platform (10%), other 9 to Artist (90%).
  for (let i = 0; i < PAYOUT.total; i += 1) {
    const target = i === 4 ? 'platform' : 'artist';
    const jarPos = target === 'artist' ? artistJarPos : platformJarPos;
    const offset = target === 'artist' ? artistRestOffsets[artistIdx++] : platformRestOffset;
    const restPos = new Vector3(jarPos.x + offset[0], TABLE_Y + offset[1], jarPos.z + offset[2]);
    const exitPos = target === 'artist' ? chute.artistExit : chute.platformExit;
    const midBranch = new Vector3().lerpVectors(chute.hub, exitPos, 0.5);
    const jarMouth = new Vector3(jarPos.x, TABLE_Y + 0.96, jarPos.z);

    const path = new CatmullRomCurve3([
      chute.origin,
      chute.hub,
      midBranch,
      exitPos,
      jarMouth,
      restPos,
    ]);

    const mesh = new Group();
    const outer = new Mesh(coinGeom, goldMat);
    const inner = new Mesh(innerGeom, rimGoldMat);
    mesh.add(outer, inner);
    mesh.visible = false;
    group.add(mesh);

    coins.push({
      mesh,
      target,
      path,
      restPos,
      restRot: [offset[3], offset[4], offset[5]],
      startDelay: i * COIN_STAGGER,
      landed: false,
    });
  }

  return { group, coins };
}

function createScopedStyles() {
  const style = document.createElement('style');
  style.textContent = `
    .ex-music-shell {
      position: absolute;
      inset: 0;
      z-index: 7;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: max(12px, env(safe-area-inset-top)) clamp(12px, 3vw, 28px) calc(max(12px, env(safe-area-inset-bottom)) + 64px);
      gap: 10px;
    }
    .ex-music-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 10px;
    }
    .ex-badge {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      padding: 6px 12px;
      border-radius: 8px;
      background: #e9c999f0;
      border: 1.5px solid #7e522f;
      color: #2c1c10;
      font: 700 12px/1.2 var(--mono);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      box-shadow: 0 2px 10px rgba(28, 48, 42, 0.16);
    }
    .ex-status {
      pointer-events: auto;
      padding: 7px 14px;
      border-radius: 20px;
      background: #faf7eff2;
      border: 1.5px solid #1c302a30;
      color: var(--ink);
      font-size: 14px;
      font-weight: 600;
      box-shadow: 0 3px 12px rgba(28, 48, 42, 0.16);
      max-width: min(48ch, 100%);
    }
    .ex-status:empty {
      padding: 0;
      border: 0;
      box-shadow: none;
      background: transparent;
    }
    .ex-status[data-state="paid"] {
      border-color: #c88e1d;
      color: #4f3406;
    }
    .ex-music-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ex-link-button {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 10px 16px;
      border-radius: 22px;
      background: #faf7efee;
      border: 1px solid var(--ink);
      color: var(--ink);
      font-weight: 600;
      text-decoration: none;
    }
    .ex-link-button:hover {
      background: #ebe6cd;
    }
    @media (min-width: 780px) {
      .ex-music-shell {
        padding-bottom: max(12px, env(safe-area-inset-bottom));
      }
      .ex-music-controls {
        padding-right: 168px;
      }
    }
  `;
  return style;
}

/**
 * Lighthouse Cape Exhibit 2: DIndieMusicStreaming.
 * Local simulated ERC20 payout split: 90% to Artist, 10% to Platform.
 */
export function createMusicExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const scene = new Scene();
  const skyTexture = makeSkyTexture();
  scene.background = skyTexture;

  // Sunlit coastal lighting balanced cleanly for ACESFilmicToneMapping.
  scene.add(new HemisphereLight('#d8f0ff', '#b97b4c', 1.2));
  const sun = new DirectionalLight('#ffedd0', 2.1);
  sun.position.set(-7, 13, 10);
  scene.add(sun);

  const jukeboxLight = new PointLight('#ffc46b', 3.4, 5.5);
  jukeboxLight.position.set(-0.2, PEDESTAL_TOP + 1.25, 0.15);
  scene.add(jukeboxLight);

  // Turquoise sea plane stretching to the horizon.
  const seaMat = new MeshLambertMaterial({ color: '#2cb9ca', flatShading: true });
  const seaMesh = new Mesh(new PlaneGeometry(120, 90), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -1.8, -32);
  scene.add(seaMesh);

  const shimmerGroup = new Group();
  const shimmerMat = new MeshBasicMaterial({ color: '#7be7ee', transparent: true, opacity: 0.42 });
  const shimmerBars = [
    [-2.2, -6.5, 4.4],
    [3.4, -8.8, 5.2],
    [-0.8, -11.6, 3.8],
    [2.4, -13.4, 4.0],
  ].map(([x, z, w]) => {
    const bar = new Mesh(new PlaneGeometry(w, 0.22), shimmerMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(x, -1.76, z);
    shimmerGroup.add(bar);
    return { bar, baseX: x };
  });
  scene.add(shimmerGroup);

  const backdrop = buildPorchBackdrop();
  const jukebox = buildJukebox();
  const notes = buildFloatingNotes();

  const artistJarPos = new Vector3(-0.78, TABLE_Y, 0.72);
  const platformJarPos = new Vector3(1.06, TABLE_Y, 0.62);
  const artistJar = buildGlassJar(artistJarPos.x, artistJarPos.z, `Artist ${PAYOUT.artistPct}%`);
  const platformJar = buildGlassJar(platformJarPos.x, platformJarPos.z, `Platform ${PAYOUT.platformPct}%`);
  const chute = buildChuteAndPaths(artistJarPos, platformJarPos);
  const coinPool = buildCoinPool(chute, artistJarPos, platformJarPos);

  scene.add(
    backdrop,
    jukebox.group,
    notes.container,
    artistJar.group,
    platformJar.group,
    chute.group,
    coinPool.group,
  );

  let active = false;
  let paid = false;
  let paying = false;
  let artistTokens = 0;
  let platformTokens = 0;
  let payElapsed = 0;

  let mountedContainer = null;
  let statusEl = null;
  let payButton = null;
  const cleanups = [];

  function syncHud() {
    if (payButton) {
      payButton.textContent = paid ? 'Replay' : `Pay ${PAYOUT.total} tokens`;
      payButton.setAttribute('aria-disabled', paying ? 'true' : 'false');
    }
    if (statusEl) {
      if (paid) {
        statusEl.textContent = PAID_MESSAGE;
        statusEl.dataset.state = 'paid';
      } else if (paying) {
        statusEl.textContent = `Splitting ${PAYOUT.total} tokens…`;
        statusEl.dataset.state = 'paying';
      } else {
        statusEl.textContent = '';
        statusEl.dataset.state = '';
      }
    }
  }

  function resetCoins() {
    paid = false;
    paying = false;
    artistTokens = 0;
    platformTokens = 0;
    payElapsed = 0;
    for (const coin of coinPool.coins) {
      coin.landed = false;
      coin.mesh.visible = false;
    }
    for (const spec of notes.specs) {
      spec.mesh.position.copy(spec.base);
      spec.mesh.rotation.z = spec.rot;
    }
    jukebox.domeMat.emissiveIntensity = 0.7;
    jukeboxLight.intensity = 3.4;
    syncHud();
  }

  function settleAllImmediately() {
    for (const coin of coinPool.coins) {
      coin.landed = true;
      coin.mesh.visible = true;
      coin.mesh.position.copy(coin.restPos);
      coin.mesh.rotation.set(coin.restRot[0], coin.restRot[1], coin.restRot[2]);
    }
    artistTokens = PAYOUT.artist;
    platformTokens = PAYOUT.platform;
    paying = false;
    paid = true;
    jukebox.domeMat.emissiveIntensity = 0.95;
    jukeboxLight.intensity = 4.4;
    syncHud();
  }

  function handlePay() {
    // Ignore repeat taps mid-drop.
    if (paying) return;

    if (reducedMotion) {
      resetCoins();
      settleAllImmediately();
      return;
    }

    resetCoins();
    paying = true;
    payElapsed = 0;
    syncHud();
  }

  function mount(container) {
    unmount();
    mountedContainer = container;

    const style = createScopedStyles();
    const shell = document.createElement('div');
    shell.className = 'ex-music-shell';

    const top = document.createElement('div');
    top.className = 'ex-music-top';

    const badge = document.createElement('span');
    badge.className = 'ex-badge';
    badge.textContent = 'Simulated contract';

    statusEl = document.createElement('p');
    statusEl.id = 'music-status';
    statusEl.className = 'ex-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');

    top.append(badge, statusEl);

    const controls = document.createElement('div');
    controls.className = 'ex-music-controls';

    const makeButton = (id, label, className, handler) => {
      const btn = document.createElement('button');
      btn.id = id;
      btn.type = 'button';
      btn.className = className;
      btn.textContent = label;
      btn.addEventListener('click', handler);
      cleanups.push(() => btn.removeEventListener('click', handler));
      return btn;
    };

    payButton = makeButton('music-pay', `Pay ${PAYOUT.total} tokens`, 'hud-button', handlePay);

    const sourceLink = document.createElement('a');
    sourceLink.id = 'music-source';
    sourceLink.className = 'ex-link-button';
    sourceLink.href = SOURCE_URL;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View source ↗';

    const btnExplore = makeButton(
      'music-explore',
      'Explore the project',
      'hud-button quiet',
      () => onOpenProject?.('dindie-music'),
    );

    controls.append(payButton, sourceLink, btnExplore);
    shell.append(top, controls);
    container.replaceChildren(style, shell);
    syncHud();
  }

  function unmount() {
    while (cleanups.length) cleanups.pop()();
    if (mountedContainer) {
      mountedContainer.replaceChildren();
      mountedContainer = null;
    }
    statusEl = null;
    payButton = null;
  }

  return {
    id: 'music-stream',
    projectId: 'dindie-music',
    scene,
    mount,
    unmount,
    enter() {
      active = true;
      resetCoins();
    },
    exit() {
      active = false;
      paying = false;
    },
    update(dt, clock) {
      if (!active) return;

      if (!reducedMotion) {
        shimmerBars.forEach(({ bar, baseX }, i) => {
          bar.position.x = baseX + Math.sin(clock * 0.7 + i * 1.4) * 0.35;
        });

        // Floating musical notes animate lively while paying or paid, calm drift when idle.
        const energy = paying ? 1.45 : paid ? 1.0 : 0.35;
        for (const spec of notes.specs) {
          const wave = Math.sin(clock * (2.4 * energy) + spec.phase);
          spec.mesh.position.y = spec.base.y + wave * (0.12 * energy);
          spec.mesh.position.x = spec.base.x + Math.cos(clock * 1.6 + spec.phase) * (0.04 * energy);
          spec.mesh.rotation.z = spec.rot + Math.sin(clock * 2.8 + spec.phase) * (0.12 * energy);
        }

        const glowBase = paying ? 1.05 : paid ? 0.9 : 0.7;
        jukebox.domeMat.emissiveIntensity = glowBase + Math.sin(clock * 4.2) * (paying ? 0.18 : 0.06);
        jukeboxLight.intensity = (paying ? 4.8 : paid ? 4.2 : 3.4) + Math.sin(clock * 4.2) * 0.35;
      }

      if (!paying) return;

      payElapsed += dt;
      let landedCount = 0;

      for (const coin of coinPool.coins) {
        const local = payElapsed - coin.startDelay;
        if (local <= 0) {
          coin.mesh.visible = false;
          continue;
        }
        coin.mesh.visible = true;
        const rawT = Math.min(1, local / COIN_TRAVEL);
        if (rawT >= 1) {
          if (!coin.landed) {
            coin.landed = true;
            if (coin.target === 'artist') artistTokens += 1;
            else platformTokens += 1;
          }
          coin.mesh.position.copy(coin.restPos);
          coin.mesh.rotation.set(coin.restRot[0], coin.restRot[1], coin.restRot[2]);
          landedCount += 1;
        } else {
          // Gravity-weighted glide along the Y-chute spline.
          const eased = rawT * rawT * (3 - 2 * rawT);
          const pos = coin.path.getPointAt(eased);
          coin.mesh.position.copy(pos);
          coin.mesh.rotation.set(Math.PI / 2 + rawT * 3.5, rawT * 5.2, 0.35);
        }
      }

      if (landedCount === coinPool.coins.length) {
        paying = false;
        paid = true;
        artistTokens = PAYOUT.artist;
        platformTokens = PAYOUT.platform;
        syncHud();
      }
    },
    render(renderer, camera) {
      const portrait = camera.aspect < 1;
      const targetFov = portrait ? 56 : 45;
      if (camera.fov !== targetFov) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      if (portrait) {
        camera.position.set(0.28, 4.35, 7.85);
        camera.lookAt(0.05, 2.22, -0.1);
      } else {
        camera.position.set(0.32, 3.8, 5.95);
        camera.lookAt(0.05, 2.22, -0.1);
      }
      renderer.render(scene, camera);
    },
    snapshot() {
      return {
        paid,
        paying,
        artistTokens,
        platformTokens,
      };
    },
    dispose() {
      active = false;
      paying = false;
      unmount();
      skyTexture.dispose();
      artistJar.labelTex.dispose();
      platformJar.labelTex.dispose();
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
    },
  };
}
