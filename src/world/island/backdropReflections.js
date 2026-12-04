import { Color, DoubleSide, LinearFilter, Matrix4, Mesh, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';

const LANDMARKS = [
  ['volcanic-islets', '#ffffff'],
  ['volcano-massif', '#ffffff'],
  ['volcano-caldera-lava', '#ebc5a6'],
  ['cliffs-rock', '#ffffff'],
  ['cliffs-waterfall', '#9ac5db'],
];

const vertexShader = /* glsl */`
  uniform vec3 uTint;
  varying vec3 vTint;
  varying float vDepth;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vDepth = -world.y;
    vTint = uTint;
    #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
      vTint *= color.rgb;
    #endif
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */`
  varying vec3 vTint;
  varying float vDepth;
  void main() {
    if (vDepth < 0.0) discard;
    float coverage = 1.0 - 0.28 * smoothstep(1.0, 26.0, vDepth);
    // Premultiplied so filtering at a silhouette's edge does not darken the water.
    gl_FragColor = vec4(vTint * coverage, coverage);
  }
`;

/** Draw just the static landmarks below the waterline. The sea shades and ripples their image. */
export function buildBackdropReflections(scene) {
  const backdrop = new Scene();
  const mirror = new Matrix4().makeScale(1, -1.04, 1);
  for (const [name, tint] of LANDMARKS) {
    const source = scene.getObjectByName(name);
    if (!source) continue;
    source.updateWorldMatrix(true, false);
    const surface = new Mesh(source.geometry, new ShaderMaterial({
      uniforms: { uTint: { value: new Color(tint) } },
      vertexColors: source.geometry.hasAttribute('color'),
      vertexShader, fragmentShader, side: DoubleSide, toneMapped: false,
      polygonOffset: source.material.polygonOffset,
      polygonOffsetFactor: source.material.polygonOffsetFactor,
      polygonOffsetUnits: source.material.polygonOffsetUnits,
    }));
    surface.name = name;
    surface.matrixAutoUpdate = false;
    surface.matrix.multiplyMatrices(mirror, source.matrixWorld);
    surface.matrixWorldNeedsUpdate = true;
    backdrop.add(surface);
  }

  const target = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter });
  const view = new Matrix4(), projection = new Matrix4();
  const clearColor = new Color();
  let dirty = true;

  return {
    texture: target.texture,
    setSize(width, height, tier) {
      const limit = tier === 'high' ? 960 : 640;
      const scale = Math.min(1, limit / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
      if (w === target.width && h === target.height) return;
      target.setSize(w, h);
      dirty = true;
    },
    render(renderer, camera) {
      camera.updateMatrixWorld();
      if (!dirty && view.equals(camera.matrixWorld) && projection.equals(camera.projectionMatrix)) return;
      const previousTarget = renderer.getRenderTarget();
      const previousAlpha = renderer.getClearAlpha();
      const autoClear = renderer.autoClear;
      renderer.getClearColor(clearColor);
      try {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0, 0);
        renderer.autoClear = false;
        renderer.clear();
        renderer.render(backdrop, camera);
        view.copy(camera.matrixWorld);
        projection.copy(camera.projectionMatrix);
        dirty = false;
      } finally {
        renderer.autoClear = autoClear;
        renderer.setClearColor(clearColor, previousAlpha);
        renderer.setRenderTarget(previousTarget);
      }
    },
    dispose() {
      target.dispose();
      // The main scene owns the shared vertex buffers.
      for (const surface of backdrop.children) surface.material.dispose();
    },
  };
}
