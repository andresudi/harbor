// Unsigned 32-bit LCG. Math.imul keeps the low 32 bits on every browser.
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  return {
    next,
    between: (min, max) => min + (max - min) * next(),
    pick: list => list[Math.floor(next() * list.length)],
    chance: probability => next() < probability,
  };
}
