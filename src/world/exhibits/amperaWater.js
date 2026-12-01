import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';

export function buildMusiRiver(towerX, bridgeZ) {
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      lift: { value: 0 },
      pier: { value: new Vector2(towerX, bridgeZ) },
      deep: { value: new Color('#197488') },
      shallows: { value: new Color('#3aa2a4') },
      ripple: { value: new Color('#9cdddd') },
    },
    vertexShader: `
      varying vec2 riverXZ;
      void main() {
        riverXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float time, lift;
      uniform vec2 pier;
      uniform vec3 deep, shallows, ripple;
      varying vec2 riverXZ;
      void main() {
        vec2 p = riverXZ;
        vec2 flow = p + vec2(0., time * 0.30);
        float eddy = sin(flow.x * 4.5 + sin(flow.y * 3.4) * 0.75)
                  * sin(flow.y * 5.9 - flow.x * 1.6);
        float bank = smoothstep(1.45, 2.6, abs(p.x));
        vec3 color = mix(deep, shallows, 0.22 + bank * 0.55 + eddy * 0.12);

        // The displaced crests travel down the channel with the pinisi.
        float crest = sin(flow.x * 21. + sin(flow.y * 4.1 + flow.x * 1.5) * 1.25);
        float patchMask = sin(flow.y * 8.2 + flow.x * 4.5) * sin(flow.x * 11.5 - flow.y * 4.1);
        float current = smoothstep(0.90, 0.998, crest) * smoothstep(0.37, 0.84, patchMask);

        // Rounded distance bands hug the two rectangular concrete piers.
        vec2 pierEdge = abs(vec2(abs(p.x), p.y) - pier) - vec2(0.36, 0.57);
        float distanceToPier = length(max(pierEdge, 0.));
        float ringAt = 0.073 + 0.021 * sin(time * 1.4 + p.y * 6.);
        float ring = 1. - smoothstep(0.014, 0.042, abs(distanceToPier - ringAt));
        float ringBreaks = 0.18 + 0.82 * smoothstep(-0.6, 0.4, sin(p.x * 25. + p.y * 13. - time));
        color = mix(color, ripple, max(current * 0.15, ring * ringBreaks * 0.36));

        float spanShadow = 1. - smoothstep(0.21, 0.61, abs(p.y - pier.y + (0.14 + lift * 0.25)));
        color *= 1. - spanShadow * mix(0.25, 0.13, lift);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(7.05, 4.18).rotateX(-Math.PI / 2), material);
  return {
    mesh,
    update(clock, lift) {
      material.uniforms.time.value = clock;
      material.uniforms.lift.value = lift;
    },
  };
}

export function buildPinisiWake() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: 0 }, foam: { value: new Color('#c7f0eb') } },
    vertexShader: `
      varying vec2 wakeUv;
      varying float riverZ;
      void main() {
        wakeUv = uv;
        riverZ = (modelMatrix * vec4(position, 1.)).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float strength;
      uniform vec3 foam;
      varying vec2 wakeUv;
      varying float riverZ;
      void main() {
        if (abs(riverZ) >= 2.09) discard;
        float alongWake = 1. - wakeUv.y;
        float parting = 0.055 + alongWake * 0.38;
        float arm = 1. - smoothstep(0.016, 0.067, abs(abs(wakeUv.x - 0.5) - parting));
        float taper = smoothstep(0., 0.12, alongWake) * (1. - smoothstep(0.22, 1., alongWake));
        gl_FragColor = vec4(foam, arm * taper * strength * 0.72);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(0.84, 1.15).rotateX(-Math.PI / 2), material);
  mesh.visible = false;
  return {
    mesh,
    update(x, z, yaw, progress) {
      const strength = Math.sin(Math.PI * progress);
      mesh.visible = strength > 0.001;
      if (!mesh.visible) return;
      mesh.position.set(x + Math.sin(yaw) * 0.93, 0.018, z + Math.cos(yaw) * 0.93);
      mesh.rotation.y = yaw;
      mesh.scale.x = 0.85 + progress * 0.40;
      material.uniforms.strength.value = strength;
    },
  };
}
