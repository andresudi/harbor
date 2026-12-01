export const WARMUP_FRAMES = 30;
export const SAMPLE_FRAMES = 90;
export const SPIKE_MS = 250;
// A frame slower than this misses 40 fps. On a 60 Hz screen every skipped frame shows as about
// 33 ms and counts; a 48 or 50 Hz display that keeps up (21 or 20 ms) does not.
export const SLOW_MS = 25;
// When this share of the frames is slow, the high tier's judder costs more than its looks.
export const SLOW_SHARE = 0.25;

export function nextTier(current, frameTimesMs, forced = null) {
  if (forced) return forced;
  if (current === 'low' || frameTimesMs.length < WARMUP_FRAMES + SAMPLE_FRAMES) return current;
  const samples = frameTimesMs.slice(WARMUP_FRAMES).filter(ms => ms <= SPIKE_MS);
  if (samples.length < SAMPLE_FRAMES) return current;
  const slow = samples.filter(ms => ms > SLOW_MS).length;
  return slow >= SLOW_SHARE * samples.length ? 'low' : current;
}

const DECIDE_EVERY = 30;

/**
 * Watches the frames for as long as the visitor sails: a warm-up, then a rolling window of the
 * latest SAMPLE_FRAMES frames, so a slowdown later on still counts. Spikes are left out before
 * they enter the window, so frequent long hitches cannot keep the window short for good.
 * add(ms) is true on the frame the device should drop to low.
 */
export function createTierWatch() {
  const samples = [];
  let frames = 0;
  return {
    reset() { samples.length = 0; frames = 0; },
    add(ms) {
      if (ms > SPIKE_MS) return false;
      samples.push(ms);
      frames += 1;
      if (samples.length > WARMUP_FRAMES + SAMPLE_FRAMES) samples.splice(WARMUP_FRAMES, 1);
      return frames % DECIDE_EVERY === 0 && nextTier('high', samples) === 'low';
    },
  };
}
