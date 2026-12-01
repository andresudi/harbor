import { DepthTexture } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createRandom } from '../../game/random.js';

// AO and its denoise are most of a high-tier frame's GPU time; the blend upsamples this half-size result.
class HalfSizeGTAOPass extends GTAOPass {
  setSize(width, height) {
    super.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }
}

/** Width and height are physical drawing-buffer pixels, including DPR. */
export function createPost({ renderer, scene, camera, width, height }) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.setSize(width, height);
  const scenePass = new RenderPass(scene, camera);
  // Read the original fragments' depth so waves and cutaway buildings cast matching AO.
  for (const buffer of [composer.readBuffer, composer.writeBuffer]) {
    buffer.depthTexture = new DepthTexture(width, height);
  }
  const ao = new HalfSizeGTAOPass(scene, camera, width, height,
    { depthTexture: composer.readBuffer.depthTexture },
    { radius: 1.1, thickness: 0.65, samples: 9 }, { samples: 8, radius: 4 });
  ao.blendIntensity = 1;
  // Seed the denoiser's sampling angles for a consistent still image on reload.
  const random = createRandom(391);
  const noise = ao.pdNoiseTexture.image.data;
  for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(256 * random.next());
  ao.pdNoiseTexture.needsUpdate = true;
  const horizontal = new ShaderPass(HorizontalTiltShiftShader);
  const vertical = new ShaderPass(VerticalTiltShiftShader);
  horizontal.uniforms.r.value = vertical.uniforms.r.value = 0.45;
  const output = new OutputPass();
  // The composer draws into its own render targets, which skip the canvas's multisampling;
  // without this pass every edge on the high tier is jagged. FXAA runs on the final sRGB image.
  const fxaa = new ShaderPass(FXAAShader);
  for (const pass of [scenePass, ao, horizontal, vertical, output, fxaa]) composer.addPass(pass);

  function setSize(w, h) {
    composer.setSize(w, h);
    horizontal.uniforms.h.value = 1 / w;
    vertical.uniforms.v.value = 1 / h;
    fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
  }
  setSize(width, height);
  return {
    setSize,
    antialiased: true,
    size: () => [composer.readBuffer.width, composer.readBuffer.height],
    aoSize: () => [ao.gtaoRenderTarget.width, ao.gtaoRenderTarget.height],
    render() {
      if (ao.depthTexture !== composer.readBuffer.depthTexture) ao.setGBuffer(composer.readBuffer.depthTexture);
      composer.render();
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose();
      // Three r187 leaves these two materials out of GTAOPass.dispose().
      ao.gtaoMaterial.dispose();
      ao.blendMaterial.dispose();
      composer.dispose();
    },
  };
}
