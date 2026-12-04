import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { waveShader } from './water.js';
import { buildCoastalLife } from './coastalLifeMesh.js';
import { buildFlyingFish } from './flyingFish.js';
import { buildWaterDetails } from './waterDetails.js';
import { buildWhaleFamily } from './whaleFamilyMesh.js';
import { buildDolphinPod } from './dolphinMesh.js';
import { buildVolcano } from './volcanoMesh.js';
import { buildCliffs } from './cliffsMesh.js';
import { buildNara } from './naraMesh.js';
import { buildBottle } from './bottleMesh.js';
import { buildOctopus } from './octopusMesh.js';
import { buildJellyfish } from './jellyfishMesh.js';
import { createOctopusState, stepOctopus } from '../../game/octopus.js';
import { createNaraState, stepNara } from '../../game/nara.js';
import { BOTTLE, bottlePose } from '../../game/bottle.js';
import { buildSupplyBoat } from './supplyBoatMesh.js';
import { createSupplyState, stepSupply } from '../../game/supplyBoat.js';

const GULL_COUNT = 14;

function gullGeometry() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    0, 0, 0.25, -0.92, 0.37, -0.18, -0.22, 0.07, -0.17,
    0, 0, 0.25, 0.22, 0.07, -0.17, 0.92, 0.37, -0.18,
  ], 3));
  return geometry;
}

/** Double-ended painted hull, with a hollow interior, gunwales and two wooden seats. */
function rowboatGeometry() {
  const positions = [], colors = [];
  const paint = new Color('#367976'), trim = new Color('#f1cc8d');
  const wood = new Color('#9a5d3d'), seat = new Color('#c58a53');
  function quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
    }
  }
  const stations = [[-1.5, 0.025, 0.54], [-0.93, 0.46, 0.39], [0, 0.57, 0.35], [0.98, 0.43, 0.4], [1.6, 0.025, 0.57]];
  const sections = stations.map(([z, width, height]) => [
    [-width * 0.52, -0.08, z], [-width, height - 0.07, z], [-width, height, z],
    [-width * 0.87, height, z], [-width * 0.55, 0.11, z], [width * 0.55, 0.11, z],
    [width * 0.87, height, z], [width, height, z], [width, height - 0.07, z], [width * 0.52, -0.08, z],
  ]);
  const bands = [paint, trim, trim, wood, wood, wood, trim, trim, paint];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    bands.forEach((color, j) => quad(a[j], b[j], b[j + 1], a[j + 1], color));
  }
  for (const z of [-0.57, 0.54]) {
    const halfWidth = 0.46;
    quad([-halfWidth, 0.3, z - 0.12], [-halfWidth, 0.3, z + 0.12],
      [halfWidth, 0.3, z + 0.12], [halfWidth, 0.3, z - 0.12], seat);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function boatShadow(time) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#14364b');
  gradient.addColorStop(0.48, '#14364bd9');
  gradient.addColorStop(1, '#14364b00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.35 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      ${waveShader}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += waveHeight((modelMatrix * vec4(position, 1.0)).xz);`);
  };
  const geometry = new PlaneGeometry(3.4, 2, 4, 2).rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'boat-contact-shadow';
  // The water is transparent over the lagoon, so anything lying on it draws after it.
  mesh.renderOrder = 2;
  return mesh;
}

export function buildLife({ reducedMotion, plan, boatScale = 1 }) {
  const group = new Group();
  const time = { value: 0 };
  const shadow = boatShadow(time);
  const gulls = new InstancedMesh(gullGeometry(), new MeshBasicMaterial({ color: '#f5f5f0', side: DoubleSide }), GULL_COUNT);
  gulls.name = 'gulls';
  // The flock circles across the bay; its frame-zero bounds do not enclose the whole flight.
  gulls.frustumCulled = false;
  const moorings = plan.props.filter((p) => p.kind === 'rowboat');
  const boats = new InstancedMesh(rowboatGeometry(), new MeshStandardMaterial({
    flatShading: true, vertexColors: true, side: DoubleSide, roughness: 0.82,
  }), moorings.length);
  boats.name = 'moored-rowboats';
  boats.receiveShadow = true;
  for (const mesh of [boats, gulls]) mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const coastal = buildCoastalLife({ reducedMotion });
  const flyingFish = reducedMotion ? null : buildFlyingFish(time);
  if (flyingFish) group.add(flyingFish.group);
  const waterDetails = buildWaterDetails({ reducedMotion, time, playerStern: 1.25 * boatScale });
  const whales = buildWhaleFamily({ reducedMotion, time });
  const dolphins = buildDolphinPod({ reducedMotion, time });
  const volcano = buildVolcano({ reducedMotion, time });
  const cliffs = buildCliffs({ reducedMotion, time });
  const nara = buildNara({ reducedMotion });
  // The same soft shadow as the visitor's boat, stretched to her length.
  const naraShadow = new Mesh(shadow.geometry, shadow.material);
  naraShadow.name = 'nara-contact-shadow';
  naraShadow.renderOrder = 2;
  naraShadow.scale.setScalar(1.45);
  const naraState = createNaraState();
  let naraPose = stepNara(naraState, { reducedMotion });
  nara.apply(naraPose, 0);
  const placeNaraShadow = () => {
    naraShadow.position.set(naraPose.x, 0.06, naraPose.z);
    naraShadow.rotation.y = -naraPose.heading;
  };
  placeNaraShadow();
  const bottle = buildBottle({ reducedMotion, time });
  bottle.apply(bottlePose(0, { reducedMotion }), 0);
  group.add(boats, gulls, shadow, coastal.group, waterDetails.group, whales.group, dolphins.group, volcano.group, cliffs.group,
    nara.group, naraShadow, bottle.group);
  const octopus = buildOctopus({ reducedMotion, time });
  const octopusState = createOctopusState();
  let octopusPose = stepOctopus(octopusState, { reducedMotion });
  octopus.apply(octopusPose, 0);
  const jellyfish = buildJellyfish({ reducedMotion, time });
  group.add(octopus.group, jellyfish.mesh, jellyfish.foam);

  const supply = buildSupplyBoat({ reducedMotion });
  // The same soft shadow as the visitor's boat, at the supply boat's length.
  const supplyShadow = new Mesh(shadow.geometry, shadow.material);
  supplyShadow.name = 'supply-contact-shadow';
  supplyShadow.renderOrder = 2;
  supplyShadow.scale.setScalar(1.05);
  const supplyState = createSupplyState();
  let supplyPose = stepSupply(supplyState, { reducedMotion });
  const placeSupply = (clock) => {
    supply.apply(supplyPose, clock);
    supplyShadow.position.set(supplyPose.x, 0.06, supplyPose.z);
    supplyShadow.rotation.y = -supplyPose.heading;
    // The shadow shrinks away with the fade rather than switching off.
    supplyShadow.scale.setScalar(1.05 * supplyPose.opacity);
    supplyShadow.visible = supplyPose.opacity > 0.01;
  };
  placeSupply(0);
  group.add(supply.group, supply.crates, supplyShadow);

  const transform = new Object3D();
  const sample = { x: 0, y: 0, z: 0 };
  function pose(t) {
    for (let i = 0; i < GULL_COUNT; i++) {
      const phase = i * 2.39996;
      const radius = 8 + ((i * 5) % GULL_COUNT) * 14 / (GULL_COUNT - 1);
      const speed = 0.25 + (i % 5) * 0.05;
      const angle = phase + t * speed;
      const y = 9.3 + ((i * 3) % 7) + 0.28 * Math.sin(phase + t * 0.85);
      transform.position.set(4 + radius * Math.cos(angle), y, -24 + radius * Math.sin(angle));
      transform.rotation.set(0, -angle, 0.12 * Math.sin(angle - phase * 0.5));
      transform.scale.set(1, 0.82 + 0.68 * Math.sin(phase + t * 5.6), 1);
      transform.updateMatrix();
      gulls.setMatrixAt(i, transform.matrix);
      if (i === 0) Object.assign(sample, { x: transform.position.x, y, z: transform.position.z });
    }
    gulls.instanceMatrix.needsUpdate = true;
    transform.scale.setScalar(1);
    moorings.forEach(({ x, z, angle }, i) => {
      const phase = t * 1.6 + i * 2.4;
      transform.position.set(x, 0.06 * Math.sin(phase), z);
      transform.rotation.set(0, angle, Math.PI / 90 * Math.sin(phase + 0.8));
      transform.updateMatrix();
      boats.setMatrixAt(i, transform.matrix);
    });
    boats.instanceMatrix.needsUpdate = true;
  }
  pose(0);
  return {
    group, gullSample: () => ({ ...sample }),
    coastalSnapshot: () => ({ ...coastal.snapshot(), flyingFish: flyingFish?.count() ?? 0 }),
    waterSnapshot: () => waterDetails.snapshot(),
    whaleSnapshot: () => whales.snapshot(),
    dolphinSnapshot: () => dolphins.snapshot(),
    volcanoSnapshot: () => volcano.snapshot(),
    cliffsSnapshot: () => cliffs.snapshot(),
    naraSnapshot: () => ({
      x: Number(naraPose.x.toFixed(3)), z: Number(naraPose.z.toFixed(3)), heading: Number(naraPose.heading.toFixed(3)),
      phase: naraPose.phase, held: naraPose.held,
    }),
    bottleSnapshot: () => ({ x: BOTTLE.x, z: BOTTLE.z }),
    octopusSnapshot: () => ({ phase: octopusPose.phase, progress: Number(octopusPose.progress.toFixed(3)) }),
    supplySnapshot: () => ({
      x: Number(supplyPose.x.toFixed(3)), z: Number(supplyPose.z.toFixed(3)), heading: Number(supplyPose.heading.toFixed(3)),
      phase: supplyPose.phase, held: supplyPose.held, opacity: Number(supplyPose.opacity.toFixed(3)),
      onDeck: supplyPose.crates.onDeck, onPier: supplyPose.crates.onPier,
    }),
    triggerFishermanWave: (clock) => coastal.triggerWave(clock),
    triggerDolphinLeap: (boat) => dolphins.triggerBellLeap(boat),
    update(clock, boat, dt) {
      if (!reducedMotion && time.value !== clock) {
        time.value = clock;
        pose(clock);
      }
      shadow.position.set(boat.x, 0.06, boat.z);
      shadow.rotation.y = -boat.heading;
      coastal.update(clock, boat, dt);
      flyingFish?.update(clock, boat);
      naraPose = stepNara(naraState, { dt: dt ?? 0, boat, reducedMotion });
      nara.apply(naraPose, clock);
      placeNaraShadow();
      octopusPose = stepOctopus(octopusState, { dt: dt ?? 0, boat, reducedMotion });
      octopus.apply(octopusPose, clock);
      bottle.apply(bottlePose(clock, { reducedMotion }), clock);
      supplyPose = stepSupply(supplyState, { dt: dt ?? 0, boat, reducedMotion });
      placeSupply(clock);
      waterDetails.update(boat, coastal.snapshot().fisherman, dt ?? 0, naraPose);
      whales.update(clock, boat, dt ?? 0);
      dolphins.update(clock, boat, dt ?? 0);
      volcano.update(clock, dt ?? 0);
      cliffs.update(clock, dt ?? 0);
    },
    dispose() {
      coastal.dispose();
      flyingFish?.dispose();
      waterDetails.dispose();
      whales.dispose();
      dolphins.dispose();
      volcano.dispose();
      cliffs.dispose();
      nara.dispose();
      bottle.dispose();
      octopus.dispose();
      supply.dispose();
      jellyfish.dispose();
      shadow.material.map.dispose();
      for (const mesh of [boats, gulls, shadow]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      boats.dispose();
      gulls.dispose();
    },
  };
}
