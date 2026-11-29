import { PerspectiveCamera, Vector3 } from 'three';

// The harbor camera never turns: it sits south of the boat, tilted about 24° down,
// so screen-up is always north and a drag direction is a sailing direction.
const FOLLOW_OFFSET = new Vector3(0, 18, 26);
const LOOK_AHEAD = new Vector3(0, 0, -14);
const FOLLOW_RATE = 6;

// A portrait phone has a narrow horizontal view, so it gets a taller one to
// keep the workshop, the house and the bridge in frame from the start.
const fovFor = (aspect) => (aspect < 1 ? 62 : 50);

export function createCameraRig(aspect) {
  const camera = new PerspectiveCamera(fovFor(aspect), aspect, 0.5, 400);
  const focus = new Vector3();
  const target = new Vector3();
  let placed = false;

  return {
    camera,
    /** Keeps the boat in view. `snap` skips the easing (first frame, reduced motion, tests). */
    follow(boat, dt, snap) {
      target.set(boat.x, 0, boat.z);
      if (snap || !placed) focus.copy(target);
      else focus.lerp(target, 1 - Math.exp(-FOLLOW_RATE * dt));
      placed = true;
      camera.position.copy(focus).add(FOLLOW_OFFSET);
      camera.lookAt(target.copy(focus).add(LOOK_AHEAD));
    },
    /** The fixed view of the workshop desk. A portrait screen stands further back to fit the desk's width. */
    desk() {
      const portrait = camera.aspect < 1;
      camera.position.set(0.2, portrait ? 7.5 : 5.5, portrait ? 14.5 : 9);
      camera.lookAt(0.2, 1.7, 0);
    },
    setAspect(next) {
      camera.aspect = next;
      camera.fov = fovFor(next);
      camera.updateProjectionMatrix();
    },
  };
}
