import {
  Scene, Vector3, WebGLRenderer,
} from 'three';
import * as harborKit from './harborKit.js';
import { stepBoat } from '../game/boat.js';
import { createSteering } from '../game/input.js';
import { EXAMPLE_TRACE, pulseProgress } from '../game/trace.js';
import { buildBoat } from './boatMesh.js';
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
  canvas, reducedMotion, startedAt, onDock, onRadioDone, onContextLost, onResize, variant = 'harbor', quality,
}) {
  const kit = variant === 'island' ? await import('./island/kit.js') : harborKit;
  const { BOAT_START, DOCK, inDockRange, isWater } = kit.layout;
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
  scene.add(boatMesh);

  // The workshop interior is its own scene: entering it is a cut, not a flight through the wall.
  const workshop = buildWorkshop(EXAMPLE_TRACE);
  const point = new Vector3();

  const boat = { ...BOAT_START };
  const steering = createSteering();

  let view = 'harbor';
  let near = false;
  let pulseMs = null; // how long the radio's pulse has been travelling; null when it is not
  let clock = 0; // simulated seconds
  let raf = 0;
  let previous = 0;
  let loadMs = null;
  const frameTimes = [];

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
    harbor.update(dt, { boat, clock });
    stepBoat(boat, steering.vector(), dt, isWater);
    const nowNear = inDockRange(boat.x, boat.z);
    if (nowNear !== near) {
      near = nowNear;
      onDock?.(near);
    }
  }

  function draw(dt, snap) {
    if (view === 'workshop') {
      rig.desk();
      renderer.render(workshop.scene, rig.camera);
      return;
    }
    const bob = reducedMotion ? 0 : Math.sin(clock * 1.9) * 0.08;
    boatMesh.position.set(boat.x, bob, boat.z);
    boatMesh.rotation.y = -boat.heading;
    rig.follow(boat, dt, snap || reducedMotion);
    harbor.beforeRender?.({ camera: rig.camera, boat, dt, snap });
    if (harbor.render) harbor.render();
    else renderer.render(scene, rig.camera);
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
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, harbor.pixelRatioLimit?.() ?? 2);
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(width * ratio), Math.round(height * ratio), false);
    rig.setAspect(width / height);
    harbor.setSize?.(canvas.width, canvas.height);
    draw(0, true);
    onResize?.();
  }

  // --- input -------------------------------------------------------------
  const stop = () => steering.release();
  const listeners = [
    [canvas, 'pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || view !== 'harbor') return;
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      // Synthetic pointers (tests) have no active pointer to capture.
      try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      steering.pointerDown(e.pointerId, e.clientX, e.clientY);
    }],
    [canvas, 'pointermove', (e) => steering.pointerMove(e.pointerId, e.clientX, e.clientY)],
    [canvas, 'pointerup', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'pointercancel', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'lostpointercapture', (e) => steering.pointerUp(e.pointerId)],
    [canvas, 'contextmenu', (e) => e.preventDefault()],
    [canvas, 'keydown', (e) => {
      if (view === 'harbor' && steering.keyDown(e.code)) e.preventDefault();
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
    view = nextView;
    steering.release();
    pulseMs = null;
    workshop.setPulse(0, false);
    if (!reducedMotion) {
      // Restart the fade so the cut between harbor and desk is not a hard flash.
      canvas.classList.remove('fade-in');
      void canvas.offsetWidth;
      canvas.classList.add('fade-in');
    }
    draw(0, true);
  }

  /** Where a machine's name tag belongs: CSS px from the canvas's top-left, and which side of the point. */
  function project(id) {
    const anchor = workshop.anchors[id];
    if (!anchor) return null;
    rig.desk();
    rig.camera.updateMatrixWorld();
    point.copy(anchor.point).project(rig.camera);
    return {
      x: (point.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-point.y * 0.5 + 0.5) * canvas.clientHeight,
      below: anchor.below,
    };
  }

  return {
    enterWorkshop: () => cut('workshop'),
    backToBoat: () => cut('harbor'),
    /** Sends the event down the wire. The caller decides whether a replay is allowed. */
    playRadio() {
      workshop.setPulse(0, false);
      pulseMs = 0;
    },
    project,
    placeBoat(x, z) {
      if (variant !== 'island' || !Number.isFinite(x) || !Number.isFinite(z) || !isWater(x, z)) return false;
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
        dock: { x: DOCK.x, z: DOCK.z },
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
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
      for (const [target, type, handler] of listeners) target.removeEventListener(type, handler);
      harbor.dispose?.();
      // Drop resources also when context loss takes the visitor back to the profile.
      const geometries = new Set(), materials = new Set();
      for (const root of [scene, workshop.scene]) root.traverse((obj) => {
        if (obj.geometry) geometries.add(obj.geometry);
        for (const material of [obj.material].flat()) if (material) materials.add(material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
