export const WARMUP_FRAMES = 30;
export const SAMPLE_FRAMES = 90;
export const SPIKE_MS = 250;
export const LOW_BELOW_FPS = 30;

export function nextTier(current, frameTimesMs, forced = null) {
  if (forced) return forced;
  if (current === 'low' || frameTimesMs.length < WARMUP_FRAMES + SAMPLE_FRAMES) return current;
  const samples = frameTimesMs.slice(WARMUP_FRAMES).filter(ms => ms <= SPIKE_MS);
  if (samples.length < SAMPLE_FRAMES) return current;
  samples.sort((a, b) => a - b);
  const middle = Math.floor(samples.length / 2);
  const median = (samples[middle] + samples[Math.floor((samples.length - 1) / 2)]) / 2;
  return median > 1000 / LOW_BELOW_FPS ? 'low' : current;
}
