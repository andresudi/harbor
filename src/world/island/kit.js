import {
  ACESFilmicToneMapping, CanvasTexture, DirectionalLight, Fog, HemisphereLight, PCFShadowMap,
  PointLight, SRGBColorSpace,
} from 'three';
import * as layout from '../../game/island.js';
import { planIsland } from '../../game/islandPlan.js';
import { createTierWatch } from '../../game/quality.js';
import { buildTerrain } from './terrain.js';
import { buildShack } from './shack.js';
import { buildLandmark } from './landmarks.js';
import { buildTree } from './nature.js';
import { buildProp, buildStairs, buildFences } from './props.js';
import { buildHeightGrid, mergeIntoChunks, updateChunkFades } from './chunks.js';
import { buildWater } from './water.js';
import { buildLife } from './life.js';
import { buildVolcanicIslets } from './volcanicIslets.js';
import { buildVillageKites } from './villageKites.js';
import { buildWorkshopLantern } from './workshopLantern.js';
import { buildWesternIslets, buildWesternPennant } from './westernIslets.js';
import { buildEasternSkerries } from './easternSkerries.js';
import { buildBackdropReflections } from './backdropReflections.js';
import { createPost } from './post.js';
import { buildDragon } from './dragonMesh.js';

export { layout };
export const camera = {
  offset: [0, 26, 34], lookAhead: [0, 4, -26], portraitLookAhead: [0, 0, -20], fov: { landscape: 50, portrait: 62 },
};
// Sea haze. It starts beyond the far shores of the bay, so the volcano and the cliffs stand in
// blue water, and is complete just before the camera stops drawing (400 units out).
export const HAZE = { color: '#e2dbe9', near: 170, far: 395 };
// The sun and its shadow map, which covers the island and the lookout islet.
export const SUN = { position: [-45, 70, layout.SEA.z + 35], target: [0, 0, layout.SEA.z], extent: 70, far: 220 };
// Scaled up so the jung reads against a whole island.
export const boat = { scale: 1.4, bell: true };

function skyTexture() {
  const sky = document.createElement('canvas');
  sky.width = 2;
  sky.height = 256;
  const context = sky.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, sky.height);
  // The sea ends where the camera stops drawing (400 units out): about 18% from the top of a
  // landscape screen and 17% of a portrait one. The sky must already be haze-coloured there,
  // or the end of the sea shows as a line.
  gradient.addColorStop(0, '#b3acd6');
  gradient.addColorStop(0.08, '#c9c2df');
  gradient.addColorStop(0.14, HAZE.color);
  gradient.addColorStop(1, HAZE.color);
  context.fillStyle = gradient;
  context.fillRect(0, 0, sky.width, sky.height);
  const texture = new CanvasTexture(sky);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function addLighting(scene, low) {
  scene.add(new HemisphereLight('#d9d2f2', '#c8743f', 1.1));
  const sun = new DirectionalLight('#ffe2b8', 2.8);
  sun.position.set(...SUN.position);
  sun.target.position.set(...SUN.target);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -SUN.extent, right: SUN.extent, top: SUN.extent, bottom: -SUN.extent, near: 1, far: SUN.far,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const size = low ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  // A warm pool in front of the workshop window, not a hot spot on its wall.
  const lamp = new PointLight('#ffb566', 8, 9);
  lamp.position.set(-6.5, 2.8, -23.8);
  scene.add(sun, sun.target, lamp);
  return sun;
}

function countTriangles(scene) {
  let sum = 0;
  scene.traverse((object) => {
    if (!object.isMesh) return;
    const { index, attributes } = object.geometry;
    sum += (index?.count ?? attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : 1);
  });
  return sum;
}

export function setup({ renderer, scene, camera: viewCamera, reducedMotion, quality }) {
  const forced = ['high', 'low'].includes(quality) ? quality : null;
  let tier = forced ?? 'high';
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const sky = skyTexture();
  scene.background = sky;
  scene.fog = new Fog(HAZE.color, HAZE.near, HAZE.far);
  const sun = addLighting(scene, tier === 'low');
  const plan = planIsland(391);
  const terrain = buildTerrain();
  const places = [...Object.keys(layout.PLACES), 'arch'];
  const chunks = mergeIntoChunks([
    ...terrain, ...places.map(buildLandmark), ...plan.houses.map(buildShack), ...buildWesternIslets(), ...buildEasternSkerries(),
    ...plan.trees.map(buildTree), ...plan.stairs.map(buildStairs),
    ...plan.props.filter(p => p.kind !== 'rowboat').map(buildProp), ...buildFences(plan),
  ]);
  for (const chunk of chunks) {
    scene.add(chunk.solid);
    if (chunk.glow) scene.add(chunk.glow);
  }
  const life = buildLife({ reducedMotion, plan, boatScale: boat.scale });
  const pennant = buildWesternPennant({ reducedMotion });
  const kites = buildVillageKites({ reducedMotion });
  const workshopLantern = buildWorkshopLantern({ reducedMotion });
  scene.add(life.group, buildVolcanicIslets(), pennant.mesh, kites.group, workshopLantern.group);
  const reflections = buildBackdropReflections(scene);
  const water = buildWater({ reducedMotion, tier, reflectionTexture: reflections.texture });
  scene.add(water.mesh, water.far);
  const dragon = reducedMotion ? null : buildDragon();
  if (dragon) {
    renderer.localClippingEnabled = true;
    scene.add(dragon.group);
  }
  life.group.getObjectByName('boat-contact-shadow').scale.setScalar(boat.scale);
  renderer.shadowMap.needsUpdate = true;
  let post = null, initialized = false, triangles = 0, fading = [];
  const grid = buildHeightGrid(chunks);
  const watch = createTierWatch();

  return {
    names: [...new Set(terrain.map(p => p.name)), ...places],
    update(dt, { clock, boat }) {
      water.update(clock);
      life.update(clock, boat, dt);
      pennant.update(clock);
      kites.update(clock);
    },
    triggerFishermanWave(clock) {
      life.triggerFishermanWave(clock);
    },
    triggerDolphinLeap(boat) {
      return life.triggerDolphinLeap(boat);
    },
    updateDestinationLantern: workshopLantern.update,
    beforeRender({ camera, boat, dt, snap, clock }) {
      fading = updateChunkFades(chunks, grid, camera.position, boat, dt, reducedMotion || snap);
      dragon?.update(clock);
      reflections.render(renderer, camera);
    },
    render() {
      if (!initialized) {
        triangles = countTriangles(scene);
        initialized = true;
      }
      if (post) post.render();
      else renderer.render(scene, viewCamera);
    },
    pixelRatioLimit: () => tier === 'low' ? 1.25 : 1.5,
    setSize(width, height) {
      kites.setFraming(viewCamera.aspect);
      reflections.setSize(width, height, tier);
      if (tier !== 'high') return;
      if (post) post.setSize(width, height);
      else post = createPost({ renderer, scene, camera: viewCamera, width, height });
    },
    resetSamples() { watch.reset(); },
    sampleFrame(ms) {
      if (forced || tier === 'low' || document.hidden || !watch.add(ms)) return false;
      tier = 'low';
      water.setTier(tier);
      post?.dispose();
      post = null;
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(1024, 1024);
      renderer.shadowMap.needsUpdate = true;
      return true;
    },
    snapshot() {
      return {
        houses: plan.houses.length, triangles, drawCalls: renderer.info.render.calls,
        animated: !reducedMotion, waterTime: water.time(), gulls: 14, gullSample: life.gullSample(),
        ...life.coastalSnapshot(), ...life.waterSnapshot(), whales: life.whaleSnapshot(), dolphins: life.dolphinSnapshot(), volcano: life.volcanoSnapshot(),
        cliffs: life.cliffsSnapshot(), nara: life.naraSnapshot(), bottle: life.bottleSnapshot(),
        octopus: life.octopusSnapshot(), supplyBoat: life.supplySnapshot(),
        dragon: dragon?.snapshot() ?? null,
        workshopLantern: workshopLantern.snapshot(),
        waterSparkle: water.sparkleEnabled(),
        fading, tier, post: Boolean(post), postSize: post?.size() ?? null, aoSize: post?.aoSize() ?? null,
        antialias: post ? post.antialiased : renderer.getContextAttributes().antialias,
      };
    },
    dispose() {
      post?.dispose();
      dragon?.dispose();
      kites.dispose();
      workshopLantern.dispose();
      reflections.dispose();
      water.dispose();
      life.dispose();
      sky.dispose();
      sun.shadow.dispose();
    },
  };
}
