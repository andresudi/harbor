import { PerspectiveCamera, Vector3 } from 'three';

// The harbor camera never turns: it sits south of the boat, tilted about 24° down,
// so screen-up is always north and a drag direction is a sailing direction.
export const HARBOR_CAMERA = { offset: [0, 18, 26], lookAhead: [0, 0, -14], fov: { landscape: 50, portrait: 62 } };
const FOLLOW_RATE = 6;

// A portrait phone has a narrow horizontal view, so it gets a taller one to
// keep the workshop, the house and the bridge in frame from the start.
export function createCameraRig(aspect, options = HARBOR_CAMERA) {
  const fovFor = (ratio) => ratio < 1 ? options.fov.portrait : options.fov.landscape;
  const offset = new Vector3(...options.offset);
  const lookAhead = new Vector3(...options.lookAhead);
  const portraitLookAhead = new Vector3(...(options.portraitLookAhead ?? options.lookAhead));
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
      camera.position.copy(focus).add(offset);
      camera.lookAt(target.copy(focus).add(camera.aspect < 1 ? portraitLookAhead : lookAhead));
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
