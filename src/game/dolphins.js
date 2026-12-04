// Pure rules for the east mid-ground dolphin pod: small oval cruising clear of nearby boats,
// staggered periodic idle leaps, proximity and bell-triggered synchronized leaps, smooth
// underwater hull avoidance so boats never clip, and reduced-motion stillness. Zero Three.js.

export const DOLPHINS = {
  x: 48.5,
  z: 13,
  rx: 4.8,
  rz: 3.4,
  triggerRadius: 15,
  rearmRadius: 22,
  bellRadius: 22,
  avoidRadius: 7.5,
  syncDuration: 2.35,
  count: 3,
};

export const DOLPHIN_MEMBERS = [
  { id: 'lead', scale: 1.62, phaseOffset: 0.0, radialOffset: 0.45, idleLeapOffset: 0.55, syncDelay: 0.0 },
  { id: 'wing-inner', scale: 1.48, phaseOffset: -0.86, radialOffset: -1.65, idleLeapOffset: 1.45, syncDelay: 0.24 },
  { id: 'wing-outer', scale: 1.38, phaseOffset: -1.56, radialOffset: 1.45, idleLeapOffset: 2.30, syncDelay: 0.48 },
];

const BASE_ANGLE = 0.56 * Math.PI; // Facing gracefully west-northwest across the south camera view
const ORBIT_SPEED = 0.24; // rad/s (~26 s per smooth oval lap)
const IDLE_CYCLE = 3.2;
const IDLE_LEAP_WINDOW = 1.95;
const SYNC_LEAP_WINDOW = 1.70;

const REDUCED_POSES = [
  { xOff: -4.2, zOff: 1.2, heading: Math.PI - 0.16, y: 1.75, pitch: 0.26 },
  { xOff: 0.4, zOff: -1.9, heading: Math.PI - 0.20, y: 2.35, pitch: 0.04 },
  { xOff: 4.0, zOff: 2.0, heading: Math.PI - 0.12, y: 1.35, pitch: -0.30 },
];

const DROPLET_SEEDS = [
  { angle: -0.70, speed: 1.65, lift: 1.75, scale: 0.19 },
  { angle: -0.22, speed: 2.15, lift: 2.15, scale: 0.16 },
  { angle: 0.32, speed: 1.85, lift: 1.85, scale: 0.18 },
  { angle: 0.80, speed: 1.55, lift: 1.50, scale: 0.14 },
];

function smoothstep(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function orbitPoint(desc, theta) {
  const rx = DOLPHINS.rx + desc.radialOffset;
  const rz = DOLPHINS.rz + desc.radialOffset;
  const x = DOLPHINS.x + Math.cos(theta) * rx;
  const z = DOLPHINS.z + Math.sin(theta) * rz;
  const dx = -Math.sin(theta) * rx;
  const dz = Math.cos(theta) * rz;
  return { x, z, heading: Math.atan2(dz, dx), speed: Math.hypot(dx, dz) * ORBIT_SPEED };
}

function emptyMembers() {
  return DOLPHIN_MEMBERS.map((desc) => ({
    id: desc.id,
    x: DOLPHINS.x,
    z: DOLPHINS.z,
    y: 0,
    heading: Math.PI,
    pitch: 0,
    roll: 0,
    scale: desc.scale,
    avoidance: 0,
  }));
}

function emptyRings() {
  return Array.from({ length: DOLPHINS.count * 2 }, () => ({
    x: DOLPHINS.x,
    z: DOLPHINS.z,
    scale: 0,
    opacity: 0,
    active: false,
  }));
}

function emptyDroplets() {
  return Array.from({ length: DOLPHINS.count * 4 }, () => ({
    x: DOLPHINS.x,
    y: -2,
    z: DOLPHINS.z,
    scale: 0,
    active: false,
  }));
}

export function createDolphinPod() {
  return {
    state: 'idle',
    armed: true,
    leaps: 0,
    bellLeaps: 0,
    clock: 0,
    syncElapsed: 0,
    members: emptyMembers(),
    rings: emptyRings(),
    droplets: emptyDroplets(),
  };
}

/** Triggers a celebratory synchronized leap when the visitor rings the bell within 22 u. */
export function triggerDolphinBellLeap(pod, boat, { reducedMotion = false } = {}) {
  if (reducedMotion || !boat || !Number.isFinite(boat.x) || !Number.isFinite(boat.z)) return false;
  const dist = Math.hypot(boat.x - DOLPHINS.x, boat.z - DOLPHINS.z);
  if (dist >= DOLPHINS.bellRadius) return false;
  pod.state = 'sync';
  pod.syncElapsed = 0;
  pod.leaps += 1;
  pod.bellLeaps += 1;
  return true;
}

function computeArc(u, peakHeight, baseY, horizSpeed, windowSec) {
  const sinU = Math.sin(Math.PI * u);
  const y = baseY + (peakHeight - baseY) * sinU;
  const dyDt = ((peakHeight - baseY) * Math.PI * Math.cos(Math.PI * u)) / windowSec;
  const pitch = Math.atan2(dyDt, Math.max(horizSpeed * 2.2, 2.4));
  return { y, pitch };
}

function applyReducedPose(pod) {
  pod.state = 'idle';
  pod.syncElapsed = 0;
  for (let i = 0; i < DOLPHIN_MEMBERS.length; i++) {
    const desc = DOLPHIN_MEMBERS[i];
    const p = REDUCED_POSES[i];
    const m = pod.members[i];
    m.x = DOLPHINS.x + p.xOff;
    m.z = DOLPHINS.z + p.zOff;
    m.y = p.y;
    m.heading = p.heading;
    m.pitch = p.pitch;
    m.roll = 0;
    m.scale = desc.scale;
    m.avoidance = 0;

    const rTake = pod.rings[i * 2];
    rTake.x = m.x;
    rTake.z = m.z;
    rTake.scale = 1.15 * desc.scale;
    rTake.opacity = 0.58;
    rTake.active = true;

    const rEntry = pod.rings[i * 2 + 1];
    rEntry.active = false;
    rEntry.opacity = 0;
    rEntry.scale = 0;
  }
  for (const d of pod.droplets) {
    d.active = false;
    d.scale = 0;
    d.y = -2;
  }
}

export function stepDolphins(pod, { boat = null, dt = 0, reducedMotion = false } = {}) {
  const step = Math.max(0, Number.isFinite(dt) ? dt : 0);

  if (reducedMotion) {
    applyReducedPose(pod);
    return {
      triggered: false,
      state: pod.state,
      armed: pod.armed,
      leaps: pod.leaps,
      bellLeaps: pod.bellLeaps,
      members: pod.members,
      rings: pod.rings,
      droplets: pod.droplets,
    };
  }

  pod.clock += step;

  const hasBoat = Boolean(boat && Number.isFinite(boat.x) && Number.isFinite(boat.z));
  const podDist = hasBoat ? Math.hypot(boat.x - DOLPHINS.x, boat.z - DOLPHINS.z) : Infinity;

  if (!pod.armed && pod.state === 'idle' && podDist > DOLPHINS.rearmRadius) {
    pod.armed = true;
  }

  let triggered = false;
  if (pod.armed && pod.state === 'idle' && podDist < DOLPHINS.triggerRadius) {
    pod.armed = false;
    pod.state = 'sync';
    pod.syncElapsed = 0;
    pod.leaps += 1;
    triggered = true;
  }

  if (pod.state === 'sync') {
    pod.syncElapsed += step;
    if (pod.syncElapsed >= DOLPHINS.syncDuration) {
      pod.state = 'idle';
      pod.syncElapsed = 0;
      if (podDist > DOLPHINS.rearmRadius) pod.armed = true;
    }
  }

  for (let i = 0; i < DOLPHIN_MEMBERS.length; i++) {
    const desc = DOLPHIN_MEMBERS[i];
    const m = pod.members[i];
    const theta = BASE_ANGLE + pod.clock * ORBIT_SPEED + desc.phaseOffset;
    const pos = orbitPoint(desc, theta);

    let rawY = -0.18 + 0.09 * Math.sin(pod.clock * 2.2 + i * 1.9);
    let rawPitch = 0.05 * Math.cos(pod.clock * 2.2 + i * 1.9);
    let leapU = -1;
    let isSyncLeap = false;

    if (pod.state === 'sync') {
      const localU = (pod.syncElapsed - desc.syncDelay) / SYNC_LEAP_WINDOW;
      if (localU > 0 && localU < 1) {
        const arc = computeArc(localU, 3.45, -0.45, pos.speed, SYNC_LEAP_WINDOW);
        rawY = arc.y;
        rawPitch = arc.pitch;
        leapU = localU;
        isSyncLeap = true;
      }
    } else {
      const cycleT = ((pod.clock + desc.idleLeapOffset) % IDLE_CYCLE + IDLE_CYCLE) % IDLE_CYCLE;
      if (cycleT < IDLE_LEAP_WINDOW) {
        const u = cycleT / IDLE_LEAP_WINDOW;
        const arc = computeArc(u, 2.38, -0.36, pos.speed, IDLE_LEAP_WINDOW);
        rawY = arc.y;
        rawPitch = arc.pitch;
        leapU = u;
      }
    }

    // Smooth underwater ducking when the player's hull approaches an individual dolphin.
    const boatDist = hasBoat ? Math.hypot(boat.x - pos.x, boat.z - pos.z) : Infinity;
    const avoidance = 1 - smoothstep((boatDist - 4.0) / (DOLPHINS.avoidRadius - 4.0));
    const y = rawY * (1 - avoidance) + -2.4 * avoidance;
    const pitch = rawPitch * (1 - avoidance) + -0.28 * avoidance;
    const roll = 0.14 * Math.sin(pod.clock * 1.6 + i * 1.4) * (1 - avoidance);

    m.x = pos.x;
    m.z = pos.z;
    m.y = y;
    m.heading = pos.heading;
    m.pitch = pitch;
    m.roll = roll;
    m.scale = desc.scale;
    m.avoidance = avoidance;

    // Takeoff & re-entry surface splash rings.
    const rTake = pod.rings[i * 2];
    const rEntry = pod.rings[i * 2 + 1];
    if (avoidance < 0.5 && leapU >= 0 && leapU < 0.55) {
      const p = leapU / 0.55;
      rTake.x = pos.x - Math.cos(pos.heading) * (p * 1.1);
      rTake.z = pos.z - Math.sin(pos.heading) * (p * 1.1);
      rTake.scale = (0.75 + (isSyncLeap ? 1.35 : 0.95) * smoothstep(p)) * desc.scale;
      rTake.opacity = (isSyncLeap ? 0.72 : 0.58) * (1 - p);
      rTake.active = rTake.opacity > 0.02;
    } else if (avoidance < 0.5 && leapU < 0) {
      // Gentle cruising waterline ring around skimming back.
      rTake.x = pos.x;
      rTake.z = pos.z;
      rTake.scale = (0.85 + 0.08 * Math.sin(pod.clock * 2.0 + i)) * desc.scale;
      rTake.opacity = 0.34 * (1 - avoidance);
      rTake.active = true;
    } else {
      rTake.active = false;
      rTake.opacity = 0;
      rTake.scale = 0;
    }

    if (avoidance < 0.5 && leapU > 0.70 && leapU < 1.0) {
      const p = (leapU - 0.70) / 0.30;
      rEntry.x = pos.x;
      rEntry.z = pos.z;
      rEntry.scale = (0.65 + (isSyncLeap ? 1.55 : 1.05) * smoothstep(p)) * desc.scale;
      rEntry.opacity = (isSyncLeap ? 0.76 : 0.62) * (1 - p);
      rEntry.active = rEntry.opacity > 0.02;
    } else {
      rEntry.active = false;
      rEntry.opacity = 0;
      rEntry.scale = 0;
    }

    // Splash droplets bursting on breach exit and splashdown re-entry.
    const burstExit = leapU > 0.02 && leapU < 0.38 ? (leapU - 0.02) / 0.36 : -1;
    const burstEntry = leapU > 0.76 && leapU < 1.0 ? (leapU - 0.76) / 0.24 : -1;
    const burstP = burstExit >= 0 ? burstExit : burstEntry;

    for (let k = 0; k < 4; k++) {
      const d = pod.droplets[i * 4 + k];
      if (avoidance < 0.5 && burstP >= 0) {
        const seed = DROPLET_SEEDS[k];
        const dir = pos.heading + Math.PI + seed.angle;
        const boost = isSyncLeap ? 1.35 : 1.0;
        const distOut = seed.speed * boost * burstP;
        const height = seed.lift * boost * 4 * burstP * (1 - burstP);
        d.x = pos.x + Math.cos(dir) * distOut;
        d.z = pos.z + Math.sin(dir) * distOut;
        d.y = Math.max(0.05, height);
        d.scale = seed.scale * desc.scale * boost * (1 - 0.45 * burstP);
        d.active = d.scale > 0.02;
      } else {
        d.active = false;
        d.scale = 0;
        d.y = -2;
      }
    }
  }

  return {
    triggered,
    state: pod.state,
    armed: pod.armed,
    leaps: pod.leaps,
    bellLeaps: pod.bellLeaps,
    members: pod.members,
    rings: pod.rings,
    droplets: pod.droplets,
  };
}
