import {
  Scene, Vector3, WebGLRenderer,
} from 'three';
import * as kit from './island/kit.js';
import { EXHIBIT_LOADERS } from './exhibits/registry.js';
import { createExhibitLoader } from './exhibits/loader.js';
import { exhibitsAt } from '../game/catalog.js';
import { planRoute, stepAutopilot } from '../game/autopilot.js';
import { bellPose, createBellState, ringBell as applyRingBell } from '../game/bell.js';
import { stepBoat } from '../game/boat.js';
import { createSteering } from '../game/input.js';
import { EXAMPLE_TRACE, pulseProgress } from '../game/trace.js';
import { buildBoat } from './boatMesh.js';
import { createBoatPose, stepBoatPose } from '../game/boatPose.js';
import { sailDepth } from '../game/sailWind.js';
import { buildWorkshop } from './workshopScene.js';
import { createCameraRig } from './cameraRig.js';

const MAX_FRAME = 0.1; // seconds; a longer gap (tab was in the background) is not replayed
const TEST_STEP = 16; // ms per simulation step in advance()
let worlds = 0;

/**
 * Builds the 3D world on `canvas`. Throws Error('webgl-unavailable') when the
 * browser cannot give us a WebGL context.
 */
export async function createWorld({
  canvas,
  exhibitContainer,
  reducedMotion,
  startedAt,
  onDock,
  onRadioDone,
  onOpenProject,
  onAutopilotArrive,
  onAutopilotCancel,
  onContextLost,
  onResize,
  onBoatFrame,
  onFirstTouchSteer,
  quality,
}) {
  const variant = 'island';
  const { BOAT_START, DOCK, PLACES, isWater, nearestPlace } = kit.layout;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    throw new Error('webgl-unavailable');
  }
  worlds += 1;

  const scene = new Scene();
  const rig = createCameraRig(1, kit.camera);
  const buildStart = performance.now();
  const harbor = kit.setup({ renderer, scene, reducedMotion, camera: rig.camera, quality });
  const buildMs = Math.round(performance.now() - buildStart);

  const boatMesh = buildBoat(kit.boat);
  boatMesh.scale.setScalar(kit.boat?.scale ?? 1);
  const boatBell = boatMesh.getObjectByName('boat-bell');
  boatMesh.rotation.order = 'YXZ'; // turn to the heading first, then lean about the boat's own length
  scene.add(boatMesh);

  // The workshop interior is its own scene: entering it is a cut, not a flight through the wall.
  const workshop = buildWorkshop(EXAMPLE_TRACE, { toneMapped: true });
  const point = new Vector3();

  // The project exhibits' code arrives after the harbor is on screen; a scene is built on first visit.
  const exhibitLoader = createExhibitLoader(EXHIBIT_LOADERS);
  let disposed = false;
  const exhibits = new Map([
    ['workshop', {
      scene: workshop.scene,
      enter() {
        pulseMs = null;
        workshop.setPulse(0, false);
      },
      exit() {
        pulseMs = null;
        workshop.setPulse(0, false);
      },
      render() {
        rig.desk();
        renderer.render(workshop.scene, rig.camera);
      },
    }],
  ]);

  function getOrCreateExhibit(id) {
    if (exhibits.has(id)) return exhibits.get(id);
    const factory = exhibitLoader.get(id);
    if (!factory) return null;
    const exhibit = factory({ reducedMotion, onOpenProject });
    exhibits.set(id, exhibit);
    return exhibit;
  }

  const boat = { ...BOAT_START };
  const steering = createSteering();
  let hasTouchSteered = false;

  let view = 'harbor';
  let near = false;
  let nearPlace = null;
  let autopilot = null; // { place, route }
  let bellState = createBellState();
  const boatPose = createBoatPose(boat.heading);
  let audioCtx = null;
  let pulseMs = null; // how long the radio's pulse has been travelling; null when it is not

  function playBellChime() {
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      audioCtx ??= new AudioCtor();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      for (const [freq, gainPeak, duration] of [[880, 0.12, 0.42], [1760, 0.05, 0.25]]) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(gainPeak, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration);
      }
    } catch {
      // Muted or unavailable Web Audio still gets full visual bell and fisherman feedback.
    }
  }
  let clock = 0; // simulated seconds
  let raf = 0;
  let previous = 0;
  let loadMs = null;
  const frameTimes = [];

  function syncDock() {
    const nextPlace = nearestPlace(boat.x, boat.z);
    const nextNear = Boolean(nextPlace);
    if (nextNear !== near || nextPlace !== nearPlace) {
      near = nextNear;
      nearPlace = nextPlace;
      // The exhibits on this pier are the ones the visitor may open next.
      if (nearPlace) exhibitLoader.prioritize(exhibitsAt(nearPlace));
      onDock?.({ near, place: nearPlace });
    }
  }

  function cancelAutopilot() {
    if (!autopilot) return;
    autopilot = null;
    onAutopilotCancel?.();
  }

  function simulate(dt) {
    clock += dt;
    if (view === 'workshop') {
      if (pulseMs === null) return;
      pulseMs += dt * 1000;
      const progress = pulseProgress(pulseMs, reducedMotion);
      if (progress < 1) {
        workshop.setPulse(progress, false);
        return;
      }
      pulseMs = null;
      workshop.setPulse(1, true);
      onRadioDone?.();
      return;
    }
    if (view !== 'harbor') {
      exhibits.get(view)?.update?.(dt, clock);
      return;
    }
    harbor.update(dt, { boat, clock });

    const manual = steering.vector();
    if (manual[0] || manual[1]) {
      cancelAutopilot();
      const { x, z } = boat;
      stepBoat(boat, manual, dt, isWater);
      if (!hasTouchSteered && steering.isTouchDrag() && (boat.x !== x || boat.z !== z)) {
        hasTouchSteered = true;
        onFirstTouchSteer?.();
      }
    } else if (autopilot) {
      const step = stepAutopilot(autopilot.route, boat);
      autopilot.route = step.remaining;
      if (step.arrived) {
        const targetPlace = autopilot.place;
        autopilot = null;
        syncDock();
        onAutopilotArrive?.(targetPlace);
        return;
      }
      stepBoat(boat, step.vector, dt, isWater);
    }
    stepBoatPose(boatPose, { ...boat, dt, reducedMotion });

    syncDock();
  }

  function draw(dt, snap) {
    harbor.updateDestinationLantern?.({ boat, clock, destination: autopilot?.place });
    if (view !== 'harbor') {
      const exhibit = exhibits.get(view);
      if (exhibit?.render) exhibit.render(renderer, rig.camera);
      else if (exhibit?.scene) renderer.render(exhibit.scene, rig.camera);
      return;
    }
    const bob = reducedMotion ? 0 : Math.sin(clock * 1.9) * 0.08;
    boatMesh.position.set(boat.x, bob, boat.z);
    boatMesh.rotation.y = -boat.heading;
    boatMesh.rotation.x = boatPose.heel;
    boatMesh.userData.blowSail({ clock, fill: boatPose.fill, reducedMotion });
    if (boatBell) boatBell.rotation.z = bellPose(bellState, clock, reducedMotion).angle;
    rig.follow(boat, dt, snap || reducedMotion);
    harbor.beforeRender?.({ camera: rig.camera, boat, dt, snap, clock });
    if (harbor.render) harbor.render();
    else renderer.render(scene, rig.camera);
    onBoatFrame?.(projectBoat, boat);
    if (loadMs === null && startedAt) loadMs = Math.round(performance.now() - startedAt);
  }

  function frame(now) {
    const elapsed = (now - previous) / 1000;
    previous = now;
    if (view === 'harbor' && harbor.sampleFrame?.(elapsed * 1000)) resize();
    frameTimes.push(elapsed);
    if (frameTimes.length > 60) frameTimes.shift();
    const dt = Math.min(MAX_FRAME, elapsed);
    simulate(dt);
    draw(dt, false);
    // The harbor is on screen: from now on the exhibits may load, one at a time.
    exhibitLoader.start();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    // Rebuilding the buffers makes the next frames slow for a reason that is not the device's
    // pace, so the tier watch starts again with a fresh warm-up.
    harbor.resetSamples?.();
    const ratio = Math.min(window.devicePixelRatio || 1, harbor.pixelRatioLimit?.() ?? 2);
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
    rig.setAspect(width / height);
    harbor.setSize?.(canvas.width, canvas.height);
    for (const exhibit of exhibits.values()) exhibit.resize?.(width, height, rig.camera);
    draw(0, true);
    onResize?.();
  }

  // --- input -------------------------------------------------------------
  const stop = () => steering.release();
  const listeners = [
    [canvas, 'pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || view !== 'harbor') return;
      e.preventDefault();
      cancelAutopilot();
      canvas.focus({ preventScroll: true });
      // Synthetic pointers (tests) have no active pointer to capture.
      try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      steering.pointerDown(e.pointerId, e.clientX, e.clientY, e.pointerType);
    }],
    [canvas, 'pointermove', (e) => steering.pointerMove(e.pointerId, e.clientX, e.clientY)],
    [canvas, 'pointerup', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'pointercancel', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'lostpointercapture', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'contextmenu', (e) => e.preventDefault()],
    [canvas, 'keydown', (e) => {
      if (view === 'harbor' && steering.keyDown(e.code)) {
        cancelAutopilot();
        e.preventDefault();
      }
    }],
    [canvas, 'keyup', (e) => {
      if (steering.keyUp(e.code)) e.preventDefault();
    }],
    // Anything that takes the visitor's attention away must stop the boat.
    [canvas, 'blur', stop],
    [window, 'blur', stop],
    [document, 'visibilitychange', () => {
      previous = performance.now();
      frameTimes.length = 0;
      harbor.resetSamples?.();
      if (document.hidden) stop();
    }],
    [canvas, 'webglcontextlost', (e) => {
      e.preventDefault();
      onContextLost?.();
    }],
  ];
  for (const [target, type, handler] of listeners) target.addEventListener(type, handler);

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function cut(nextView) {
    if (view !== 'harbor' && view !== nextView) {
      const prev = exhibits.get(view);
      prev?.exit?.();
      prev?.unmount?.();
    }
    view = nextView;
    steering.release();
    autopilot = null;
    if (view !== 'harbor') {
      const next = getOrCreateExhibit(view);
      if (exhibitContainer) next?.mount?.(exhibitContainer, { canvas });
      next?.enter?.();
    } else {
      pulseMs = null;
      workshop.setPulse(0, false);
    }
    if (!reducedMotion) {
      // Restart the fade so the cut between harbor and an exhibit is not a hard flash.
      canvas.classList.remove('fade-in');
      void canvas.offsetWidth;
      canvas.classList.add('fade-in');
    }
    draw(0, true);
  }

  function projectPoint(anchor) {
    point.copy(anchor).project(rig.camera);
    return {
      x: (point.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-point.y * 0.5 + 0.5) * canvas.clientHeight,
    };
  }

  function projectBoat() {
    return projectPoint(boatMesh.position);
  }

  /** Where a machine's name tag belongs: CSS px from the canvas's top-left, and which side of the point. */
  function project(id) {
    const anchor = workshop.anchors[id];
    if (!anchor) return null;
    rig.desk();
    rig.camera.updateMatrixWorld();
    return { ...projectPoint(anchor.point), below: anchor.below };
  }

  const exhibitReady = (id) => exhibits.has(id) || exhibitLoader.get(id) !== null;

  return {
    registerExhibit(id, exhibit) {
      exhibits.set(id, exhibit);
    },
    hasExhibit(id) {
      return exhibits.has(id) || exhibitLoader.has(id);
    },
    /** True once the exhibit's code is here, so entering it is immediate. */
    exhibitReady,
    /** Resolves true once the exhibit's code is here; false if it cannot load or the world is gone. */
    prepareExhibit(id) {
      if (exhibitReady(id)) return Promise.resolve(true);
      return exhibitLoader.load(id).then(() => !disposed, () => false);
    },
    enterWorkshop: () => cut('workshop'),
    enterExhibit: (id) => {
      if (!exhibitReady(id)) return false;
      cut(id);
      return true;
    },
    backToBoat: () => cut('harbor'),
    /** Sends the event down the wire. The caller decides whether a replay is allowed. */
    playRadio() {
      workshop.setPulse(0, false);
      pulseMs = 0;
    },
    ringBell() {
      if (variant !== 'island' || view !== 'harbor') return { rung: false, greeted: false };
      const fisherman = harbor.snapshot?.().fisherman ?? null;
      const result = applyRingBell(bellState, { clock, boat, fisherman });
      if (!result.rung) return { rung: false, greeted: false };
      bellState = result.state;
      if (result.greeted) harbor.triggerFishermanWave?.(clock);
      harbor.triggerDolphinLeap?.(boat);
      playBellChime();
      draw(0, true);
      return { rung: true, greeted: result.greeted };
    },
    /** Sails the boat to `PLACES[placeId].dock`, or jumps immediately under reduced motion. */
    startAutopilot(placeId) {
      if (variant !== 'island' || !PLACES?.[placeId]) return false;
      if (view !== 'harbor') cut('harbor');
      steering.release();
      if (reducedMotion) {
        const place = PLACES[placeId];
        boat.x = place.dock.x;
        boat.z = place.dock.z;
        boat.heading = Math.atan2(place.z - place.dock.z, place.x - place.dock.x);
        autopilot = null;
        syncDock();
        draw(0, true);
        onAutopilotArrive?.(placeId);
        return true;
      }
      const route = planRoute(boat, placeId, isWater);
      if (!route) return false;
      autopilot = { place: placeId, route };
      // Already within arrival range: finish right away instead of spinning a frame.
      if (stepAutopilot(route, boat).arrived) {
        autopilot = null;
        syncDock();
        onAutopilotArrive?.(placeId);
      }
      return true;
    },
    cancelAutopilot,
    project,
    placeBoat(x, z) {
      if (variant !== 'island' || !Number.isFinite(x) || !Number.isFinite(z) || !isWater(x, z)) return false;
      autopilot = null;
      Object.assign(boat, { x, z });
      simulate(0);
      draw(0, true);
      return true;
    },
    resume() {
      if (raf) return;
      previous = performance.now();
      raf = requestAnimationFrame(frame);
    },
    pause() {
      cancelAnimationFrame(raf);
      raf = 0;
      stop();
    },
    /** Test hook: run the simulation forward without waiting for real frames. */
    advance(ms) {
      for (let done = 0; done < ms; done += TEST_STEP) simulate(Math.min(TEST_STEP, ms - done) / 1000);
      draw(0, true);
    },
    snapshot() {
      const average = frameTimes.reduce((sum, t) => sum + t, 0) / (frameTimes.length || 1);
      return {
        view,
        aspect: rig.camera.aspect,
        anchors: view === 'workshop'
          ? Object.fromEntries(Object.keys(workshop.anchors).map((id) => [id, project(id)]))
          : {},
        boat: { x: boat.x, z: boat.z, heading: boat.heading },
        boatLook: {
          sailFill: boatPose.fill,
          heel: boatPose.heel,
          // Depth of the cloth at the heart of the sail, right now.
          sailBelly: sailDepth(0, 0.55, { clock, fill: boatPose.fill, reducedMotion }),
        },
        dock: { x: DOCK.x, z: DOCK.z },
        nearPlace,
        autopilot: autopilot?.place ?? null,
        bell: {
          rings: bellState.rings,
          greetings: bellState.greetings,
          ...bellPose(bellState, clock, reducedMotion),
        },
        exhibits: [...new Set([...exhibits.keys(), ...exhibitLoader.ids()])],
        exhibitsLoaded: exhibitLoader.loaded(),
        exhibit: view !== 'harbor' ? (exhibits.get(view)?.snapshot?.() ?? null) : null,
        coordinates: 'x east, z south',
        landmarks: harbor.names,
        variant,
        buildMs,
        ...harbor.snapshot(),
        shadows: { enabled: renderer.shadowMap.enabled, autoUpdate: renderer.shadowMap.autoUpdate },
        worlds,
        reducedMotion,
        loadMs,
        fps: average ? Math.round(1 / average) : 0,
      };
    },
    dispose() {
      disposed = true;
      exhibitLoader.stop();
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
      for (const [target, type, handler] of listeners) target.removeEventListener(type, handler);
      harbor.dispose?.();
      for (const exhibit of exhibits.values()) {
        exhibit.unmount?.();
        exhibit.dispose?.();
      }
      audioCtx?.close?.().catch(() => {});
      // Drop resources also when context loss takes the visitor back to the profile.
      const geometries = new Set(), materials = new Set();
      const roots = [scene, ...[...exhibits.values()].map((e) => e.scene).filter(Boolean)];
      for (const root of roots) root.traverse((obj) => {
        if (obj.geometry) geometries.add(obj.geometry);
        for (const material of [obj.material].flat()) if (material) materials.add(material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
