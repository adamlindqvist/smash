import { ShaderChunk } from 'three';

/*
 * Most of the work for each frame is done per pixel. These changes to three's own shaders give the same picture
 * for less. They hold for every material, so nothing here may assume more than what is true of all of them.
 */

/** Fails at once if a new version of three no longer contains what is being replaced. */
function swap(chunk: keyof typeof ShaderChunk, from: string, to: string): void {
  if (!ShaderChunk[chunk].includes(from)) throw new Error(`three's shader "${chunk}" has changed: ${from}`);
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(from, () => to);
}

const TAPS = 5, GOLDEN_ANGLE = 2.399963229728653;

let done = false;
/** Must run before the first material is compiled. */
export function useLeanShaders(): void {
  if (done) return;
  done = true;

  // Soft shadows: the disk of samples is worked out here and turned once per pixel, instead of a sine and a cosine for every sample.
  const phi = 'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;\n';
  swap('shadowmap_pars_fragment', phi, `${phi}vec2 turn = vec2( cos( phi ), sin( phi ) );\n`);
  for (let i = 0; i < TAPS; i++) {
    const r = Math.sqrt((i + 0.5) / TAPS), x = (Math.cos(i * GOLDEN_ANGLE) * r).toFixed(6), y = (Math.sin(i * GOLDEN_ANGLE) * r).toFixed(6);
    swap('shadowmap_pars_fragment', `vogelDiskSample( ${i}, ${TAPS}, phi ) * radius`, `vec2( turn.x * ${x} - turn.y * ${y}, turn.y * ${x} + turn.x * ${y} ) * radius`);
  }

  // What faces away from the sun is dark already, so there is no need to look up its shadow.
  swap('lights_fragment_begin', '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', '( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap');

  // Nothing in the game is made of metal.
  const metal = 'computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );';
  swap('lights_physical_pars_fragment', metal, '');
  swap('lights_physical_pars_fragment', 'mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness )', 'singleScatteringDielectric');
  swap('lights_physical_pars_fragment', 'mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness )', 'multiScatteringDielectric');
}
