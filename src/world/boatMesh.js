import {
  CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshLambertMaterial, Shape, ShapeGeometry,
} from 'three';
import { PALETTE } from './palette.js';

const flat = (color, extra = {}) => new MeshLambertMaterial({ color, flatShading: true, ...extra });

function triangle(points, color) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return new Mesh(new ShapeGeometry(shape), flat(color, { side: DoubleSide }));
}

/**
 * A small sailing boat, 3.3 units long, bow pointing along +x, waterline at y = 0.
 * `sailTrim` swings both sails about the mast (radians), so a camera behind the boat
 * sees sailcloth rather than an edge-on line.
 */
export function buildBoat({ sailTrim = 0, bell = false } = {}) {
  const boat = new Group();
  boat.name = 'boat';

  const deck = new Shape();
  [[-1.6, -0.55], [0.6, -0.62], [1.7, 0], [0.6, 0.62], [-1.6, 0.55]]
    .forEach(([x, y], i) => (i ? deck.lineTo(x, y) : deck.moveTo(x, y)));
  const hullGeometry = new ExtrudeGeometry(deck, { depth: 0.55, bevelEnabled: false });
  hullGeometry.rotateX(-Math.PI / 2); // the extrusion becomes the hull's height
  const hull = new Mesh(hullGeometry, flat(PALETTE.hull));
  hull.position.y = -0.15;
  boat.add(hull);

  const mast = new Mesh(new CylinderGeometry(0.05, 0.05, 3), flat(PALETTE.wood));
  mast.position.set(-0.25, 1.9, 0);
  boat.add(mast);

  const rig = new Group();
  rig.position.x = -0.25; // the mast
  rig.rotation.y = sailTrim;
  for (const sail of [
    triangle([[-0.18, 0.7], [-0.18, 3.3], [1.35, 0.8]], PALETTE.sail),
    triangle([[-0.32, 0.7], [-0.32, 2.7], [-1.35, 0.8]], PALETTE.hull),
  ]) {
    sail.position.x = 0.25;
    rig.add(sail);
  }
  boat.add(rig);

  if (bell) {
    const post = new Mesh(new CylinderGeometry(0.035, 0.04, 0.56, 6), flat(PALETTE.wood));
    post.position.set(0.82, 0.68, 0);
    const arm = new Mesh(new CylinderGeometry(0.025, 0.025, 0.24, 6), flat(PALETTE.wood));
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.92, 0.94, 0);
    const pivot = new Group();
    pivot.name = 'boat-bell';
    pivot.position.set(1.0, 0.92, 0);
    const cone = new Mesh(new CylinderGeometry(0.045, 0.12, 0.18, 8), flat('#e0b34c'));
    cone.position.y = -0.09;
    const clapper = new Mesh(new CylinderGeometry(0.025, 0.025, 0.06, 6), flat('#8f651f'));
    clapper.position.y = -0.19;
    pivot.add(cone, clapper);
    boat.add(post, arm, pivot);
  }

  return boat;
}
