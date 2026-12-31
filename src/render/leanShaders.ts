import { ShaderChunk, ShaderLib } from 'three';

/*
 * Most of the work for each frame is done per pixel. These changes to three's own shaders give the same picture
 * for less. They hold for every material, so nothing here may assume more than what is true of all of them.
 */

/** Fails at once if a new version of three no longer contains what is being replaced. */
function swap(chunk: keyof typeof ShaderChunk, from: string, to: string): void {
  if (!ShaderChunk[chunk].includes(from)) throw new Error(`three's shader "${chunk}" has changed: ${from}`);
  ShaderChunk[chunk] = ShaderChunk[chunk].replace(from, () => to);
}

/**
 * Where the edge of a shadow is sampled, in shadow map pixels times `shadow.radius`. Every sample is already a smooth blend of
 * four pixels, so four of them, slightly turned, cover the same soft edge as three's five random ones, and without the grain.
 */
const TAPS = [[-0.221, -0.664], [0.664, -0.221], [0.221, 0.664], [-0.664, 0.221]] as const;

/**
 * What three works out for its physical material, written for what the game is made of: plastic. It is not metal and
 * reflects 4 % of what falls straight on it, so most of the sums are about single numbers instead of colours. The hemisphere light is
 * part of the environment (see `createEnvironment`), so one look at that is enough. The result is the same picture.
 */
const PLASTIC = /* glsl */`
  vec3 slope = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
  float rough = min( max( roughnessFactor, 0.045 ) + max( max( slope.x, slope.y ), slope.z ), 1.0 );
  vec3 toEye = normalize( vViewPosition ), paint = diffuseColor.rgb * RECIPROCAL_PI;
  float dotNV = saturate( dot( normal, toEye ) );

  // How much is reflected at all from around, single and multiple bounces together.
  vec2 dfg = textureLod( dfgLUT, vec2( rough, dotNV ), 0.0 ).rg;
  float once = 0.04 * dfg.x + dfg.y, kept = dfg.x + dfg.y, lost = 1.0 - kept;
  float mirrored = once + once * 0.0857142 * lost / ( 1.0 - lost * 0.0857142 );
  vec3 around = reflect( - toEye, normal );
  around = normalize( mix( around, normal, pow4( rough ) ) );
  around = transformDirectionByInverseViewMatrix( around, viewMatrix );
  reflectedLight.indirectSpecular = textureLod( envMap, around, roughnessToMip( rough ) ).rgb * envMapIntensity * mirrored;
  reflectedLight.indirectDiffuse = vAround * paint * ( 1.0 - mirrored );

  #if NUM_DIR_LIGHTS > 0
    vec3 toSun = directionalLights[ 0 ].direction;
    float sun = saturate( dot( normal, toSun ) );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      // What faces away from the sun is dark already, so there is no need to look up its shadow.
      if ( receiveShadow && sun > 0.0 ) sun *= getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #endif
    if ( sun > 0.0 ) {
      vec3 halfway = normalize( toSun + toEye );
      float alpha = pow2( rough ), fresnel = F_Schlick( 0.04, 1.0, saturate( dot( toEye, halfway ) ) );
      float gloss = fresnel * V_GGX_SmithCorrelated( alpha, saturate( dot( normal, toSun ) ), dotNV ) * D_GGX( alpha, saturate( dot( normal, halfway ) ) );
      vec3 light = sun * directionalLights[ 0 ].color;
      reflectedLight.directSpecular = light * ( gloss * ( 1.0 + 0.04 * ( 1.0 / kept - 1.0 ) ) );
      reflectedLight.directDiffuse = light * paint * ( 1.0 - fresnel );
    }
  #endif
`;

let done = false;
/** Must run before the first material is compiled. */
export function useLeanShaders(): void {
  if (done) return;
  done = true;

  const { shadowmap_pars_fragment: pars } = ShaderChunk, from = pars.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;'), to = pars.indexOf(') * 0.2;', from);
  if (from < 0 || to < 0) throw new Error("three's soft shadows have changed");
  const taps = TAPS.map(([x, y]) => `texture( shadowMap, vec3( shadowCoord.xy + vec2( ${x}, ${y} ) * radius, shadowCoord.z ) )`);
  ShaderChunk.shadowmap_pars_fragment = `${pars.slice(0, from)}shadow = ( ${taps.join(' + ')} ) * 0.25;${pars.slice(to + ') * 0.2;'.length)}`;

  // Nothing in the game is made of metal.
  const metal = 'computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );';
  swap('lights_physical_pars_fragment', metal, '');
  swap('lights_physical_pars_fragment', 'mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness )', 'singleScatteringDielectric');
  swap('lights_physical_pars_fragment', 'mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness )', 'multiScatteringDielectric');

  // Only the extra layer of varnish on the higher levels still needs three's own version.
  const { physical } = ShaderLib, lights = ['lights_physical_fragment', 'lights_fragment_begin', 'lights_fragment_maps', 'lights_fragment_end'].map((name) => `#include <${name}>`);
  const first = physical.fragmentShader.indexOf(lights[0]!), last = physical.fragmentShader.indexOf(lights[3]!) + lights[3]!.length;
  if (first < 0 || last < first || !physical.vertexShader.includes('#include <fog_vertex>')) throw new Error("three's physical material has changed");
  physical.fragmentShader = `#if defined( USE_ENVMAP ) && ! defined( USE_CLEARCOAT )
  #define LEAN_PLASTIC
  varying vec3 vAround;
#endif
${physical.fragmentShader.slice(0, first)}
#ifdef LEAN_PLASTIC
${PLASTIC}
#else
${lights.join('\n')}
#endif
${physical.fragmentShader.slice(last)}`;
  // Light from all around changes so little over a surface that the corners are enough.
  physical.vertexShader = physical.vertexShader
    .replace('void main() {', `#if defined( USE_ENVMAP ) && ! defined( USE_CLEARCOAT )
  uniform samplerCube envMap;
  uniform float envMapIntensity;
  varying vec3 vAround;
#endif
void main() {`)
    .replace('#include <fog_vertex>', `#include <fog_vertex>
#if defined( USE_ENVMAP ) && ! defined( USE_CLEARCOAT )
  vAround = textureLod( envMap, transformNormalByInverseViewMatrix( normalize( transformedNormal ), viewMatrix ), 5.0 ).rgb * PI * envMapIntensity;
#endif`);
}
