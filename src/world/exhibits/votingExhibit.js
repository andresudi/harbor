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
  PlaneGeometry,
  PointLight,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { castVote, createVoteState, resetVote } from '../../game/contracts.js';
import { Builder } from '../island/primitives.js';

const SOURCE_URL = 'https://github.com/andresudi/Voting-Smart-Contract';
const TABLE_Y = 1.45;
const SLOT_REST_Y = 1.18;
const DROP_START_Y = 2.38;
const DROP_DURATION = 0.52;
const SHAKE_DURATION = 0.38;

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

function addDistantIsland(art) {
  // Terraced terracotta cliff across the bay (back-right), matching the concept backdrop.
  art.rock(8.2, -0.55, -16.2, 4.6, 1.9, 3.6, '#c96f41', 0.25);
  art.rock(11.4, -0.85, -15.4, 3.2, 1.6, 2.8, '#d5814f', 1.1);
  art.rock(5.5, -1.25, -14.8, 1.9, 1.1, 1.8, '#bd6439', 0.7);
  art.rock(1.9, -1.55, -12.6, 0.9, 0.55, 0.85, '#b86238', 0.4);

  // Carved cliff steps descending to a miniature wooden pier.
  for (let i = 0; i < 6; i += 1) {
    art.box(8.8 + i * 0.14, -1.42 + i * 0.24, -13.4 - i * 0.25, 1.35, 0.22, 0.36, '#d98c5c', 0.95);
  }
  art.box(10.8, -1.48, -12.2, 2.8, 0.14, 0.75, '#a66c3e');
  for (const px of [9.7, 10.8, 11.9]) {
    art.beam([px, -2.1, -12.5], [px, -1.25, -12.5], 0.08, 0.08, '#7c4d2c', 5);
    art.beam([px, -2.1, -11.9], [px, -1.25, -11.9], 0.08, 0.08, '#7c4d2c', 5);
  }

  // Colorful terraced village houses perched on the cliff.
  const houses = [
    { x: 6.1, y: 0.75, z: -15.6, w: 2.0, h: 1.85, d: 1.7, wall: '#2a9c8f', roof: '#c4583b', yaw: 0.15 },
    { x: 8.3, y: 0.7, z: -15.1, w: 2.1, h: 2.05, d: 1.8, wall: '#e4b44c', roof: '#45617d', yaw: -0.05 },
    { x: 10.9, y: 0.65, z: -15.5, w: 1.9, h: 1.7, d: 1.7, wall: '#7f6496', roof: '#46516b', yaw: -0.18 },
    { x: 7.4, y: 2.35, z: -17.0, w: 1.85, h: 1.8, d: 1.6, wall: '#2f968e', roof: '#c95c3f', yaw: 0.08 },
    { x: 9.6, y: 2.65, z: -17.3, w: 2.0, h: 2.1, d: 1.65, wall: '#df6952', roof: '#8c4935', yaw: -0.08 },
  ];
  for (const h of houses) {
    art.box(h.x, h.y + h.h / 2, h.z, h.w, h.h, h.d, h.wall, 1, h.yaw);
    // Pitched roof built as stacked stepped ridges for crisp low-poly silhouette.
    art.box(h.x, h.y + h.h + 0.2, h.z, h.w + 0.25, 0.4, h.d + 0.2, h.roof, 1, h.yaw);
    art.box(h.x, h.y + h.h + 0.52, h.z, h.w * 0.72, 0.34, h.d * 0.75, h.roof, 0.92, h.yaw);
    art.box(h.x, h.y + h.h + 0.78, h.z, h.w * 0.36, 0.24, h.d * 0.4, h.roof, 0.85, h.yaw);
    // Warm recessed front windows.
    art.box(h.x - 0.38, h.y + h.h * 0.56, h.z + h.d / 2 + 0.04, 0.36, 0.44, 0.06, '#39464c', 1, h.yaw);
    art.box(h.x + 0.38, h.y + h.h * 0.56, h.z + h.d / 2 + 0.04, 0.36, 0.44, 0.06, '#39464c', 1, h.yaw);
  }

  // Green coastal foliage tufts.
  for (const [bx, by, bz, r, col] of [
    [5.0, 0.6, -15.3, 0.75, '#4d9b52'],
    [12.1, 0.65, -14.9, 0.85, '#68b454'],
    [6.3, 2.25, -16.8, 0.7, '#3f8a4c'],
    [11.3, 2.15, -16.9, 0.8, '#5ca84f'],
  ]) {
    art.rock(bx, by, bz, r, r * 0.75, r, col, bx);
  }
}

function buildCapeBackdrop() {
  const art = new Builder();

  // Coastal cliff base under the lighthouse & deck.
  art.rock(-4.3, -1.0, -1.6, 3.0, 1.7, 2.8, '#b86d42', 0.3);
  art.rock(-2.4, -1.25, -2.5, 2.0, 1.3, 1.9, '#c77a4d', 1.1);
  art.rock(-1.2, -1.5, -1.1, 1.7, 0.95, 1.5, '#b0643b', 0.6);

  // Red-and-white striped lighthouse tower on the left.
  const bands = 5;
  const bottom = -0.1;
  const top = 8.4;
  for (let i = 0; i < bands; i += 1) {
    const y0 = bottom + ((top - bottom) * i) / bands;
    const y1 = bottom + ((top - bottom) * (i + 1)) / bands;
    const r0 = 1.85 - (0.48 * i) / bands;
    const r1 = 1.85 - (0.48 * (i + 1)) / bands;
    art.beam([-4.15, y0, -1.45], [-4.15, y1, -1.45], r0, r1, i % 2 === 0 ? '#d14338' : '#f2ead9', 10);
  }
  // Small timber doorway on the lower lighthouse base.
  art.box(-2.55, 0.68, -0.78, 0.24, 1.15, 0.72, '#8b5734', 1, -0.45);
  art.box(-2.48, 0.65, -0.74, 0.14, 0.95, 0.48, '#b57b4a', 1, -0.45);

  // Porch floor & coastal deck planks.
  art.box(0.0, -0.12, 0.3, 9.6, 0.24, 5.2, '#b07242');
  for (let i = 0; i < 9; i += 1) {
    const z = -1.75 + i * 0.48;
    art.box(0.2, 0.02, z, 8.8, 0.06, 0.42, i % 2 ? '#ba7d4b' : '#ad7040');
  }

  // Timber cape railing along the back-right edge overlooking the water.
  art.beam([-2.2, 0.0, -1.75], [-2.2, 1.25, -1.75], 0.08, 0.08, '#875330', 6);
  for (let x = -1.2; x <= 3.6; x += 1.2) {
    art.beam([x, 0.0, -1.75], [x, 1.25, -1.75], 0.075, 0.075, '#875330', 6);
  }
  art.box(0.7, 1.22, -1.75, 6.2, 0.12, 0.14, '#9c633b');
  art.box(0.7, 0.65, -1.75, 6.2, 0.08, 0.1, '#8c5733');

  // Foreground wooden cape table (4 chunky planks + apron + legs).
  const planks = 4;
  for (let i = 0; i < planks; i += 1) {
    const pz = -0.58 + i * 0.56;
    const shade = 0.95 + (i % 2) * 0.06;
    art.box(0.18, TABLE_Y - 0.08, pz, 4.15, 0.16, 0.5, '#ba7b46', shade);
  }
  art.box(0.18, TABLE_Y - 0.26, 0.26, 3.65, 0.2, 1.85, '#925b34');
  for (const lx of [-1.52, 1.88]) {
    for (const lz of [-0.52, 1.02]) {
      art.box(lx, (TABLE_Y - 0.3) / 2, lz, 0.24, TABLE_Y - 0.3, 0.24, '#88532f');
    }
  }

  addDistantIsland(art);

  const geometry = art.finish();
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new Mesh(geometry, material);
}

function drawTallyCanvas(canvas, voteState) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // Warm light wood / parchment face.
  ctx.fillStyle = '#f2e2c6';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal wood grain tint.
  ctx.fillStyle = 'rgba(148, 95, 51, 0.06)';
  for (let y = 18; y < h; y += 34) {
    ctx.fillRect(0, y, w, 10);
  }

  // Inner inset border.
  ctx.strokeStyle = '#c59d6c';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Header label.
  ctx.fillStyle = '#6c4d32';
  ctx.font = '700 26px "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('LIVE TALLY', w / 2, 78);

  ctx.strokeStyle = '#c9a67a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(56, 102);
  ctx.lineTo(w - 56, 102);
  ctx.stroke();

  const rows = [
    { key: 'a', label: 'Option A', count: voteState.counts.a, y: 190 },
    { key: 'b', label: 'Option B', count: voteState.counts.b, y: 298 },
  ];

  for (const row of rows) {
    const picked = voteState.hasVoted && voteState.choice === row.key;
    if (picked) {
      ctx.fillStyle = 'rgba(38, 166, 91, 0.18)';
      ctx.beginPath();
      ctx.roundRect(42, row.y - 54, w - 84, 78, 14);
      ctx.fill();
      ctx.strokeStyle = '#26a65b';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.fillStyle = '#1c302a';
    ctx.font = '700 46px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${row.label}:`, 62, row.y);

    ctx.fillStyle = picked ? '#197a42' : '#1c302a';
    ctx.font = '800 54px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(row.count), w - 62, row.y + 2);
  }

  // Footer contract seal indicator.
  ctx.textAlign = 'center';
  if (voteState.blocked) {
    ctx.fillStyle = '#a73d25';
    ctx.beginPath();
    ctx.roundRect(48, 384, w - 96, 68, 14);
    ctx.fill();
    ctx.fillStyle = '#fff9f0';
    ctx.font = '700 27px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('2ND VOTE BLOCKED', w / 2, 428);
  } else if (voteState.hasVoted) {
    ctx.fillStyle = '#26a65b';
    ctx.beginPath();
    ctx.roundRect(48, 384, w - 96, 68, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 27px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('ADDRESS LOCKED', w / 2, 428);
  } else {
    ctx.fillStyle = '#6c4d32';
    ctx.font = '600 24px "SFMono-Regular", Consolas, monospace';
    ctx.fillText('1 VOTE PER ADDRESS', w / 2, 428);
  }
}

function buildBallotBox() {
  const group = new Group();
  group.position.set(-0.62, TABLE_Y, 0.34);
  group.rotation.y = 0.24;

  const woodMain = new MeshLambertMaterial({ color: '#b67640', flatShading: true });
  const woodDark = new MeshLambertMaterial({ color: '#8f5930', flatShading: true });
  const woodLid = new MeshLambertMaterial({ color: '#c8874c', flatShading: true });
  const slotMat = new MeshBasicMaterial({ color: '#261810' });

  // Lower base trim & main ballot box body.
  const base = new Mesh(new BoxGeometry(1.44, 0.12, 1.18), woodDark);
  base.position.set(0, 0.06, 0);
  const body = new Mesh(new BoxGeometry(1.36, 0.84, 1.1), woodMain);
  body.position.set(0, 0.52, 0);
  const lid = new Mesh(new BoxGeometry(1.5, 0.24, 1.24), woodLid);
  lid.position.set(0, 1.02, 0);
  const slotBorder = new Mesh(new BoxGeometry(0.76, 0.04, 0.2), woodDark);
  slotBorder.position.set(0, 1.14, 0);
  const slot = new Mesh(new BoxGeometry(0.66, 0.05, 0.12), slotMat);
  slot.position.set(0, 1.15, 0);

  // Subtle wooden corner edge strips for chunky craft detail.
  const trimGroup = new Group();
  for (const sx of [-0.67, 0.67]) {
    for (const sz of [-0.54, 0.54]) {
      const strip = new Mesh(new BoxGeometry(0.08, 0.86, 0.08), woodDark);
      strip.position.set(sx, 0.52, sz);
      trimGroup.add(strip);
    }
  }

  // Front hasp plate connecting lid to body.
  const haspMat = new MeshLambertMaterial({ color: '#78553a', flatShading: true });
  const hasp = new Mesh(new BoxGeometry(0.24, 0.34, 0.07), haspMat);
  hasp.position.set(0, 0.85, 0.58);

  // Padlock group (turns glowing emerald green once recorded; shakes if blocked).
  const padlockGroup = new Group();
  padlockGroup.position.set(0, 0.56, 0.63);

  const padlockMat = new MeshLambertMaterial({
    color: '#ad8d52',
    emissive: '#000000',
    emissiveIntensity: 0,
    flatShading: true,
  });
  const keyholeMat = new MeshBasicMaterial({ color: '#1a271f' });
  const haloMat = new MeshBasicMaterial({
    color: '#26a65b',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  const shackleArch = new Mesh(new TorusGeometry(0.11, 0.032, 8, 16, Math.PI), padlockMat);
  shackleArch.position.set(0, 0.21, 0);
  const shackleLeft = new Mesh(new CylinderGeometry(0.032, 0.032, 0.13, 8), padlockMat);
  shackleLeft.position.set(-0.11, 0.15, 0);
  const shackleRight = new Mesh(new CylinderGeometry(0.032, 0.032, 0.13, 8), padlockMat);
  shackleRight.position.set(0.11, 0.15, 0);

  const lockBody = new Mesh(new CylinderGeometry(0.22, 0.22, 0.14, 8), padlockMat);
  lockBody.rotation.x = Math.PI / 2;
  lockBody.rotation.y = Math.PI / 8;

  const lockRim = new Mesh(new CylinderGeometry(0.16, 0.16, 0.16, 8), padlockMat);
  lockRim.rotation.x = Math.PI / 2;
  lockRim.rotation.y = Math.PI / 8;

  const keyCircle = new Mesh(new CylinderGeometry(0.038, 0.038, 0.03, 10), keyholeMat);
  keyCircle.rotation.x = Math.PI / 2;
  keyCircle.position.set(0, 0.025, 0.082);
  const keySlot = new Mesh(new BoxGeometry(0.042, 0.095, 0.03), keyholeMat);
  keySlot.position.set(0, -0.03, 0.082);

  const halo = new Mesh(new CylinderGeometry(0.32, 0.32, 0.03, 16), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0, -0.04);
  halo.visible = false;

  padlockGroup.add(shackleArch, shackleLeft, shackleRight, lockBody, lockRim, keyCircle, keySlot, halo);

  // Wooden ballot token dropping into the top slot.
  const tokenGroup = new Group();
  tokenGroup.position.set(0, DROP_START_Y, 0);
  tokenGroup.visible = false;

  const tokenRimMat = new MeshLambertMaterial({ color: '#b87b42', flatShading: true });
  const tokenFaceMat = new MeshLambertMaterial({ color: '#df9f5d', flatShading: true });
  const tokenMarkMat = new MeshLambertMaterial({ color: '#8f5930', flatShading: true });

  const tokenDisc = new Mesh(new CylinderGeometry(0.26, 0.26, 0.075, 18), tokenRimMat);
  tokenDisc.rotation.x = Math.PI / 2;
  const tokenInner = new Mesh(new CylinderGeometry(0.2, 0.2, 0.082, 16), tokenFaceMat);
  tokenInner.rotation.x = Math.PI / 2;
  // Simple embossed checkmark-like slash on front face.
  const markA = new Mesh(new BoxGeometry(0.055, 0.18, 0.092), tokenMarkMat);
  markA.position.set(0.03, 0.01, 0);
  markA.rotation.z = -0.45;
  const markB = new Mesh(new BoxGeometry(0.055, 0.11, 0.092), tokenMarkMat);
  markB.position.set(-0.05, -0.03, 0);
  markB.rotation.z = 0.65;
  tokenGroup.add(tokenDisc, tokenInner, markA, markB);

  group.add(base, body, lid, slotBorder, slot, trimGroup, hasp, padlockGroup, tokenGroup);

  return {
    group,
    padlockGroup,
    padlockMat,
    haspMat,
    halo,
    haloMat,
    tokenGroup,
  };
}

function buildTallyBoard(initialState) {
  const group = new Group();
  group.position.set(1.16, TABLE_Y, -0.08);
  group.rotation.y = -0.18;

  const frameMat = new MeshLambertMaterial({ color: '#8d5832', flatShading: true });
  const footMat = new MeshLambertMaterial({ color: '#744626', flatShading: true });

  const frame = new Mesh(new BoxGeometry(1.34, 1.56, 0.11), frameMat);
  frame.position.set(0, 0.92, 0);
  const legLeft = new Mesh(new BoxGeometry(0.14, 0.36, 0.14), footMat);
  legLeft.position.set(-0.46, 0.16, 0);
  const legRight = new Mesh(new BoxGeometry(0.14, 0.36, 0.14), footMat);
  legRight.position.set(0.46, 0.16, 0);
  const propBack = new Mesh(new BoxGeometry(0.12, 0.8, 0.1), footMat);
  propBack.position.set(0, 0.36, -0.26);
  propBack.rotation.x = -0.42;

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 512;
  drawTallyCanvas(boardCanvas, initialState);

  const texture = new CanvasTexture(boardCanvas);
  texture.colorSpace = SRGBColorSpace;
  const faceMat = new MeshBasicMaterial({ map: texture });
  const face = new Mesh(new PlaneGeometry(1.16, 1.38), faceMat);
  face.position.set(0, 0.92, 0.062);

  group.add(frame, legLeft, legRight, propBack, face);

  return {
    group,
    texture,
    redraw(nextState) {
      drawTallyCanvas(boardCanvas, nextState);
      texture.needsUpdate = true;
    },
  };
}

function createScopedStyles() {
  const style = document.createElement('style');
  style.textContent = `
    .ex-voting-shell {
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
    .ex-voting-top {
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
      max-width: min(44ch, 100%);
    }
    .ex-status:empty {
      padding: 0;
      border: 0;
      box-shadow: none;
      background: transparent;
    }
    .ex-status[data-state="recorded"] {
      border-color: #26a65b;
      color: #145c32;
    }
    .ex-status[data-state="blocked"] {
      border-color: #a73d25;
      background: #fff4efee;
      color: #8c2c16;
    }
    .ex-voting-controls {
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
      .ex-voting-shell {
        padding-bottom: max(12px, env(safe-area-inset-bottom));
      }
      .ex-voting-controls {
        padding-right: 168px;
      }
    }
  `;
  return style;
}

/**
 * Lighthouse Cape Exhibit 1: Voting Smart Contract.
 * Local simulated ballot box enforcing 1 vote per address.
 */
export function createVotingExhibit({ reducedMotion = false, onOpenProject } = {}) {
  const scene = new Scene();
  const skyTexture = makeSkyTexture();
  scene.background = skyTexture;

  // Sunlit coastal lighting balanced cleanly for ACESFilmicToneMapping.
  scene.add(new HemisphereLight('#d8f0ff', '#b97b4c', 1.2));
  const sun = new DirectionalLight('#ffedd0', 2.15);
  sun.position.set(-7, 13, 10);
  scene.add(sun);

  const lockLight = new PointLight('#26a65b', 0, 4.2);
  lockLight.position.set(-0.35, TABLE_Y + 0.6, 1.35);
  scene.add(lockLight);

  // Turquoise sea plane stretching to the horizon.
  const seaMat = new MeshLambertMaterial({ color: '#2cb9ca', flatShading: true });
  const seaMesh = new Mesh(new PlaneGeometry(120, 90), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -1.8, -32);
  scene.add(seaMesh);

  // Sunlit water shimmer strips (subtle horizontal facets).
  const shimmerGroup = new Group();
  const shimmerMat = new MeshBasicMaterial({ color: '#7be7ee', transparent: true, opacity: 0.42 });
  const shimmerBars = [
    [-2.5, -6.2, 4.4],
    [3.2, -8.5, 5.2],
    [-1.2, -11.4, 3.8],
    [2.1, -13.2, 4.0],
  ].map(([x, z, w]) => {
    const bar = new Mesh(new PlaneGeometry(w, 0.22), shimmerMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(x, -1.76, z);
    shimmerGroup.add(bar);
    return { bar, baseX: x };
  });
  scene.add(shimmerGroup);

  const backdrop = buildCapeBackdrop();
  scene.add(backdrop);

  let voteState = createVoteState();
  const ballot = buildBallotBox();
  const tally = buildTallyBoard(voteState);
  scene.add(ballot.group, tally.group);

  let active = false;
  let dropProgress = 1; // 0..1 while dropping
  let dropping = false;
  let shakeTime = 0;

  let mountedContainer = null;
  let statusEl = null;
  const cleanups = [];

  function syncVisuals() {
    tally.redraw(voteState);

    const lockedGreen = voteState.hasVoted && (!dropping || dropProgress >= 0.72);
    if (lockedGreen) {
      ballot.padlockMat.color.set('#26a65b');
      ballot.padlockMat.emissive.set('#146b38');
      ballot.padlockMat.emissiveIntensity = 0.72;
      ballot.halo.visible = true;
      lockLight.intensity = 2.6;
    } else {
      ballot.padlockMat.color.set('#ad8d52');
      ballot.padlockMat.emissive.set('#000000');
      ballot.padlockMat.emissiveIntensity = 0;
      ballot.halo.visible = false;
      lockLight.intensity = 0;
    }

    if (!voteState.hasVoted) {
      ballot.tokenGroup.visible = false;
      ballot.tokenGroup.position.y = DROP_START_Y;
    } else if (!dropping) {
      ballot.tokenGroup.visible = true;
      ballot.tokenGroup.position.y = SLOT_REST_Y;
    }

    if (statusEl) {
      statusEl.textContent = voteState.message;
      statusEl.dataset.state = voteState.blocked
        ? 'blocked'
        : voteState.hasVoted
          ? 'recorded'
          : '';
    }
  }

  function handleVote(optionId) {
    const prevVoted = voteState.hasVoted;
    voteState = castVote(voteState, optionId);

    if (!prevVoted && voteState.hasVoted) {
      if (reducedMotion) {
        dropping = false;
        dropProgress = 1;
        ballot.tokenGroup.visible = true;
        ballot.tokenGroup.position.y = SLOT_REST_Y;
      } else {
        dropping = true;
        dropProgress = 0;
        ballot.tokenGroup.visible = true;
        ballot.tokenGroup.position.y = DROP_START_Y;
      }
      shakeTime = 0;
    } else if (voteState.blocked && !reducedMotion) {
      shakeTime = SHAKE_DURATION;
    }

    syncVisuals();
  }

  function handleReset() {
    voteState = resetVote();
    dropping = false;
    dropProgress = 1;
    shakeTime = 0;
    ballot.padlockGroup.position.x = 0;
    ballot.padlockGroup.rotation.z = 0;
    ballot.haspMat.color.set('#78553a');
    syncVisuals();
  }

  function mount(container) {
    unmount();
    mountedContainer = container;

    const style = createScopedStyles();
    const shell = document.createElement('div');
    shell.className = 'ex-voting-shell';

    const top = document.createElement('div');
    top.className = 'ex-voting-top';

    const badge = document.createElement('span');
    badge.className = 'ex-badge';
    badge.textContent = 'Simulated contract';

    statusEl = document.createElement('p');
    statusEl.id = 'voting-status';
    statusEl.className = 'ex-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');

    top.append(badge, statusEl);

    const controls = document.createElement('div');
    controls.className = 'ex-voting-controls';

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

    const btnA = makeButton('vote-option-a', 'Vote Option A', 'hud-button', () => handleVote('a'));
    const btnB = makeButton('vote-option-b', 'Vote Option B', 'hud-button', () => handleVote('b'));
    const btnReset = makeButton('vote-reset', 'Reset demo', 'hud-button quiet', handleReset);

    const sourceLink = document.createElement('a');
    sourceLink.id = 'vote-source';
    sourceLink.className = 'ex-link-button';
    sourceLink.href = SOURCE_URL;
    sourceLink.target = '_blank';
    sourceLink.rel = 'noopener noreferrer';
    sourceLink.textContent = 'View source ↗';

    const btnExplore = makeButton(
      'vote-explore',
      'Explore the project',
      'hud-button quiet',
      () => onOpenProject?.('voting-smart-contract'),
    );

    controls.append(btnA, btnB, btnReset, sourceLink, btnExplore);
    shell.append(top, controls);
    container.replaceChildren(style, shell);
    syncVisuals();
  }

  function unmount() {
    while (cleanups.length) cleanups.pop()();
    if (mountedContainer) {
      mountedContainer.replaceChildren();
      mountedContainer = null;
    }
    statusEl = null;
  }

  return {
    id: 'voting-contract',
    projectId: 'voting-smart-contract',
    scene,
    mount,
    unmount,
    enter() {
      active = true;
      handleReset();
    },
    exit() {
      active = false;
      dropping = false;
      shakeTime = 0;
      ballot.padlockGroup.position.x = 0;
      ballot.padlockGroup.rotation.z = 0;
      ballot.haspMat.color.set('#78553a');
    },
    update(dt, clock) {
      if (!active) return;

      if (!reducedMotion) {
        shimmerBars.forEach(({ bar, baseX }, i) => {
          bar.position.x = baseX + Math.sin(clock * 0.7 + i * 1.4) * 0.35;
        });
      }

      if (dropping) {
        dropProgress = Math.min(1, dropProgress + dt / DROP_DURATION);
        // Smooth gravity drop with a subtle wooden tap settle.
        const t = dropProgress;
        const ease = t < 0.78
          ? (t / 0.78) * (t / 0.78)
          : 1 - Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.08;
        ballot.tokenGroup.position.y = DROP_START_Y + (SLOT_REST_Y - DROP_START_Y) * ease;
        if (dropProgress >= 1) {
          dropping = false;
          ballot.tokenGroup.position.y = SLOT_REST_Y;
        }
        syncVisuals();
      }

      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const decay = shakeTime / SHAKE_DURATION;
        const osc = Math.sin(shakeTime * 52) * decay;
        ballot.padlockGroup.position.x = osc * 0.08;
        ballot.padlockGroup.rotation.z = osc * 0.22;
        ballot.haspMat.color.set(decay > 0.2 ? '#c44b31' : '#78553a');
        if (shakeTime === 0) {
          ballot.padlockGroup.position.x = 0;
          ballot.padlockGroup.rotation.z = 0;
          ballot.haspMat.color.set('#78553a');
        }
      }

      if (voteState.hasVoted && !dropping && !reducedMotion) {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 3.1);
        ballot.padlockMat.emissiveIntensity = 0.62 + pulse * 0.26;
        ballot.haloMat.opacity = 0.2 + pulse * 0.14;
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
        camera.position.set(0.22, 4.15, 7.6);
        camera.lookAt(0.18, 2.0, -0.25);
      } else {
        camera.position.set(0.26, 3.65, 5.75);
        camera.lookAt(0.18, 2.05, -0.25);
      }
      renderer.render(scene, camera);
    },
    snapshot() {
      return {
        counts: { ...voteState.counts },
        hasVoted: voteState.hasVoted,
        choice: voteState.choice,
        blocked: voteState.blocked,
      };
    },
    dispose() {
      active = false;
      unmount();
      skyTexture.dispose();
      tally.texture.dispose();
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
