// Turns a held drag or held keys into a steering vector on the water plane.
// Screen right is +x (east) and screen down is +z (south), because the camera never turns.

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

const DEAD_ZONE = 3; // px: a touch that has not moved yet is not a direction
const FULL_SPEED = 30; // px of drag that reaches full speed

export function createSteering() {
  const held = new Set();
  let drag = null;

  return {
    pointerDown(id, x, y, pointerType) {
      // The first finger steers; any other is ignored until it lifts.
      if (!drag) drag = { id, pointerType, startX: x, startY: y, x, y };
    },
    pointerMove(id, x, y) {
      if (drag?.id === id) {
        drag.x = x;
        drag.y = y;
      }
    },
    pointerUp(id) {
      if (drag?.id === id) drag = null;
    },
    /** @returns {boolean} whether the key steers, so the caller can stop the page from scrolling */
    keyDown(code) {
      if (!KEYS[code]) return false;
      held.add(KEYS[code]);
      return true;
    },
    keyUp(code) {
      if (!KEYS[code]) return false;
      held.delete(KEYS[code]);
      return true;
    },
    release() {
      drag = null;
      held.clear();
    },
    isTouchDrag() {
      return drag?.pointerType === 'touch';
    },
    /** @returns {[number, number]} [x, z], length 0..1 */
    vector() {
      if (drag) {
        const dx = drag.x - drag.startX;
        const dy = drag.y - drag.startY;
        const length = Math.hypot(dx, dy);
        if (length < DEAD_ZONE) return [0, 0];
        const scale = Math.max(FULL_SPEED, length);
        return [dx / scale, dy / scale];
      }
      const x = Number(held.has('right')) - Number(held.has('left'));
      const z = Number(held.has('down')) - Number(held.has('up'));
      const length = Math.max(1, Math.hypot(x, z));
      return [x / length, z / length];
    },
    /** @returns {{x: number, y: number} | null} where the current drag started, in client px */
    origin() {
      return drag ? { x: drag.startX, y: drag.startY } : null;
    },
  };
}
