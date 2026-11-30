// Pure rules for the southwest whale family: pod placement, calm breathing & spout rhythm,
// one-dive-per-visit approach trigger with hysteresis, staggered mother->calves dive curves,
// and expanding surface ripples. Zero Three.js imports; nothing here blocks boat sailing.

export const WHALE_POD = [
  { id: 'mother', x: -24.5, z: 18.5, heading: 0.16, scale: 1.40, diveDelay: 0 },
  { id: 'calf-back', x: -17.0, z: 15.2, heading: Math.PI - 0.62, scale: 0.56, diveDelay: 0.45 },
  { id: 'calf-front', x: -16.2, z: 21.4, heading: 0.30, scale: 0.56, diveDelay: 0.85 },
];

export const WHALE_TRIGGER_RADIUS = 13;
export const WHALE_REARM_RADIUS = 22;
export const WHALE_DIVE_DURATION = 5.4;

const INDIVIDUAL_DIVE_WINDOW = 4.0;
const SPOUT_CYCLE = 5.5;
const DIVE_RIPPLE_ANCHORS = [
  { x: -25.5, z: 22.8, delay: 0.15 },
  { x: -21.2, z: 20.0, delay: 0.65 },
];

function smoothstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function restingMembers() {
  return WHALE_POD.map((desc) => ({
    id: desc.id,
    x: desc.x,
    z: desc.z,
    heading: desc.heading,
    scale: desc.scale,
    yOffset: 0,
    pitch: 0,
    spoutScale: desc.id === 'mother' ? 0.85 : 0,
    spoutOpacity: desc.id === 'mother' ? 0.85 : 0,
    ringScale: 1,
    ringOpacity: 0.66,
  }));
}

function emptyDiveRipples() {
  return DIVE_RIPPLE_ANCHORS.map(({ x, z }) => ({
    x, z, radius: 2.0, opacity: 0, active: false,
  }));
}

export function createWhaleFamily() {
  return {
    state: 'idle',
    armed: true,
    dives: 0,
    clock: 0,
    diveElapsed: 0,
    members: restingMembers(),
    diveRipples: emptyDiveRipples(),
  };
}

/** Smooth arch-up -> nose-down submerge -> gentle resurface over u in [0, 1]. */
function divePose(u, scale) {
  if (u <= 0 || u >= 1) return { yOffset: 0, pitch: 0 };
  if (u < 0.15) {
    const p = smoothstep(u / 0.15);
    return { yOffset: 0.24 * scale * p, pitch: 0.16 * p };
  }
  if (u < 0.55) {
    const p = smoothstep((u - 0.15) / 0.4);
    return {
      yOffset: (0.24 - 2.94 * p) * scale,
      pitch: 0.16 - 0.64 * p,
    };
  }
  if (u < 0.72) {
    const p = (u - 0.55) / 0.17;
    return {
      yOffset: -2.7 * scale,
      pitch: -0.48 + 0.54 * smoothstep(p),
    };
  }
  const p = smoothstep((u - 0.72) / 0.28);
  return {
    yOffset: -2.7 * scale * (1 - p),
    pitch: 0.06 * (1 - p),
  };
}

export function stepWhaleFamily(pod, { boat = null, dt = 0, reducedMotion = false } = {}) {
  const step = Math.max(0, dt);

  if (reducedMotion) {
    pod.state = 'idle';
    pod.diveElapsed = 0;
    const rest = restingMembers();
    for (let i = 0; i < WHALE_POD.length; i++) Object.assign(pod.members[i], rest[i]);
    for (const r of pod.diveRipples) {
      r.active = false;
      r.opacity = 0;
    }
    return {
      triggered: false,
      state: pod.state,
      armed: pod.armed,
      dives: pod.dives,
      members: pod.members,
      diveRipples: pod.diveRipples,
    };
  }

  pod.clock += step;

  const mother = WHALE_POD[0];
  const dist = boat && typeof boat.x === 'number' && typeof boat.z === 'number'
    ? Math.hypot(boat.x - mother.x, boat.z - mother.z)
    : Infinity;

  if (!pod.armed && pod.state === 'idle' && dist > WHALE_REARM_RADIUS) {
    pod.armed = true;
  }

  let triggered = false;
  if (pod.armed && pod.state === 'idle' && dist < WHALE_TRIGGER_RADIUS) {
    pod.armed = false;
    pod.state = 'diving';
    pod.dives += 1;
    pod.diveElapsed = 0;
    triggered = true;
  }

  if (pod.state === 'diving') {
    pod.diveElapsed += step;
    if (pod.diveElapsed >= WHALE_DIVE_DURATION) {
      pod.state = 'idle';
      pod.diveElapsed = 0;
      if (dist > WHALE_REARM_RADIUS) pod.armed = true;
    }
  }

  const spoutWave = 0.5 + 0.5 * Math.sin((pod.clock / SPOUT_CYCLE) * Math.PI * 2);

  for (let i = 0; i < WHALE_POD.length; i++) {
    const desc = WHALE_POD[i];
    const member = pod.members[i];
    const idleBob = 0.09 * desc.scale * Math.sin(pod.clock * 1.15 + i * 1.3);
    const idlePitch = 0.035 * Math.cos(pod.clock * 0.95 + i * 1.1);

    if (pod.state === 'diving') {
      const localU = (pod.diveElapsed - desc.diveDelay) / INDIVIDUAL_DIVE_WINDOW;
      const pose = divePose(localU, desc.scale);
      member.yOffset = pose.yOffset;
      member.pitch = pose.pitch;
      member.spoutScale = 0;
      member.spoutOpacity = 0;
      const submerged = Math.max(0, Math.min(1, -pose.yOffset / (1.8 * desc.scale)));
      member.ringScale = 1 + 0.30 * submerged;
      member.ringOpacity = 0.66 * (1 - 0.75 * submerged);
    } else {
      member.yOffset = idleBob;
      member.pitch = idlePitch;
      member.spoutScale = desc.id === 'mother' ? 0.55 + 0.45 * spoutWave : 0;
      member.spoutOpacity = desc.id === 'mother' ? 0.68 + 0.28 * spoutWave : 0;
      member.ringScale = 1 + 0.035 * Math.sin(pod.clock * 1.5 + i * 1.7);
      member.ringOpacity = 0.66;
    }
  }

  for (let i = 0; i < DIVE_RIPPLE_ANCHORS.length; i++) {
    const anchor = DIVE_RIPPLE_ANCHORS[i];
    const ripple = pod.diveRipples[i];
    if (pod.state === 'diving') {
      const p = (pod.diveElapsed - anchor.delay) / (WHALE_DIVE_DURATION - anchor.delay);
      if (p > 0 && p < 1) {
        ripple.radius = 2.0 + 4.8 * smoothstep(p);
        ripple.opacity = 0.52 * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (1 - p);
        ripple.active = ripple.opacity > 0.01;
      } else {
        ripple.active = false;
        ripple.opacity = 0;
      }
    } else {
      ripple.active = false;
      ripple.opacity = 0;
    }
  }

  return {
    triggered,
    state: pod.state,
    armed: pod.armed,
    dives: pod.dives,
    members: pod.members,
    diveRipples: pod.diveRipples,
  };
}
