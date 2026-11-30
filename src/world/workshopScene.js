import {
  BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PointLight, Scene, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { PALETTE } from './palette.js';

const DESK_TOP = 1.2;
const LAMP_OFF = '#2c3a35';
const CABLE_IDLE = '#7a6753';
const CABLE_DIM = '#4d4239';

const flat = (color) => new MeshLambertMaterial({ color, flatShading: true });

function box(width, height, depth, color, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), flat(color));
  mesh.position.set(x, y, z);
  return mesh;
}

/** A miniature server: a cabinet with vents and one status lamp on its front. */
function machine(scene, x, z, color) {
  scene.add(box(1.3, 1.4, 1, color, x, DESK_TOP + 0.7, z));
  for (const y of [0.35, 0.55, 0.75]) scene.add(box(0.8, 0.06, 0.04, PALETTE.ink, x - 0.1, DESK_TOP + y, z + 0.51));
  const lamp = new Mesh(new SphereGeometry(0.13, 10, 8), new MeshBasicMaterial({ color: LAMP_OFF }));
  lamp.position.set(x + 0.4, DESK_TOP + 1.12, z + 0.52);
  scene.add(lamp);
  return lamp;
}

function cable(scene, from, to) {
  const curve = new CatmullRomCurve3([
    new Vector3(from.x + 0.65, DESK_TOP + 0.35, from.z),
    new Vector3(from.x + 1.3, DESK_TOP + 0.08, from.z + (to.z - from.z) * 0.2),
    new Vector3(to.x - 1.4, DESK_TOP + 0.08, to.z - (to.z - from.z) * 0.2),
    new Vector3(to.x - 0.65, DESK_TOP + 0.35, to.z),
  ]);
  const mesh = new Mesh(new TubeGeometry(curve, 40, 0.055, 6), new MeshBasicMaterial({ color: CABLE_IDLE }));
  scene.add(mesh);
  return { curve, material: mesh.material };
}

/**
 * The workshop desk: a radio that asks the question, one sending machine and
 * the candidate receivers, joined by cables. `trace` decides who is wired to whom.
 * When `toneMapped` is true (ACESFilmicToneMapping on the island variant), light
 * intensities are balanced so wood and lamp glow stay warm instead of washing out.
 */
export function buildWorkshop(trace, { toneMapped = false } = {}) {
  const scene = new Scene();
  scene.background = new Color(toneMapped ? '#2e241d' : '#3b2f27');
  scene.add(new HemisphereLight(
    toneMapped ? '#ffefd4' : '#fff1dc',
    toneMapped ? '#5a4232' : '#4a3b30',
    toneMapped ? 1.45 : 1.15,
  ));
  const lamp = new PointLight(toneMapped ? '#ffc278' : PALETTE.glow, toneMapped ? 62 : 140, toneMapped ? 36 : 40);
  lamp.position.set(0, 6, 3);
  scene.add(lamp);

  // Room
  scene.add(box(24, 0.2, 14, '#5e4a3a', 0, -0.1, 1));
  scene.add(box(24, 11, 0.4, '#8f745c', 0, 5.4, -2.7));
  scene.add(box(7, 0.18, 0.9, PALETTE.wood, 1.8, 5, -2.2)); // shelf
  [['#a73d25', 0.35, 1.1], ['#e6dab8', 0.3, 0.9], ['#35524a', 0.4, 1.2], ['#bc7050', 0.3, 1], ['#819175', 0.45, 0.8]]
    .forEach(([color, width, height], i) => scene.add(box(width, height, 0.6, color, -0.6 + i * 0.5, 5.1 + height / 2, -2.2)));
  scene.add(box(1.6, 1.1, 0.7, '#cfc7ae', 4.2, 5.65, -2.2)); // a crate on the shelf
  scene.add(box(3.2, 2.2, 0.08, '#efe3c4', -3.4, 5, -2.48)); // pinned chart
  for (const [x, y, width] of [[-4.3, 5.5, 1.2], [-3.2, 5.1, 2], [-3.6, 4.6, 1.5]]) {
    scene.add(box(width, 0.07, 0.02, PALETTE.rust, x + width / 2 - 0.4, y, -2.43));
  }

  // Desk
  scene.add(box(10.4, 0.4, 4, PALETTE.wood, 0, DESK_TOP - 0.2, 0));
  for (const x of [-4.8, 4.8]) for (const z of [-1.6, 1.6]) scene.add(box(0.3, 1, 0.3, '#715e49', x, 0.5, z));

  // Radio
  const radio = { x: -3, z: 0.8 };
  scene.add(box(1.5, 0.9, 0.7, '#8c5a45', radio.x, DESK_TOP + 0.45, radio.z));
  scene.add(box(0.6, 0.5, 0.04, PALETTE.ink, radio.x - 0.3, DESK_TOP + 0.45, radio.z + 0.36));
  const dial = new Mesh(new CylinderGeometry(0.16, 0.16, 0.06, 14), new MeshBasicMaterial({ color: PALETTE.glow }));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(radio.x + 0.4, DESK_TOP + 0.5, radio.z + 0.37);
  scene.add(dial);
  const antenna = new Mesh(new CylinderGeometry(0.02, 0.02, 1.5, 5), flat('#cfc7ae'));
  antenna.position.set(radio.x + 0.55, DESK_TOP + 1.55, radio.z - 0.1);
  antenna.rotation.z = -0.25;
  scene.add(antenna);

  // Open sketchbook beside the radio: cream pages, terracotta cover and ribbon bookmark.
  const bookX = -1.15, bookZ = 1.25;
  scene.add(box(1.5, 0.05, 0.95, '#9d4a35', bookX, DESK_TOP + 0.025, bookZ));
  scene.add(box(0.68, 0.06, 0.86, '#faf2dc', bookX - 0.35, DESK_TOP + 0.06, bookZ));
  scene.add(box(0.68, 0.06, 0.86, '#f6ebd0', bookX + 0.35, DESK_TOP + 0.06, bookZ));
  scene.add(box(0.08, 0.02, 0.35, '#c8423a', bookX - 0.04, DESK_TOP + 0.095, bookZ + 0.32));
  for (const [ox, oz, w] of [[-0.36, -0.15, 0.42], [-0.36, 0.02, 0.34], [0.34, -0.1, 0.4], [0.34, 0.08, 0.32]]) {
    scene.add(box(w, 0.015, 0.05, PALETTE.ink, bookX + ox, DESK_TOP + 0.098, bookZ + oz));
  }

  // Machines and cables
  // The receivers sit one behind the other, offset sideways so the back one is not hidden.
  // Its name tag goes above it and the front one's below, so the two tags can never collide.
  const senderSpot = { x: -0.9, z: -0.5 };
  const receiverSpots = [{ x: 3.5, z: -1.3 }, { x: 2.3, z: 1, below: true }];
  const anchors = {};
  const above = ({ x, z }) => ({ point: new Vector3(x, DESK_TOP + 1.75, z), below: false });
  const under = ({ x, z }) => ({ point: new Vector3(x, DESK_TOP - 0.3, z + 0.55), below: true });
  const senderLamp = machine(scene, senderSpot.x, senderSpot.z, '#3f6659');
  anchors[trace.sender.id] = above(senderSpot);

  const links = trace.receivers.map((receiver, i) => {
    const spot = receiverSpots[i];
    anchors[receiver.id] = spot.below ? under(spot) : above(spot);
    return {
      receives: receiver.receives,
      lamp: machine(scene, spot.x, spot.z, '#5d7f74'),
      ...cable(scene, senderSpot, spot),
    };
  });
  const live = links.find((link) => link.receives);

  const pulse = new Mesh(new SphereGeometry(0.16, 12, 10), new MeshBasicMaterial({ color: PALETTE.glow }));
  pulse.visible = false;
  scene.add(pulse);

  return {
    scene,
    anchors,
    /**
     * Shows the trace at `progress` (0..1) along the live cable.
     * `answered` holds the final picture: the receiving machine lit, the other cable dimmed.
     */
    setPulse(progress, answered) {
      const travelling = !answered && progress > 0 && progress < 1;
      pulse.visible = travelling;
      if (travelling) pulse.position.copy(live.curve.getPointAt(progress));
      // The sender blinks while its event is on the wire.
      const blink = travelling && Math.floor(progress * 12) % 2 === 0;
      senderLamp.material.color.set(blink || answered ? PALETTE.glow : LAMP_OFF);
      for (const link of links) {
        const lit = answered && link.receives;
        link.lamp.material.color.set(lit ? PALETTE.glow : LAMP_OFF);
        link.material.color.set(lit ? PALETTE.glow : answered ? CABLE_DIM : CABLE_IDLE);
      }
    },
  };
}
