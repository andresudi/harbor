const FIRST_JUMP_AT = 2.5;
export const DRAGON_JUMP_SECONDS = 7.5;
const JUMP_INTERVAL = DRAGON_JUMP_SECONDS + 10;

/** Harbor clock in seconds. The same dragon alternates between the two landmarks. */
export function dragonPassAt(clock) {
  const sinceFirst = clock - FIRST_JUMP_AT;
  if (sinceFirst < 0) return null;
  const next = Math.floor(sinceFirst / JUMP_INTERVAL);
  const elapsed = sinceFirst - next * JUMP_INTERVAL;
  if (elapsed >= DRAGON_JUMP_SECONDS) return null;
  return { route: next % 2 === 0 ? 'volcano' : 'waterfall', elapsed };
}
