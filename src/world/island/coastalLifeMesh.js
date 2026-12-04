import {
  DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, RingGeometry,
} from 'three';
import {
  FISH_COUNT, FISHERMAN_BUOY, createFishSchool, fishermanPose, stepFishSchool,
} from '../../game/coastalLife.js';
import { Builder } from './primitives.js';

const WAVE_DURATION = 1.8;
const smoothstep = (t) => t * t * (3 - 2 * t);

/** Double-ended teal jukung hull, dual bamboo outriggers, crate, flagpole, and seated fisherman (+X forward). */
function buildFishermanStaticGeometry() {
  const b = new Builder();

  // Hull stations: [x, halfBeam, gunwaleY] with bow at +x and stern at -x.
  const stations = [
    [-1.62, 0.03, 0.62],
    [-1.05, 0.44, 0.44],
    [0.0, 0.52, 0.4],
    [1.02, 0.42, 0.45],
    [1.68, 0.03, 0.66],
  ];
  const sections = stations.map(([x, w, h]) => [
    [x, -0.08, -w * 0.5],
    [x, h - 0.08, -w],
    [x, h, -w],
    [x, h, -w * 0.85],
    [x, 0.12, -w * 0.52],
    [x, 0.12, w * 0.52],
    [x, h, w * 0.85],
    [x, h, w],
    [x, h - 0.08, w],
    [x, -0.08, w * 0.5],
  ]);
  const hullColors = [
    '#1e7a72', '#f1d4a0', '#f1d4a0', '#9a5d3d', '#874f32',
    '#9a5d3d', '#f1d4a0', '#f1d4a0', '#1e7a72',
  ];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1];
    const c = sections[i];
    hullColors.forEach((paint, j) => b.quad(a[j], c[j], c[j + 1], a[j + 1], paint));
  }
  // Keel bottom closure so the underside reads solid in waves.
  for (let i = 1; i < sections.length; i++) {
    b.quad(sections[i - 1][9], sections[i][9], sections[i][0], sections[i - 1][0], '#14524c');
  }

  // Two wooden thwarts (seats).
  for (const x of [-0.58, 0.42]) {
    b.box(x, 0.34, 0, 0.24, 0.06, 0.84, '#c58a53');
  }

  // Dual bamboo outrigger floats (katir) on port (-z) and starboard (+z).
  for (const side of [-1, 1]) {
    const z = side * 1.24;
    b.beam([-1.2, 0.13, z], [1.22, 0.13, z], 0.075, 0.075, '#dfc184', 6);
    // Tapered upturned tips fore and aft.
    b.beam([1.22, 0.13, z], [1.56, 0.24, z], 0.075, 0.02, '#e6cb93', 6);
    b.beam([-1.2, 0.13, z], [-1.52, 0.22, z], 0.075, 0.02, '#d4b371', 6);
  }

  // Two arched bamboo crossbars linking the hull to both outriggers, plus dark rope lashings.
  for (const x of [-0.55, 0.52]) {
    b.beam([x, 0.48, -0.52], [x, 0.48, 0.52], 0.045, 0.045, '#cfa963', 5);
    for (const side of [-1, 1]) {
      b.beam([x, 0.48, side * 0.5], [x, 0.22, side * 1.18], 0.042, 0.04, '#d9b875', 5);
      b.beam([x, 0.22, side * 1.18], [x, 0.13, side * 1.24], 0.04, 0.036, '#4a3525', 5);
      b.box(x, 0.48, side * 0.48, 0.09, 0.09, 0.09, '#4a3525');
    }
  }

  // Woven fish basket / crate behind the fisherman.
  b.box(-0.78, 0.52, -0.06, 0.42, 0.34, 0.44, '#c9934f');
  b.box(-0.78, 0.71, -0.06, 0.45, 0.05, 0.47, '#a87437');
  b.box(-0.56, 0.48, 0.22, 0.24, 0.24, 0.24, '#b88242', 1, 0.25);

  // Wooden stern mast for the coral pennant.
  b.beam([-1.28, 0.3, 0], [-1.28, 2.08, 0], 0.036, 0.024, '#6e452a', 5);

  // Seated fisherman figure midship (facing +x).
  b.box(0.02, 0.46, 0, 0.34, 0.2, 0.38, '#2b3844'); // seated legs / trousers
  b.box(0.24, 0.36, 0, 0.24, 0.14, 0.34, '#2b3844'); // knees forward
  b.box(0.0, 0.78, 0, 0.3, 0.46, 0.42, '#f0e7d6');   // light shirt torso
  // Left resting arm (reaches slightly forward toward the paddle).
  b.beam([0.04, 0.94, -0.22], [0.24, 0.68, -0.34], 0.06, 0.05, '#c48658', 5);
  // Head & neck.
  b.rock(0.04, 1.13, 0, 0.14, 0.15, 0.13, '#b87c52', 0);
  // Conical woven caping hat.
  b.beam([0.04, 1.21, 0], [0.04, 1.46, 0], 0.44, 0.025, '#dcb668', 8);
  b.beam([0.04, 1.19, 0], [0.04, 1.22, 0], 0.46, 0.44, '#bd9449', 8);

  return b.finish();
}

/** Right waving arm pivoted at the shoulder (local origin = shoulder joint). */
function buildFishermanArmGeometry() {
  const b = new Builder();
  b.beam([0, 0, 0], [0.16, -0.24, 0.08], 0.062, 0.052, '#f0e7d6', 5); // upper sleeve
  b.beam([0.16, -0.24, 0.08], [0.34, -0.14, 0.1], 0.048, 0.042, '#b87c52', 5); // forearm + hand
  return b.finish();
}

/** Wooden oar/paddle pivoted near the port gunwale. */
function buildPaddleGeometry() {
  const b = new Builder();
  b.beam([0.12, 0.24, 0.08], [-0.14, -0.64, -0.22], 0.028, 0.024, '#7d4d2f', 5);
  b.box(-0.16, -0.72, -0.25, 0.18, 0.34, 0.04, '#b87a44', 1, 0.15);
  return b.finish();
}

/** Coral-red pennant pivoted at the stern flagpole. */
function buildPennantGeometry() {
  const b = new Builder();
  // Two-sided triangular pennant streaming aft (-x) from the flagpole at x = 0.
  const a = [0, 0.22, 0];
  const c = [0, -0.22, 0];
  const tip = [-0.95, 0.02, 0];
  const stripe = [-0.36, -0.12, 0];
  b.tri(a, c, tip, '#e45842');
  b.tri(a, tip, c, '#d94d38');
  b.tri(c, stripe, [0, -0.02, 0], '#f5ede0');
  b.tri(c, [0, -0.02, 0], stripe, '#f5ede0');
  return b.finish();
}

/** Red-and-cream striped mooring buoy with top iron ring. */
function buildBuoyGeometry() {
  const b = new Builder();
  // Lower red band, middle cream band, upper red dome.
  b.beam([0, -0.12, 0], [0, 0.22, 0], 0.44, 0.56, '#d94b3d', 8);
  b.beam([0, 0.22, 0], [0, 0.46, 0], 0.56, 0.5, '#f3ebd8', 8);
  b.beam([0, 0.46, 0], [0, 0.68, 0], 0.5, 0.24, '#d94b3d', 8);
  b.beam([0, 0.68, 0], [0, 0.78, 0], 0.24, 0.1, '#3c434a', 6);
  // Top mooring loop (four small beams forming an iron ring).
  b.beam([0, 0.78, -0.08], [0, 0.96, -0.08], 0.025, 0.025, '#3c434a', 4);
  b.beam([0, 0.78, 0.08], [0, 0.96, 0.08], 0.025, 0.025, '#3c434a', 4);
  b.beam([0, 0.96, -0.08], [0, 0.96, 0.08], 0.025, 0.025, '#3c434a', 4);
  return b.finish();
}

/** Sleek low-poly silver fish oriented with its nose pointing along +X. */
export function buildSilverFishGeometry(flying = false) {
  const b = new Builder();
  const nose = [0.46, 0.0, 0.0];
  const top = [0.06, 0.14, 0.0];
  const bot = [0.06, -0.1, 0.0];
  const left = [0.08, 0.01, -0.11];
  const right = [0.08, 0.01, 0.11];
  const tailBase = [-0.32, 0.01, 0.0];
  const tailTop = [-0.52, 0.15, 0.0];
  const tailBot = [-0.52, -0.11, 0.0];
  const dorsal = [-0.08, 0.22, 0.0];

  // Fore body (dorsal blue-silver, lower bright silver-white).
  b.tri(nose, top, right, '#8fb8d8');
  b.tri(nose, left, top, '#8fb8d8');
  b.tri(nose, right, bot, '#f2f7fc');
  b.tri(nose, bot, left, '#eef5fa');

  // Aft body.
  b.tri(top, tailBase, right, '#9ec3df');
  b.tri(top, left, tailBase, '#9ec3df');
  b.tri(bot, right, tailBase, '#e6f0f8');
  b.tri(bot, tailBase, left, '#dce9f4');

  // Crisp forked tail fin & tiny dorsal fin.
  b.tri(tailBase, tailTop, tailBot, '#c5d9ea');
  b.tri(tailBase, tailBot, tailTop, '#b3cce0');
  b.tri(top, dorsal, [-0.12, 0.08, 0], '#7ea7c9');
  b.tri(top, [-0.12, 0.08, 0], dorsal, '#7ea7c9');

  if (flying) {
    for (const side of [-1, 1]) {
      const shoulder = [0.18, 0, side * 0.08];
      const elbow = [-0.1, 0.06, side * 0.43];
      const tip = [-0.48, 0.12, side * 0.75];
      const root = [-0.24, 0, side * 0.05];
      b.tri(shoulder, elbow, root, '#e3f2f8');
      b.tri(elbow, tip, root, '#b5d6e7');
    }
  }
  return b.finish();
}

export function buildCoastalLife({ reducedMotion = false } = {}) {
  const group = new Group();
  group.name = 'coastal-life';

  const solidMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.78,
  });

  // 1. Floating western buoy
  const buoyGeometry = buildBuoyGeometry();
  const buoyMesh = new Mesh(buoyGeometry, solidMaterial);
  buoyMesh.name = 'fisherman-buoy';
  buoyMesh.castShadow = true;
  buoyMesh.receiveShadow = true;
  buoyMesh.position.set(FISHERMAN_BUOY.x, 0, FISHERMAN_BUOY.z);
  group.add(buoyMesh);

  // 2. Western outrigger fishing boat + fisherman
  const fishermanGroup = new Group();
  fishermanGroup.name = 'coastal-fisherman';

  const hullGeometry = buildFishermanStaticGeometry();
  const hullMesh = new Mesh(hullGeometry, solidMaterial);
  hullMesh.name = 'fisherman-hull';
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  fishermanGroup.add(hullMesh);

  // Separate right arm group so Phase D boat bell can trigger a wave cleanly.
  const armGroup = new Group();
  armGroup.name = 'fisherman-arm';
  armGroup.position.set(0.05, 0.94, 0.2);
  const armGeometry = buildFishermanArmGeometry();
  const armMesh = new Mesh(armGeometry, solidMaterial);
  armMesh.castShadow = true;
  armGroup.add(armMesh);
  fishermanGroup.add(armGroup);

  // Separate rowing paddle group on the port side.
  const paddleGroup = new Group();
  paddleGroup.name = 'fisherman-paddle';
  paddleGroup.position.set(0.18, 0.56, -0.44);
  const paddleGeometry = buildPaddleGeometry();
  const paddleMesh = new Mesh(paddleGeometry, solidMaterial);
  paddleGroup.add(paddleMesh);
  fishermanGroup.add(paddleGroup);

  // Fluttering coral pennant at the stern masthead.
  const pennantGroup = new Group();
  pennantGroup.name = 'fisherman-pennant';
  pennantGroup.position.set(-1.28, 1.84, 0);
  const pennantGeometry = buildPennantGeometry();
  const pennantMesh = new Mesh(pennantGeometry, solidMaterial);
  pennantGroup.add(pennantMesh);
  fishermanGroup.add(pennantGroup);

  // A pale net hauled up over the starboard gunwale through the buoy pause: cork floats along its
  // head rope and three fish glinting in it. It folds into the boat before he rows off.
  const netGroup = new Group();
  netGroup.name = 'fisherman-net';
  const netArt = new Builder();
  {
    const cols = 6, rows = 4, w = 1.6, h = 1.2;
    const at = (i, j) => [-w / 2 + (w * i) / cols, -h * (j / rows), 0.12 * Math.sin((Math.PI * i) / cols) * (j / rows) + 0.05 * j];
    for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) {
      netArt.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), (i + j) % 2 ? '#a9b8a4' : '#c4cfbd', 1);
    }
    netArt.beam([-w / 2, 0, 0], [w / 2, 0, 0], 0.03, 0.03, '#d8c48a', 4);
    for (let k = 0; k < 5; k += 1) netArt.rock(-w / 2 + (w * (k + 0.5)) / 5, 0.02, 0.02, 0.09, 0.07, 0.09, '#e39a3a');
    for (const [fx, fy] of [[-0.25, -0.55], [0.12, -0.7], [0.32, -0.45]]) {
      netArt.tri([fx - 0.14, fy, 0.08], [fx + 0.14, fy + 0.03, 0.08], [fx, fy + 0.07, 0.1], '#f4f8fb', 1.35);
      netArt.tri([fx - 0.14, fy, 0.08], [fx, fy - 0.06, 0.1], [fx + 0.14, fy + 0.03, 0.08], '#cfdbe3', 1.2);
    }
  }
  const netMesh = new Mesh(netArt.finish(), solidMaterial);
  netMesh.name = 'fisherman-net-mesh';
  netGroup.add(netMesh);
  netGroup.position.set(0.2, 0.62, 0.62);
  netGroup.visible = false;
  fishermanGroup.add(netGroup);
  group.add(fishermanGroup);

  // 3. Eastern silver fish school (1 InstancedMesh + 2 thin ripple rings)
  const fishGroup = new Group();
  fishGroup.name = 'coastal-fish-school';

  const fishGeometry = buildSilverFishGeometry();
  const fishMaterial = new MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.28,
    metalness: 0.45,
  });
  const fishMesh = new InstancedMesh(fishGeometry, fishMaterial, FISH_COUNT);
  fishMesh.name = 'silver-fish';
  fishMesh.frustumCulled = false;
  fishMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  fishGroup.add(fishMesh);

  const rippleGeometry = new RingGeometry(0.82, 1.0, 24).rotateX(-Math.PI / 2);
  const rippleMaterials = [0, 1].map(() => new MeshBasicMaterial({
    color: '#f4fbff',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
  }));
  const rippleMeshes = rippleMaterials.map((mat, index) => {
    const mesh = new Mesh(rippleGeometry, mat);
    mesh.name = `fish-ripple-${index}`;
    mesh.visible = false;
    // Drawn after the (lagoon-transparent) water so the ring is not painted over.
    mesh.renderOrder = 2;
    fishGroup.add(mesh);
    return mesh;
  });

  group.add(fishGroup);

  // Simulation state
  const fishSchool = createFishSchool();
  const instanceTransform = new Object3D();
  let lastClock = 0;
  let fishermanClock = 0;
  let waveStart = -Infinity;
  let currentPose = fishermanPose(0, { reducedMotion });

  function applyFisherman(clock, pose) {
    fishermanGroup.position.set(pose.x, pose.bob, pose.z);
    fishermanGroup.rotation.set(
      reducedMotion ? 0 : 0.03 * Math.sin(clock * 1.6 + 0.5),
      -pose.heading,
      reducedMotion ? 0 : 0.035 * Math.sin(clock * 1.4),
    );

    // Buoy bobs gently in place.
    buoyMesh.position.y = reducedMotion ? 0 : 0.05 * Math.sin(clock * 1.9 + 1.1);
    buoyMesh.rotation.z = reducedMotion ? 0 : 0.07 * Math.sin(clock * 1.5);
    buoyMesh.rotation.x = reducedMotion ? 0 : 0.05 * Math.cos(clock * 1.3);

    // The net: up out of the water over the first three quarters of the pause, then folded in.
    const net = pose.net ?? 0;
    const rise = smoothstep(Math.min(1, net / 0.75));
    const stow = net > 0.8 ? Math.min(1, (net - 0.8) / 0.2) : 0;
    netGroup.visible = net > 0.02 && stow < 0.98;
    netGroup.position.y = -0.55 + 1.2 * rise - 0.35 * stow;
    netGroup.rotation.x = -0.9 + 0.75 * rise;
    // Folded flat before it is hidden, so it never blinks out at a visible size.
    netGroup.scale.set(1, 1 - stow, 1 - 0.5 * stow);

    // Pennant flutter.
    pennantGroup.rotation.y = reducedMotion ? 0.1 : 0.22 * Math.sin(clock * 4.2);

    // Paddle rowing stroke.
    if (reducedMotion || pose.rowing <= 0.01) {
      paddleGroup.rotation.set(0.2, 0, -0.35);
    } else {
      const stroke = Math.sin(clock * 3.4);
      paddleGroup.rotation.set(0.25 * pose.rowing * Math.cos(clock * 3.4), 0, -0.2 + 0.55 * pose.rowing * stroke);
    }

    // The arm: hand over hand on the net while hauling, easing back to rest as it is folded in.
    const idleRock = reducedMotion ? 0 : 0.08 * pose.rowing * Math.sin(clock * 3.4);
    // Into the haul over its first 0.3 s, out of it as the net is folded in: never a snap.
    const hauling = smoothstep(Math.min(1, Math.max(0, (net - 0.02) / 0.075))) * (net < 0.8 ? 1 : 1 - stow);
    const pull = Math.sin(net * Math.PI * 5);
    const baseX = hauling * (0.55 + 0.25 * pull);
    const baseZ = hauling * (0.6 + 0.35 * pull) + (1 - hauling) * idleRock;

    // Greeting arm wave (~1.8s when triggered by Phase D boat bell). It takes the arm from
    // whatever it was doing and gives it back, so neither the haul nor the rest snaps.
    const waveAge = clock - waveStart;
    if (waveAge >= 0 && waveAge < WAVE_DURATION) {
      if (reducedMotion) {
        armGroup.rotation.set(-0.2, 0, 2.35);
      } else {
        const lift = Math.min(1, waveAge / 0.22) * Math.min(1, (WAVE_DURATION - waveAge) / 0.28);
        const wag = Math.sin(waveAge * 11.5) * 0.42;
        armGroup.rotation.set(baseX + (-0.25 + wag * 0.6 - baseX) * lift, 0, baseZ + (2.35 - baseZ) * lift);
      }
    } else {
      armGroup.rotation.set(baseX, 0, baseZ);
    }
  }

  function applyFish(school) {
    for (let i = 0; i < FISH_COUNT; i++) {
      const f = school.fish[i];
      // Sit slightly above max wave crest (0.12) so silver backs gleam clearly over the opaque water plane.
      const arch = reducedMotion ? 0 : 0.03 * Math.sin(school.clock * 4.5 + i * 0.9);
      const yawWag = reducedMotion ? 0 : 0.08 * f.sway;
      instanceTransform.position.set(f.x, 0.17 + arch, f.z);
      instanceTransform.rotation.set(0, -f.heading + yawWag, 0);
      instanceTransform.scale.setScalar(1);
      instanceTransform.updateMatrix();
      fishMesh.setMatrixAt(i, instanceTransform.matrix);
    }
    fishMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 2; i++) {
      const ripple = school.ripples[i];
      const mesh = rippleMeshes[i];
      mesh.visible = ripple.active;
      if (ripple.active) {
        mesh.position.set(ripple.x, 0.14, ripple.z);
        mesh.scale.setScalar(ripple.radius);
        rippleMaterials[i].opacity = ripple.opacity;
      }
    }
  }

  // Initial pose at clock = 0.
  stepFishSchool(fishSchool, { boat: null, dt: 0, reducedMotion });
  applyFisherman(0, currentPose);
  applyFish(fishSchool);

  return {
    group,
    update(clock, boat = null, dt) {
      const stepDt = typeof dt === 'number'
        ? Math.max(0, dt)
        : (clock >= lastClock ? clock - lastClock : 0);

      if (clock < lastClock) {
        fishermanClock = clock;
      } else if (!reducedMotion && stepDt > 0) {
        // Check yield at current fisherman position so the boat slows smoothly without snapping back.
        const probe = fishermanPose(fishermanClock, { reducedMotion: false, boat });
        fishermanClock += stepDt * probe.speedScale;
      }
      lastClock = clock;

      currentPose = fishermanPose(fishermanClock, { reducedMotion, boat });
      applyFisherman(clock, currentPose);

      stepFishSchool(fishSchool, { boat, dt: stepDt, reducedMotion });
      applyFish(fishSchool);
    },
    triggerWave(clock = lastClock) {
      waveStart = clock;
      applyFisherman(clock, currentPose);
    },
    snapshot() {
      return {
        fisherman: {
          x: currentPose.x,
          z: currentPose.z,
          heading: currentPose.heading,
          phase: currentPose.phase,
          net: Number((currentPose.net ?? 0).toFixed(3)),
        },
        fish: {
          state: fishSchool.state,
          triggers: fishSchool.triggers,
          split: fishSchool.split,
        },
      };
    },
    dispose() {
      netMesh.geometry.dispose();
      buoyGeometry.dispose();
      hullGeometry.dispose();
      armGeometry.dispose();
      paddleGeometry.dispose();
      pennantGeometry.dispose();
      solidMaterial.dispose();
      fishGeometry.dispose();
      fishMaterial.dispose();
      fishMesh.dispose();
      rippleGeometry.dispose();
      for (const mat of rippleMaterials) mat.dispose();
    },
  };
}
