import {
  BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, PointLight, Shape, SphereGeometry,
} from 'three';
import { BUOYS, LAND, LANDMARKS } from '../game/harbor.js';
import { PALETTE } from './palette.js';

const LAND_TOP = 1; // height of the ground above the water
const DECK_Y = 7; // bridge deck height

const flat = (color) => new MeshLambertMaterial({ color, flatShading: true });
const glow = () => new MeshBasicMaterial({ color: PALETTE.glow });

function box(width, height, depth, color) {
  return new Mesh(new BoxGeometry(width, height, depth), flat(color));
}

function at(mesh, x, y, z) {
  mesh.position.set(x, y, z);
  return mesh;
}

/** A gable roof: a triangular prism whose ridge runs along z. */
function gable(width, height, depth, color) {
  const profile = new Shape();
  profile.moveTo(-width / 2, 0);
  profile.lineTo(width / 2, 0);
  profile.lineTo(0, height);
  const geometry = new ExtrudeGeometry(profile, { depth, bevelEnabled: false });
  geometry.translate(0, 0, -depth / 2);
  return new Mesh(geometry, flat(color));
}

function building({ width, height, depth, wall, roofHeight }) {
  const group = new Group();
  group.add(at(box(width, height, depth, wall), 0, height / 2, 0));
  group.add(at(gable(width + 0.7, roofHeight, depth + 0.7, PALETTE.roof), 0, height, 0));
  return group;
}

/** One mesh group per collider, built from the collider's own numbers. */
function land(collider) {
  const group = new Group();
  group.name = collider.name;
  if (collider.type === 'circle') {
    const { r } = collider;
    group.add(at(new Mesh(new CylinderGeometry(r + 0.6, r + 0.9, 0.5, 28), flat(PALETTE.sand)), 0, 0.05, 0));
    group.add(at(new Mesh(new CylinderGeometry(r - 0.3, r, LAND_TOP, 28), flat(PALETTE.meadow)), 0, LAND_TOP / 2, 0));
    group.position.set(collider.x, 0, collider.z);
  } else {
    const width = collider.maxX - collider.minX;
    const depth = collider.maxZ - collider.minZ;
    group.add(at(box(width + 1.2, 0.5, depth + 1.2, PALETTE.sand), 0, 0.05, 0));
    group.add(at(box(width, LAND_TOP, depth, PALETTE.meadow), 0, LAND_TOP / 2, 0));
    group.position.set((collider.minX + collider.maxX) / 2, 0, (collider.minZ + collider.maxZ) / 2);
  }
  return group;
}

function pier(collider) {
  const group = new Group();
  group.name = collider.name;
  const width = collider.maxX - collider.minX;
  const depth = collider.maxZ - collider.minZ;
  group.add(at(box(width, 0.25, depth, PALETTE.wood), 0, 0.62, 0));
  for (const x of [-width / 2 + 0.15, width / 2 - 0.15]) {
    for (const z of [-depth / 2 + 0.6, 0, depth / 2 - 0.4]) {
      group.add(at(new Mesh(new CylinderGeometry(0.14, 0.14, 1.5, 6), flat('#715e49')), x, 0.15, z));
    }
  }
  // A lamp at the pier's end marks where to tie up.
  group.add(at(new Mesh(new CylinderGeometry(0.06, 0.06, 2, 6), flat(PALETTE.ink)), 0, 1.7, depth / 2 - 0.4));
  group.add(at(new Mesh(new SphereGeometry(0.28, 8, 6), glow()), 0, 2.8, depth / 2 - 0.4));
  group.position.set((collider.minX + collider.maxX) / 2, 0, (collider.minZ + collider.maxZ) / 2);
  return group;
}

function workshop({ x, z }) {
  const group = building({ width: 6, height: 4, depth: 5, wall: '#efe3c4', roofHeight: 2.3 });
  group.name = 'workshop';
  group.add(at(box(0.9, 2.2, 0.9, '#8c5a45'), 1.8, 5.6, -1)); // chimney
  // South face, towards the starting position: a lit window and a door.
  group.add(at(new Mesh(new PlaneGeometry(2, 1.5), glow()), -1.2, 2.3, 2.51));
  group.add(at(new Mesh(new PlaneGeometry(1.1, 2.3), flat(PALETTE.ink)), 1.6, 1.15, 2.51));
  group.add(at(box(2.4, 0.12, 0.25, PALETTE.wood), -1.2, 1.45, 2.6)); // sill
  const lamp = new PointLight(PALETTE.glow, 40, 26);
  lamp.position.set(-1.2, 2.6, 4.5);
  group.add(lamp);
  group.position.set(x, LAND_TOP, z);
  return group;
}

function house({ x, z }) {
  const group = building({ width: 3.6, height: 2.5, depth: 3, wall: '#e5cc96', roofHeight: 1.6 });
  group.name = 'house';
  group.add(at(new Mesh(new PlaneGeometry(0.8, 0.8), glow()), -0.8, 1.5, 1.51));
  group.add(at(new Mesh(new PlaneGeometry(0.7, 1.5), flat('#566049')), 0.8, 0.75, 1.51));
  group.position.set(x, LAND_TOP, z);
  return group;
}

/** A vertical-lift bridge as a silhouette: two towers, a deck, approach piers. No interaction yet. */
function bridge({ x, z, span, towerHeight }) {
  const group = new Group();
  group.name = 'bridge';
  const half = span / 2;
  group.add(at(box(span, 0.8, 3, PALETTE.rust), 0, DECK_Y, 0));
  group.add(at(box(span, 0.35, 0.2, '#7c2c1a'), 0, DECK_Y + 0.75, 1.4)); // railing
  for (const side of [-1, 1]) {
    group.add(at(box(2.4, towerHeight, 3.6, PALETTE.rust), side * 7, towerHeight / 2, 0));
    group.add(at(box(3, 0.6, 4.2, '#7c2c1a'), side * 7, towerHeight + 0.3, 0)); // tower cap
    for (const offset of [14.5, half - 1]) {
      group.add(at(box(1.6, DECK_Y, 2.6, '#cfc7ae'), side * offset, DECK_Y / 2, 0));
    }
    group.add(at(new Mesh(new CylinderGeometry(4.5, 6, 1.4, 14), flat(PALETTE.sand)), side * (half + 2), 0.3, 0));
  }
  group.add(at(box(14, 0.5, 0.5, '#7c2c1a'), 0, towerHeight - 1.2, 0)); // beam between the towers
  group.position.set(x, 0, z);
  return group;
}

function ship() {
  const group = new Group();
  group.name = 'ship';
  group.add(at(box(6, 1.3, 1.9, PALETTE.ink), 0, 0.5, 0));
  group.add(at(box(2.2, 1.2, 1.5, PALETTE.paper), -1.2, 1.7, 0));
  group.add(at(new Mesh(new CylinderGeometry(0.3, 0.3, 1.3, 8), flat(PALETTE.rust)), -1.4, 2.8, 0));
  return group;
}

function buoy(index, [x, z]) {
  const group = new Group();
  group.name = `buoy-${index}`;
  group.add(at(new Mesh(new CylinderGeometry(0.42, 0.52, 1.1, 10), flat(PALETTE.rust)), 0, 0.45, 0));
  group.add(at(new Mesh(new CylinderGeometry(0.47, 0.5, 0.26, 10), flat(PALETTE.paper)), 0, 0.5, 0));
  group.add(at(new Mesh(new ConeGeometry(0.3, 0.6, 8), flat(PALETTE.rust)), 0, 1.3, 0));
  group.position.set(x, 0, z);
  return group;
}

function farIsland(index, { x, z, r }) {
  const group = new Group();
  group.name = `far-island-${index}`;
  group.add(at(new Mesh(new CylinderGeometry(r, r + 1.5, 0.6, 16), flat(PALETTE.sand)), 0, 0.1, 0));
  group.add(at(new Mesh(new ConeGeometry(r * 0.82, r * 0.5, 7), flat(PALETTE.grass)), 0, 0.4 + r * 0.25, 0));
  group.position.set(x, 0, z);
  return group;
}

/** Pines as two instanced meshes, so a wooded shore costs two draw calls. */
function pines(spots) {
  const group = new Group();
  group.name = 'pines';
  const trunks = new InstancedMesh(new CylinderGeometry(0.13, 0.17, 0.9, 5), flat('#5b6245'), spots.length);
  const crowns = new InstancedMesh(new ConeGeometry(1, 2.7, 6), flat(PALETTE.pine), spots.length);
  const dummy = new Object3D();
  spots.forEach(([x, z, scale], i) => {
    dummy.scale.setScalar(scale);
    dummy.position.set(x, LAND_TOP + 0.45 * scale, z);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = LAND_TOP + 2.1 * scale;
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  group.add(trunks, crowns);
  return group;
}

function quayside() {
  const group = new Group();
  group.name = 'quayside';
  for (let x = -24; x <= 24; x += 6) {
    group.add(at(new Mesh(new CylinderGeometry(0.22, 0.28, 0.6, 8), flat(PALETTE.ink)), x, LAND_TOP + 0.3, 28.7));
  }
  const shedA = building({ width: 9, height: 3.2, depth: 5, wall: '#d9c7a0', roofHeight: 1.8 });
  // Off to the sides: the camera sits above the quay, so anything tall near the middle fills the frame.
  shedA.position.set(-36, LAND_TOP, 35);
  const shedB = building({ width: 7, height: 2.8, depth: 4.5, wall: '#e3d6b4', roofHeight: 1.6 });
  shedB.position.set(35, LAND_TOP, 35);
  group.add(shedA, shedB);
  for (const [x, z, size] of [[19, 30.4, 1], [20.3, 30.8, 0.8], [19.6, 30.5, 0.7], [-21, 31, 0.9]]) {
    group.add(at(box(size, size, size, PALETTE.wood), x, LAND_TOP + size / 2 + (size === 0.7 ? 1 : 0), z));
  }
  return group;
}

export function buildHarbor({ reducedMotion }) {
  const group = new Group();
  const add = (object) => {
    group.add(object);
    return object;
  };

  for (const collider of LAND) add(collider.name === 'workshop-pier' ? pier(collider) : land(collider));
  add(workshop(LANDMARKS.workshop));
  add(house(LANDMARKS.house));
  add(bridge(LANDMARKS.bridge));
  add(quayside());
  LANDMARKS.farIslands.forEach((island, i) => add(farIsland(i, island)));
  const buoys = BUOYS.map((spot, i) => add(buoy(i, spot)));

  const vessel = add(ship());
  const lane = LANDMARKS.ship;
  vessel.position.set(reducedMotion ? 0 : lane.startX, 0, lane.z);

  // Same generator and seed as the 2D prototype, so the shore is identical on every load.
  let seed = 391;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const between = (min, max) => min + random() * (max - min);
  const spots = [];
  for (let i = 0; i < 26; i += 1) {
    const side = i % 2 ? 1 : -1;
    spots.push([side * between(30.5, 44), between(-20, 26.5), between(0.7, 1.25)]);
  }
  for (let i = 0; i < 16; i += 1) {
    const side = i % 2 ? 1 : -1;
    const angle = between(0, Math.PI * 2);
    const radius = between(1, 8.5);
    const x = side * 22 + Math.cos(angle) * radius;
    const z = -22 + Math.sin(angle) * radius;
    const { house: home } = LANDMARKS;
    if (Math.hypot(x - home.x, z - home.z) > 3.6) spots.push([x, z, between(0.7, 1.15)]);
  }
  spots.push([1.6, -6, 0.9], [10.9, -6.2, 1.05], [2.2, -0.2, 0.75]); // around the workshop
  add(pines(spots));

  // Ripples: short pale dashes drifting on the water, in one draw call.
  const dashCount = 240;
  const dashGeometry = new PlaneGeometry(1, 0.11);
  dashGeometry.rotateX(-Math.PI / 2);
  const dashes = new InstancedMesh(dashGeometry, new MeshBasicMaterial({ color: '#a9cbc6' }), dashCount);
  dashes.name = 'ripples';
  const dashData = Array.from({ length: dashCount }, () => ({
    x: between(-70, 70), z: between(-80, 40), length: between(0.8, 2.4), phase: between(0, Math.PI * 2),
  }));
  const dummy = new Object3D();
  function placeDashes(clock) {
    dashData.forEach((dash, i) => {
      const swell = reducedMotion ? 0 : Math.sin(clock * 0.9 + dash.phase);
      dummy.position.set(dash.x + swell * 0.5, 0.02, dash.z);
      dummy.scale.set(dash.length * (1 + swell * 0.35), 1, 1);
      dummy.updateMatrix();
      dashes.setMatrixAt(i, dummy.matrix);
    });
    dashes.instanceMatrix.needsUpdate = true;
  }
  placeDashes(0);
  add(dashes);

  let clock = 0;
  return {
    group,
    names: group.children.map((child) => child.name).filter(Boolean),
    update(dt) {
      if (reducedMotion) return;
      clock += dt;
      vessel.position.x += lane.speed * dt;
      if (vessel.position.x > lane.toX) vessel.position.x = lane.fromX;
      buoys.forEach((marker, i) => {
        marker.position.y = Math.sin(clock * 1.5 + i) * 0.12;
      });
      placeDashes(clock);
    },
    shipX: () => vessel.position.x,
  };
}
