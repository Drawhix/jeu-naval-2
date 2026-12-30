/**
 * @fileoverview Native WebGL GLSL shaders for Pelagios Tactical Naval Ocean Engine.
 *
 * Includes:
 *  - OCEAN_VERTEX_SHADER / OCEAN_FRAGMENT_SHADER:
 *      * Native 1:1 texel-density logarithmic octave blending (`log2(zoom)`) across
 *        irrational angles (37 deg & 113 deg) + analytic close-up capillary ripples
 *        -> silky high-definition water with zero pixelation from 100 m to 50 km.
 *      * Live animated directional Gerstner swell trains rolling continuously across
 *        the ocean with rich sunlit crests, deep navy troughs, Fresnel sky reflections,
 *        azure subsurface scattering, crisp sun glints, breaking whitecaps, and cloud shadows.
 *      * Exact Euclidean SDF coastline rendering: abyssal navy -> deep turquoise ->
 *        paradise lagoon -> crystal sand shallows + animated solar caustics +
 *        breaking white Worley-lace surf rollers.
 *  - WAKE_VERTEX_SHADER / WAKE_FRAGMENT_SHADER:
 *      * Infinite-resolution procedural GLSL wake synthesis (zero texture pixelation!)
 *        faithfully reproducing painterly-realistic top-down naval wakes:
 *          Type 0: Braided turbulent stern propeller plume with nested scalloped white
 *                  foam chevrons, carved open-water hollows, luminous ice-cyan wash,
 *                  and feathery diagonal outer foam wisps.
 *          Type 1: Continuous sculpted Kelvin V-wave wings wrapping from the bow with
 *                  crisp curling white leading crests, longitudinal silk foam streaks,
 *                  and frothy turquoise inner skirts.
 *          Type 2: Tight hull-side waterline foam wash.
 *
 * Zero external dependencies — pure ES6 module exporting GLSL strings.
 */

export const OCEAN_VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vScreenUv;

void main() {
  vScreenUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const OCEAN_FRAGMENT_SHADER = `
precision highp float;

varying vec2 vScreenUv;

// Procedural 1024x1024 seamless textures
uniform sampler2D uHeightNormalTex; // RGB: tangent normal, A: wave height
uniform sampler2D uFoamCausticsTex; // R: Worley foam lace, G: caustics, B: breakup mask
uniform sampler2D uSdfTex;          // R: fine SDF [-maxBeach,+maxBeach], G: wide SDF [-4*maxBeach,+4*maxBeach], B: elevation

// Camera & viewport uniforms (world space in meters, zoom = pixels per meter)
uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;
uniform float uTime;

// SDF world mapping
uniform vec4 uWorldBounds;   // (minX, minY, invWidth, invHeight)
uniform float uMaxBeachDist; // meters
uniform float uHasIslands;   // 1.0 if SDF active, 0.0 otherwise
uniform float uRenderIslands;// 1.0 to render procedural beaches/islands from SDF, 0.0 for water-only

// Artistic & environmental parameters
uniform vec3 uSunDir;        // normalized light direction (z > 0)
uniform float uWaveIntensity;// 0.3 .. 2.0 (default 1.18)
uniform float uCloudOpacity; // 0.0 .. 1.0 (default 0.34)
uniform vec2 uCurrentVel;    // m/s surface drift vector

const float DEG_37  = 0.6457718232; // 37 degrees in radians
const float DEG_113 = 1.9722220548; // 113 degrees in radians
const float TAU     = 6.2831853072;

mat2 rot2D(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Smooth analytic 2D gradient noise (infinite resolution, zero pixelation on close-up)
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy) * 2.0 - 1.0;
}

// Returns vec3(noise, dNoiseDx, dNoiseDy) with C2 quintic analytical derivatives
vec3 smoothNoiseDeriv(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);

  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);

  vec2 ga = hash22(i + vec2(0.0, 0.0));
  vec2 gb = hash22(i + vec2(1.0, 0.0));
  vec2 gc = hash22(i + vec2(0.0, 1.0));
  vec2 gd = hash22(i + vec2(1.0, 1.0));

  float va = dot(ga, f - vec2(0.0, 0.0));
  float vb = dot(gb, f - vec2(1.0, 0.0));
  float vc = dot(gc, f - vec2(0.0, 1.0));
  float vd = dot(gd, f - vec2(1.0, 1.0));

  float k0 = va;
  float k1 = vb - va;
  float k2 = vc - va;
  float k3 = va - vb - vc + vd;

  float val = k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y;
  vec2 grad = ga + (gb - ga) * u.x + (gc - ga) * u.y + (ga - gb - gc + gd) * u.x * u.y
            + du * vec2(k1 + k3 * u.y, k2 + k3 * u.x);
  return vec3(val, grad);
}

// Evaluates a single live traveling trochoidal wave train (returns vec3(dHdx, dHdy, height))
vec3 evalTravelingWave(vec2 pos, vec2 dir, float wavelength, float speed, float steep, float t) {
  float k = TAU / max(wavelength, 1.0);
  float phase = dot(pos, dir) * k - t * speed * k;
  float s = sin(phase);
  float c = cos(phase);
  float warped = phase + steep * s;
  float h = 0.5 + 0.5 * cos(warped);
  float dh = -0.5 * sin(warped) * (1.0 + steep * c);
  return vec3(dir * dh, h);
}

// Live animated multi-directional Gerstner swell field scaled smoothly to the active octave
vec4 sampleLiveSwellOctave(vec2 worldPos, float octIdx, float t) {
  float L = exp2(octIdx) * 0.14;
  float c0 = 2.6 * pow(max(L, 4.0), 0.45);

  mat2 rBase = rot2D(octIdx * DEG_37 * 0.65);
  vec2 d1 = rBase * normalize(vec2( 0.88,  0.47));
  vec2 d2 = rBase * normalize(vec2( 0.39,  0.92));
  vec2 d3 = rBase * normalize(vec2(-0.52,  0.85));
  vec2 d4 = rBase * normalize(vec2( 0.95, -0.31));

  // Organic curve warp so swell lines bend gracefully instead of running dead straight
  vec3 curve = smoothNoiseDeriv(worldPos / (L * 3.2) + vec2(t * 0.04, -t * 0.03));
  vec2 p = worldPos + vec2(curve.y, -curve.z) * (L * 0.18);

  vec3 w1 = evalTravelingWave(p, d1, L * 1.00, c0 * 1.00, 0.44, t);
  vec3 w2 = evalTravelingWave(p, d2, L * 0.66, c0 * 0.86, 0.39, t * 1.08 + 1.4);
  vec3 w3 = evalTravelingWave(p, d3, L * 0.43, c0 * 0.74, 0.35, t * 1.16 + 2.7);
  vec3 w4 = evalTravelingWave(p, d4, L * 0.28, c0 * 0.65, 0.30, t * 1.25 + 4.1);

  vec2 slope = w1.xy * 0.44 + w2.xy * 0.31 + w3.xy * 0.21 + w4.xy * 0.14;
  float h = clamp(w1.z * 0.40 + w2.z * 0.28 + w3.z * 0.19 + w4.z * 0.13, 0.0, 1.0);
  return vec4(slope, 0.0, h);
}

// Samples a single integer wave octave at native ~1:1 HD texel density using dual
// counter-drifting layers rotated at 37 deg & 113 deg + organic domain warping.
vec4 sampleWaveOctave(vec2 worldPos, float octIdx, vec2 macroWarp, float t) {
  float tileMeters = exp2(octIdx);
  float invTile = 1.0 / tileMeters;

  float baseAngleA = octIdx * DEG_37;
  float baseAngleB = octIdx * DEG_113 + DEG_37;

  mat2 rA = rot2D(baseAngleA);
  mat2 rB = rot2D(baseAngleB);

  // Real physical wave advection speed (meters/sec scaled to octave wavelength)
  float waveSpeed = 2.8 * pow(tileMeters, 0.42);
  vec2 driftA = vec2( 0.84,  0.54) * (t * waveSpeed * invTile) + uCurrentVel * (t * 0.24 * invTile);
  vec2 driftB = vec2(-0.54,  0.84) * (t * waveSpeed * 0.76 * invTile) + uCurrentVel * (t * 0.18 * invTile);

  vec2 uvA = rA * (worldPos * invTile) - driftA + macroWarp * 0.065;
  vec2 uvB = rB * (worldPos * invTile * 1.17) - driftB - macroWarp * 0.055;

  vec4 sA = texture2D(uHeightNormalTex, uvA);
  vec4 sB = texture2D(uHeightNormalTex, uvB);

  vec3 nA = sA.xyz * 2.0 - 1.0;
  vec3 nB = sB.xyz * 2.0 - 1.0;

  vec2 wA = vec2(rA[0][0] * nA.x + rA[0][1] * nA.y, rA[1][0] * nA.x + rA[1][1] * nA.y);
  vec2 wB = vec2(rB[0][0] * nB.x + rB[0][1] * nB.y, rB[1][0] * nB.x + rB[1][1] * nB.y);

  vec3 normA = normalize(vec3(wA, max(nA.z, 0.25)));
  vec3 normB = normalize(vec3(wB, max(nB.z, 0.25)));

  vec3 combinedN = normalize(vec3((normA.xy + normB.xy) * 0.62, normA.z * normB.z));
  float combinedH = sA.a * 0.54 + sB.a * 0.46;

  // Blend in live analytical traveling Gerstner swells for silky, unmistakably moving waves
  vec4 swell = sampleLiveSwellOctave(worldPos, octIdx, t);
  vec2 finalXY = combinedN.xy * 0.70 + swell.xy * 0.56;
  float finalH = clamp(combinedH * 0.55 + swell.w * 0.45, 0.0, 1.0);

  return vec4(finalXY, combinedN.z, finalH);
}

// Analytic sub-pixel capillary wavelets for silky close-up liquid sheen (zero pixelation!)
vec3 evalCapillaryRipples(vec2 worldPos, float metersPerPx, float t) {
  float fade = smoothstep(5.5, 0.45, metersPerPx);
  if (fade <= 0.001) return vec3(0.0);

  float scaleA = max(metersPerPx * 22.0, 4.5);
  float scaleB = scaleA * 0.52;

  vec2 pA = rot2D(DEG_37)  * (worldPos / scaleA) - vec2(t * 0.45, t * 0.28);
  vec2 pB = rot2D(DEG_113) * (worldPos / scaleB) + vec2(t * 0.34, -t * 0.52);

  vec3 dA = smoothNoiseDeriv(pA);
  vec3 dB = smoothNoiseDeriv(pB);

  vec2 gA = rot2D(-DEG_37)  * dA.yz;
  vec2 gB = rot2D(-DEG_113) * dB.yz;

  vec2 grad = (gA * 0.19 + gB * 0.12) * fade;
  float h = (dA.x * 0.5 + dB.x * 0.3) * 0.14 * fade;
  return vec3(grad, h);
}

// Smooth high-altitude drifting cloud shadow field
float evaluateCloudShadow(vec2 worldPos, float t) {
  vec2 wind = vec2(26.0, 14.0) * t;
  vec2 uv1 = rot2D(DEG_37)  * ((worldPos - wind) / 14500.0);
  vec2 uv2 = rot2D(DEG_113) * ((worldPos - wind * 1.45) / 6200.0);
  vec2 uv3 = (worldPos - wind * 0.65) / 28000.0;

  float c1 = texture2D(uFoamCausticsTex, uv1).b;
  float c2 = texture2D(uFoamCausticsTex, uv2).b;
  float c3 = texture2D(uHeightNormalTex, uv3).a;

  float density = c1 * 0.48 + c2 * 0.30 + c3 * 0.22;
  return smoothstep(0.47, 0.79, density);
}

// Unpacks exact signed distance in meters from dual-range SDF texture
float sampleSignedDistance(vec2 sdfUv, out float elevation) {
  vec4 sdfSample = texture2D(uSdfTex, sdfUv);
  elevation = sdfSample.b;

  float fineDist = (sdfSample.r * 2.0 - 1.0) * uMaxBeachDist;
  float wideDist = (sdfSample.g * 2.0 - 1.0) * (uMaxBeachDist * 4.0);

  float useWide = smoothstep(uMaxBeachDist * 0.72, uMaxBeachDist * 0.94, abs(fineDist));
  return mix(fineDist, wideDist, useWide);
}

void main() {
  vec2 pixelOffset = (vScreenUv - 0.5) * uResolution;
  vec2 worldPos = uCameraPos + vec2(pixelOffset.x, -pixelOffset.y) / max(uZoom, 1e-6);

  // Target tile size ~720 screen pixels -> 1:1 native 1024x1024 HD texel sampling (ZERO pixelation!)
  float metersPerPx = 1.0 / max(uZoom, 1e-6);
  float targetTileMeters = clamp(metersPerPx * 720.0, 36.0, 140000.0);
  float logScale = log2(targetTileMeters);
  float baseOct = floor(logScale);
  float f = fract(logScale);
  float fs = f * f * (3.0 - 2.0 * f); // C1-continuous crossfade

  // Smooth animated macro domain warping
  float warpScale = exp2(baseOct + 1.5);
  float warpRate = 0.045 * pow(warpScale, -0.34);
  vec2 warpUvA = rot2D(DEG_113) * (worldPos / (warpScale * 1.25)) + vec2(uTime * warpRate, -uTime * warpRate * 0.72);
  vec2 warpUvB = rot2D(DEG_37)  * (worldPos / (warpScale * 2.40)) + vec2(-uTime * warpRate * 0.60, uTime * warpRate * 0.88);
  vec2 macroWarp = (texture2D(uHeightNormalTex, warpUvA).xy * 2.0 - 1.0) * 0.65
                 + (texture2D(uHeightNormalTex, warpUvB).xy * 2.0 - 1.0) * 0.35;

  // C1-continuous 3-octave logarithmic blend (exact unit sum across octave boundaries)
  float w0 = 0.5 * (1.0 - fs);
  float w1 = 0.5;
  float w2 = 0.5 * fs;

  vec4 oct0 = sampleWaveOctave(worldPos, baseOct,       macroWarp, uTime);
  vec4 oct1 = sampleWaveOctave(worldPos, baseOct + 1.0, macroWarp, uTime);
  vec4 oct2 = sampleWaveOctave(worldPos, baseOct + 2.0, macroWarp, uTime);

  // Infinite-resolution analytic capillary ripples on close-up (silky liquid sparkle)
  vec3 cap = evalCapillaryRipples(worldPos, metersPerPx, uTime);

  float strategicDamp = mix(1.0, 0.50, smoothstep(5.0, 42.0, metersPerPx));

  vec2 nXY = (oct0.xy * w0 + oct1.xy * w1 + oct2.xy * w2) * (1.18 * uWaveIntensity * strategicDamp)
           + cap.xy * uWaveIntensity;

  float waveHeight = clamp(
    (oct0.w * w0 + oct1.w * w1 + oct2.w * w2) + cap.z,
    0.0,
    1.0
  );

  // --- COASTLINE SDF SAMPLING ---
  float sdfDist = 1e6;
  float islandElev = 0.0;

  if (uHasIslands > 0.5) {
    vec2 sdfUv = (worldPos - uWorldBounds.xy) * uWorldBounds.zw;
    if (sdfUv.x >= 0.0 && sdfUv.x <= 1.0 && sdfUv.y >= 0.0 && sdfUv.y <= 1.0) {
      sdfDist = sampleSignedDistance(sdfUv, islandElev);
      float shoreNoise = (texture2D(uFoamCausticsTex, worldPos / 360.0).b - 0.5) * min(uMaxBeachDist * 0.06, 18.0);
      sdfDist += shoreNoise * smoothstep(0.0, 60.0, abs(sdfDist));
    }
  }

  float shallowCalm = mix(0.50, 1.0, smoothstep(0.0, uMaxBeachDist * 0.45, sdfDist));
  vec3 N = normalize(vec3(nXY * shallowCalm, 1.0));

  // --- LIGHTING & OPTICAL MODEL (Crisp, Silky World-of-Warships Maritime Contrast) ---
  vec3 V = normalize(vec3(0.0, -0.36, 0.933));
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);

  float NdotV = max(dot(N, V), 0.001);
  float NdotL = max(dot(N, L), 0.0);
  float NdotH = max(dot(N, H), 0.0);

  float cloudMask = evaluateCloudShadow(worldPos, uTime);
  float sunVisibility = 1.0 - cloudMask * uCloudOpacity * 0.70;

  // Schlick Fresnel reflection
  float fresnel = 0.030 + 0.970 * pow(1.0 - NdotV, 4.2);
  fresnel = clamp(fresnel * 1.20, 0.028, 0.88);

  vec3 R = reflect(-V, N);
  float skyElev = clamp(R.z, 0.0, 1.0);
  vec3 skyZenith  = vec3(0.14, 0.34, 0.54);
  vec3 skyHorizon = vec3(0.62, 0.80, 0.92);
  vec3 skyColor = mix(skyHorizon, skyZenith, pow(skyElev, 0.58));
  float sunScatter = pow(max(dot(R, L), 0.0), 10.0);
  skyColor += vec3(0.34, 0.28, 0.20) * sunScatter * sunVisibility;
  skyColor = mix(skyColor, skyColor * vec3(0.72, 0.80, 0.90), cloudMask * uCloudOpacity * 0.55);

  // --- BATHYMETRY & DEEP-TO-LAGOON COLOR GRADIENT ---
  vec3 abyssColor   = vec3(0.016, 0.088, 0.168);
  vec3 deepOcean    = vec3(0.036, 0.175, 0.295);
  vec3 swellFace    = vec3(0.068, 0.275, 0.415);
  vec3 shelfTeal    = vec3(0.045, 0.335, 0.455);
  vec3 lagoonTurq   = vec3(0.095, 0.635, 0.680);
  vec3 shallowAqua  = vec3(0.345, 0.800, 0.768);
  vec3 wetSandColor = vec3(0.770, 0.705, 0.555);

  float macroDepth = texture2D(uHeightNormalTex, rot2D(DEG_37) * (worldPos / 19000.0)).a;
  float troughToCrest = smoothstep(0.18, 0.84, waveHeight);
  vec3 waterBody = mix(abyssColor, deepOcean, clamp(troughToCrest * 0.78 + macroDepth * 0.24, 0.0, 1.0));
  waterBody = mix(waterBody, swellFace, smoothstep(0.48, 0.92, waveHeight) * (0.45 + 0.55 * NdotL) * 0.56);

  // SDF Lagoon transition
  float shelfFactor   = 1.0 - smoothstep(uMaxBeachDist * 0.55, uMaxBeachDist * 2.85, sdfDist);
  float lagoonFactor  = 1.0 - smoothstep(uMaxBeachDist * 0.14, uMaxBeachDist * 0.95, sdfDist);
  float crystalFactor = 1.0 - smoothstep(0.0,                  uMaxBeachDist * 0.26, sdfDist);

  waterBody = mix(waterBody, shelfTeal,   shelfFactor  * 0.88);
  waterBody = mix(waterBody, lagoonTurq,  lagoonFactor * 0.92);
  waterBody = mix(waterBody, shallowAqua, crystalFactor * 0.78);

  // Sunlit underwater sand bed + animated solar caustics
  if (crystalFactor > 0.001 && sdfDist >= -4.0) {
    float sandDepthFade = 1.0 - smoothstep(0.0, uMaxBeachDist * 0.22, max(sdfDist, 0.0));
    vec2 cScale = worldPos / mix(64.0, 210.0, smoothstep(0.6, 8.0, metersPerPx));
    vec2 cUv1 = rot2D(DEG_37)  * cScale + vec2( uTime * 0.042,  uTime * 0.028) + N.xy * 0.16;
    vec2 cUv2 = rot2D(DEG_113) * (cScale * 1.37) + vec2(-uTime * 0.036,  uTime * 0.044) - N.xy * 0.14;
    float caust1 = texture2D(uFoamCausticsTex, cUv1).g;
    float caust2 = texture2D(uFoamCausticsTex, cUv2).g;
    float caustics = pow(clamp(caust1 * 0.65 + caust2 * 0.65, 0.0, 1.0), 1.42);
    float causticZoomFade = smoothstep(22.0, 2.0, metersPerPx);

    vec3 seabed = wetSandColor * (0.86 + 0.14 * NdotL)
                + vec3(0.46, 0.70, 0.68) * caustics * (0.78 * causticZoomFade * sunVisibility);
    waterBody = mix(waterBody, seabed, sandDepthFade * 0.76);
  }

  // --- SUBSURFACE SCATTERING (AZURE CREST GLOW) ---
  float crestFactor = smoothstep(0.44, 0.88, waveHeight);
  float backLight = pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 1.5);
  float slopeScatter = clamp(1.0 - N.z, 0.0, 1.0) * 2.8;
  float sssAmount = crestFactor * (0.42 + 0.58 * backLight + slopeScatter * 0.50) * sunVisibility * strategicDamp;
  vec3 sssTint = mix(vec3(0.06, 0.50, 0.66), vec3(0.20, 0.86, 0.84), lagoonFactor);
  waterBody += sssTint * sssAmount * 0.54;

  // Directional wave slope shading
  float diffuseWrap = 0.50 + 0.50 * NdotL;
  waterBody *= mix(0.70, 1.15, diffuseWrap * sunVisibility + (1.0 - sunVisibility) * 0.44);

  vec3 color = mix(waterBody, skyColor, fresnel * mix(0.66, 0.34, crystalFactor));

  // --- DUAL-LOBE SOLAR SPECULAR GLINT (SILKY & SPARKLING) ---
  float tightExp = mix(240.0, 36.0, smoothstep(0.8, 30.0, metersPerPx));
  float broadExp = mix(30.0, 14.0, smoothstep(1.0, 35.0, metersPerPx));
  float specTight = pow(NdotH, tightExp) * mix(1.65, 0.36, smoothstep(1.5, 30.0, metersPerPx));
  float specBroad = pow(NdotH, broadExp) * 0.22;
  vec3 sunColor = vec3(1.0, 0.97, 0.88);
  color += sunColor * (specTight + specBroad) * sunVisibility * (0.38 + 0.62 * fresnel);

  // --- HD BREAKING WHITECAPS ON STEEP TRAVELING CRESTS (SAMPLED AT 1:1 TEXEL DENSITY) ---
  float foamTile = exp2(max(baseOct - 0.5, 4.5));
  float foamRate = 0.036 * pow(foamTile, -0.32);
  vec2 foamUvA = rot2D(DEG_37)  * (worldPos / foamTile) - vec2(uTime * foamRate * 1.4, uTime * foamRate * 0.9) + N.xy * 0.05;
  vec2 foamUvB = rot2D(DEG_113) * (worldPos / (foamTile * 0.58)) + vec2(uTime * foamRate * 0.8, -uTime * foamRate * 1.1);
  float foamLace = texture2D(uFoamCausticsTex, foamUvA).r * 0.64 + texture2D(uFoamCausticsTex, foamUvB).r * 0.42;

  float steepness = clamp((1.0 - N.z) * 5.6, 0.0, 1.0);
  float crestEnergy = waveHeight * 0.65 + steepness * 0.54;
  float whitecapMask = smoothstep(0.66, 0.90, crestEnergy)
                     * smoothstep(0.36, 0.76, foamLace)
                     * smoothstep(18.0, 1.0, metersPerPx)
                     * clamp(uWaveIntensity, 0.0, 1.7);
  vec3 foamTurq  = vec3(0.48, 0.82, 0.89);
  vec3 foamWhite = mix(vec3(0.84, 0.92, 0.97), vec3(0.98, 0.995, 1.0), sunVisibility * 0.75 + 0.25);
  color = mix(color, mix(foamTurq, foamWhite, smoothstep(0.2, 0.75, whitecapMask)), clamp(whitecapMask * 0.68, 0.0, 0.82));

  // --- COASTAL BREAKING SURF ROLLERS (WORLEY WHITE LACE) ---
  if (uHasIslands > 0.5 && sdfDist > -6.0 && sdfDist < uMaxBeachDist * 0.44) {
    float surfBand = 1.0 - smoothstep(0.0, uMaxBeachDist * 0.38, max(sdfDist, 0.0));
    float surfSpacing = max(uMaxBeachDist * 0.095, 22.0);
    float surfWarp = (texture2D(uFoamCausticsTex, worldPos / (surfSpacing * 4.2)).b - 0.5) * 1.4;
    float surfPhase = (sdfDist / surfSpacing) + uTime * 0.58 + surfWarp;

    float waveCycle = fract(surfPhase);
    float rollerCrest = smoothstep(0.04, 0.20, waveCycle) * (1.0 - smoothstep(0.20, 0.64, waveCycle));

    vec2 laceUv1 = rot2D(DEG_37)  * (worldPos / 110.0) + vec2(uTime * 0.020, -uTime * 0.015);
    vec2 laceUv2 = rot2D(DEG_113) * (worldPos / 52.0)  - vec2(uTime * 0.026,  uTime * 0.018);
    float lace = texture2D(uFoamCausticsTex, laceUv1).r * 0.65 + texture2D(uFoamCausticsTex, laceUv2).r * 0.45;
    float breakup = texture2D(uFoamCausticsTex, worldPos / 220.0).b;

    float swashWidth = max(uMaxBeachDist * 0.055, 14.0);
    float shoreSwash = (1.0 - smoothstep(0.0, swashWidth, max(sdfDist, 0.0)))
                     * (0.64 + 0.36 * sin(uTime * 2.1 + surfWarp * 4.0));

    float rollerFoam = rollerCrest * surfBand * smoothstep(0.26, 0.74, lace * (0.78 + 0.45 * breakup));
    float swashFoam  = shoreSwash * smoothstep(0.16, 0.66, lace + 0.26);

    float surfZoomScale = mix(1.0, 0.55, smoothstep(6.0, 36.0, metersPerPx));
    float totalSurf = clamp((rollerFoam * 0.94 + swashFoam * 0.98) * surfZoomScale, 0.0, 1.0);

    vec3 surfColor = mix(vec3(0.80, 0.91, 0.95), vec3(0.98, 0.995, 1.0), sunVisibility * 0.7 + 0.3);
    color = mix(color, surfColor, totalSurf * 0.94);
  }

  // --- OPTIONAL PROCEDURAL ISLAND TERRAIN (BEACH + ROCK + HIGHLANDS) ---
  if (uHasIslands > 0.5 && uRenderIslands > 0.5 && sdfDist < 0.0) {
    float inland = -sdfDist;
    vec2 sdfUv = (worldPos - uWorldBounds.xy) * uWorldBounds.zw;

    vec2 eps = vec2(2.0 / 512.0, 0.0);
    float eL = texture2D(uSdfTex, clamp(sdfUv - eps.xy, 0.0, 1.0)).b;
    float eR = texture2D(uSdfTex, clamp(sdfUv + eps.xy, 0.0, 1.0)).b;
    float eD = texture2D(uSdfTex, clamp(sdfUv - eps.yx, 0.0, 1.0)).b;
    float eU = texture2D(uSdfTex, clamp(sdfUv + eps.yx, 0.0, 1.0)).b;

    float detailN1 = texture2D(uFoamCausticsTex, worldPos / 360.0).b;
    float detailN2 = texture2D(uHeightNormalTex, worldPos / 160.0).a;
    float microTex = detailN1 * 0.65 + detailN2 * 0.35;

    vec3 terrainN = normalize(vec3((eL - eR) * 5.2 + (detailN2 - 0.5) * 0.35, (eD - eU) * 5.2 + (detailN1 - 0.5) * 0.35, 1.0));
    float hillShade = 0.42 + 0.58 * max(dot(terrainN, L), 0.0);

    vec3 wetSand  = vec3(0.68, 0.61, 0.47);
    vec3 drySand  = vec3(0.84, 0.78, 0.63);
    vec3 coastRock= vec3(0.36, 0.37, 0.35);
    vec3 forestLo = vec3(0.15, 0.29, 0.17);
    vec3 forestHi = vec3(0.24, 0.39, 0.20);
    vec3 peakRock = vec3(0.45, 0.44, 0.40);

    float beachW = max(uMaxBeachDist * 0.065, 22.0);
    vec3 landCol = mix(wetSand, drySand, smoothstep(0.0, beachW * 0.55, inland));
    landCol = mix(landCol, coastRock, smoothstep(beachW * 0.65, beachW * 1.45, inland + (microTex - 0.5) * 28.0));

    float vegMask = smoothstep(beachW * 1.05, beachW * 2.5, inland + (microTex - 0.5) * 40.0);
    vec3 vegCol = mix(forestLo, forestHi, clamp(microTex * 1.15 + islandElev * 0.35, 0.0, 1.0));
    landCol = mix(landCol, vegCol, vegMask);

    float ridgeMask = smoothstep(0.66, 0.90, islandElev + (detailN2 - 0.5) * 0.22);
    landCol = mix(landCol, peakRock, ridgeMask * 0.75);

    landCol *= hillShade * (0.68 + 0.32 * sunVisibility);

    float shoreAA = smoothstep(0.0, max(metersPerPx * 1.6, 2.5), inland);
    color = mix(color, landCol, shoreAA);
  }

  float aerialHaze = smoothstep(14.0, 55.0, metersPerPx) * 0.15;
  vec3 hazeColor = vec3(0.12, 0.26, 0.40);
  color = mix(color, hazeColor, aerialHaze);

  color *= 1.0 - cloudMask * uCloudOpacity * 0.22;

  color = color / (color + vec3(0.86)) * 1.38;
  color = pow(clamp(color, 0.0, 1.0), vec3(0.95));

  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Wake vertex shader: transforms world-space ribbon meshes directly into clip space
 * synchronized 1:1 with the ocean camera.
 */
export const WAKE_VERTEX_SHADER = `
attribute vec2 aWorldPos;
attribute vec2 aUv;           // x: across ribbon (-1..+1), y: normalized arc / distance along wake
attribute vec2 aAgeIntensity; // x: normalized age (0..1), y: speed/energy intensity (0..1)
attribute float aType;        // 0.0 = stern plume, 1.0 = continuous bow-to-Kelvin V-wing, 2.0 = secondary outer V-crest

uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;

varying vec2 vWorldPos;
varying vec2 vUv;
varying vec2 vAgeIntensity;
varying float vType;

void main() {
  vec2 delta = (aWorldPos - uCameraPos) * uZoom;
  vec2 clipPos = vec2(delta.x, -delta.y) / (uResolution * 0.5);

  vWorldPos = aWorldPos;
  vUv = aUv;
  vAgeIntensity = aAgeIntensity;
  vType = aType;

  gl_Position = vec4(clipPos, 0.0, 1.0);
}
`;

/**
 * Infinite-Resolution Procedural Naval Wake Shader:
 * Synthesizes razor-sharp, zero-pixelation painterly-realistic ship wakes directly
 * in analytic GLSL at native screen pixel precision:
 *  - Type 0 (Stern Propeller Plume):
 *      Sharp bright white arrowhead entry at the transom, nested scalloped chevron foam
 *      waves pulsing sternward, carved clear-water cellular hollows, icy turquoise subsurface
 *      glow, and feathery diagonal flame-like foam wisps peeling off the flanks.
 *  - Type 1 (Primary Sculpted Bow-to-Kelvin V-Wave Wing):
 *      Continuous flowing white-and-aqua curling wave wrapping smoothly from the bow tip,
 *      with bright sinuous leading crest, longitudinal silk foam streaks, and lacy inner skirt.
 *  - Type 2 (Secondary Outer Diverging Kelvin Wavelet):
 *      Delicate secondary frothy V-ribbon fanning wider behind the main bow wave.
 */
export const WAKE_FRAGMENT_SHADER = `
precision highp float;

varying vec2 vWorldPos;
varying vec2 vUv;
varying vec2 vAgeIntensity;
varying float vType;

uniform sampler2D uFoamCausticsTex;
uniform float uTime;
uniform float uZoom;
uniform vec2 uCurrentVel;

// Fast high-precision analytic 2D value/gradient noise (infinite resolution, zero pixelation!)
vec2 wHash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float wNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = wHash2(i + vec2(0.0, 0.0)).x;
  float b = wHash2(i + vec2(1.0, 0.0)).x;
  float c = wHash2(i + vec2(0.0, 1.0)).x;
  float d = wHash2(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float wFbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * wNoise(p);
    p = m * p * 2.04 + vec2(13.7, 7.3);
    a *= 0.48;
  }
  return v;
}

// Crisp analytic Worley cellular web (returns ridge strength 0..1 along cell borders)
float wFoamWeb(vec2 p) {
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 nb = vec2(float(x), float(y));
      vec2 pt = wHash2(ip + nb) * 0.86 + 0.07;
      float d = length(nb + pt - fp);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  // Sharp painterly foam filament along cell borders, leaving dark clear water inside cell centers
  return 1.0 - smoothstep(0.02, 0.24, d2 - d1);
}

void main() {
  float across = vUv.x;        // -1 .. +1 across ribbon width
  float arcCoord = vUv.y;      // distance along ribbon normalized to ship beam (scale-invariant!)
  float age = clamp(vAgeIntensity.x, 0.0, 1.0);
  float energy = clamp(vAgeIntensity.y, 0.0, 1.0);

  if (energy <= 0.01 || age >= 0.995) discard;

  float metersPerPx = 1.0 / max(uZoom, 1e-6);
  float zoomBoost = mix(1.0, 1.30, smoothstep(1.8, 16.0, metersPerPx));

  // Crisp painterly naval wake palette matching reference art
  vec3 deepTurq   = vec3(0.26, 0.63, 0.72);
  vec3 iceAqua    = vec3(0.62, 0.87, 0.92);
  vec3 brightFoam = vec3(0.95, 0.985, 1.00);

  vec3 outColor = brightFoam;
  float outAlpha = 0.0;

  if (vType < 0.5) {
    // =========================================================================
    // TYPE 0: SCULPTED STERN PROPELLER PLUME (Exact Reference Row 1 Structure)
    // =========================================================================
    float absX = abs(across);
    // arcCoord decreases aft behind the ship; +uTime streams foam backward (aft)
    float flow = arcCoord * 0.95 + uTime * 1.35;

    // 1. Domain-warped organic flow field for curling tendrils & sculpted waves
    vec2 flowP = vec2(across * 2.4, flow * 0.82);
    float warpA = wFbm(flowP + vec2(0.0, uTime * 0.35)) - 0.5;
    float warpB = wFbm(flowP * 2.15 + vec2(warpA * 1.9, uTime * 0.55)) - 0.5;

    // 2. Diagonal outward-peeling wispy streamers along outer plume edges (peeling aft & outward)
    float diagCoord = flow + absX * 2.55;
    float wispNoise = wFbm(vec2(absX * 3.8 + warpA * 0.9, diagCoord * 1.45));
    float fineStreamer = wFbm(vec2(absX * 7.2 + warpB * 1.2, diagCoord * 2.9));

    // Organic feathered envelope: sharp pointed entry at stern, flaring organically with wispy fringes
    float sternTip = smoothstep(0.0, 0.055, age);
    float widthRamp = mix(0.32, 0.86, smoothstep(0.0, 0.24, age));
    float edgePerturb = (wispNoise - 0.48) * 0.42 * smoothstep(0.03, 0.28, age)
                      + (fineStreamer - 0.5) * 0.22;
    float edgeDist = (absX - edgePerturb) / max(widthRamp, 0.15);

    // Sculpted silhouette with feathery wispy tendrils breaking off outside the main edge
    float mainEnvelope = 1.0 - smoothstep(0.58, 1.05, edgeDist);
    float wispMask = smoothstep(0.50, 0.80, wispNoise * 0.65 + fineStreamer * 0.52)
                   * (1.0 - smoothstep(0.70, 1.25, edgeDist))
                   * smoothstep(0.06, 0.25, age);

    // 3. Nested scalloped chevron wave ridges pointing forward into the stern & pulsing aft
    float chevPhase = flow * 2.45 + pow(absX, 1.15) * 4.9 + warpA * 3.0 + warpB * 1.3;
    float chevRidge = pow(0.5 + 0.5 * cos(chevPhase), 2.1);

    // Secondary interlocking cellular foam web (infinite-res analytic Worley!)
    vec2 cellP = vec2(across * 3.6 + warpA * 1.35, flow * 1.35 + warpB * 1.05);
    float webPrimary = wFoamWeb(cellP);
    float webFine    = wFoamWeb(cellP * 2.05 + vec2(3.1, -1.7));

    // Prominent braided outer shear rails framing the sculpted hollow center
    float railPos = widthRamp * 0.56 + warpA * 0.14;
    float outerRails = exp(-pow((absX - railPos) / max(widthRamp * 0.28, 0.08), 2.0));
    float centerStreak = exp(-pow((across + warpA * 0.16) / max(widthRamp * 0.26, 0.07), 2.0))
                       * (0.55 + 0.45 * chevRidge);

    // Bright concentrated foaming V-arrowhead right behind the stern
    float sternArrow = exp(-pow(absX / mix(0.22, 0.55, smoothstep(0.0, 0.18, age)), 2.0))
                     * exp(-age * 7.2);

    // Combine structural ridges into crisp sculpted foam density (leaving clear water pockets!)
    float foamStructure = clamp(
      webPrimary * 0.62 +
      webFine * 0.28 +
      chevRidge * (0.48 + 0.32 * outerRails) +
      centerStreak * 0.36 +
      outerRails * 0.34,
      0.0,
      1.6
    );

    // Progressive lacy dissolution along tail while keeping ridges sharp & painterly
    float tailFade = pow(1.0 - age, 1.25);
    float carveThresh = mix(0.32, 0.78, pow(age, 0.85));
    float carvedLace = smoothstep(carveThresh, carveThresh + 0.28, foamStructure + sternArrow * 0.9);

    // Translucent ice-turquoise wash fills underneath & around the crisp white strands
    float aquaLayer = clamp(
      (mainEnvelope * (0.36 + 0.64 * carvedLace) + wispMask * 0.72 + sternArrow * 0.95) * sternTip * tailFade,
      0.0,
      1.0
    );

    // Razor-sharp bright white foam filigree along chevron peaks, cell ridges, rails & stern core
    float whitePeak = smoothstep(
      mix(0.46, 0.82, age * 0.85),
      mix(0.84, 1.16, age * 0.85),
      foamStructure * (0.85 + 0.28 * outerRails) + sternArrow * 1.15
    );
    float whiteFiligree = clamp(
      (whitePeak * mainEnvelope + wispMask * smoothstep(0.55, 0.88, fineStreamer) * 0.65 + sternArrow) * sternTip * tailFade,
      0.0,
      1.0
    );

    // 3-tone painterly shading: deep turquoise shadow -> luminous ice aqua -> crisp white foam
    outColor = mix(deepTurq, iceAqua, smoothstep(0.12, 0.62, carvedLace * 0.85 + wispMask * 0.4));
    outColor = mix(outColor, brightFoam, smoothstep(0.14, 0.72, whiteFiligree));

    outAlpha = clamp((aquaLayer * 0.68 + whiteFiligree * 0.82) * energy * zoomBoost, 0.0, 0.96);

  } else if (vType < 1.5) {
    // =========================================================================
    // TYPE 1: CONTINUOUS SCULPTED BOW-TO-KELVIN V-WAVE WING (Row 2 & Aperçu)
    // =========================================================================
    // across: -1 (inward toward hull/wake center) -> 0 (main curling crest) -> +1 (outward open sea)
    float flow = arcCoord * 1.05 + uTime * 1.65;

    // Longitudinal sleek silk-foam flow noise stretched along the curved V-arm!
    vec2 armP = vec2(across * 2.2, flow * 0.55);
    float n1 = wFbm(armP);
    float n2 = wFbm(vec2(across * 5.2 + (n1 - 0.5) * 1.5, flow * 1.25));
    float web = wFoamWeb(vec2(across * 3.4 + (n1 - 0.5) * 1.2, flow * 0.85));

    // Gently sinuous curling wave line
    float sinuous = (n1 - 0.5) * 0.24 + sin(flow * 1.75) * 0.055;
    float x = across + sinuous * (0.20 + 0.80 * age);

    // 1. Razor-crisp bright white outer breaking crest (signature sweeping white line along V!)
    float crestWidth = mix(0.16, 0.30, age);
    float mainCrest = exp(-pow((x - 0.14) / crestWidth, 2.0));

    // 2. Flowing lacy turquoise-white inner foam apron trailing behind the crest (x < 0.14)
    float innerApron = smoothstep(-0.98, 0.10, x) * (1.0 - smoothstep(0.10, 0.42, x));
    // Sculpted longitudinal striations & scalloped hollows inside the inner apron
    float streaks = smoothstep(0.32, 0.78, n2 * 0.62 + web * 0.56);

    // 3. Delicate feathery spray wisps peeling slightly outward past the crest
    float outerSpray = exp(-pow((x - 0.46) / 0.24, 2.0))
                     * smoothstep(0.48, 0.82, n2 * 0.7 + web * 0.45)
                     * smoothstep(0.08, 0.35, age);

    // Smooth entry right at the bow point (no hard seam) & graceful fade aft
    float entryFade = smoothstep(0.0, 0.014, age);
    float tailFade  = pow(1.0 - age, 1.32);

    // Tight intense foam near bow & hull sides, opening into airy lacy filaments aft
    float bowIntensity = 1.0 + exp(-age * 6.5) * 0.75;
    float laceBreakup = smoothstep(mix(0.14, 0.58, age), mix(0.42, 0.88, age), n2 * 0.55 + web * 0.62 + mainCrest * 0.55);

    float aquaBody = clamp(
      (innerApron * (0.35 + 0.65 * streaks) * 0.78 + mainCrest * 0.95 + outerSpray * 0.65)
      * mix(0.50, 1.0, laceBreakup) * entryFade * tailFade * bowIntensity,
      0.0,
      1.0
    );

    float whiteCrest = clamp(
      (mainCrest * (0.85 + 0.30 * n2) * bowIntensity + innerApron * web * streaks * 0.62 + outerSpray * 0.55)
      * mix(0.42, 1.0, laceBreakup) * entryFade * tailFade,
      0.0,
      1.0
    );

    outColor = mix(deepTurq, iceAqua, smoothstep(0.10, 0.58, streaks * 0.85 + mainCrest * 0.5));
    outColor = mix(outColor, brightFoam, smoothstep(0.24, 0.76, whiteCrest));

    outAlpha = clamp((aquaBody * 0.68 + whiteCrest * 0.84) * energy * zoomBoost, 0.0, 0.96);

  } else {
    // =========================================================================
    // TYPE 2: SECONDARY OUTER KELVIN WAVELET (Subtle Echo V-Arm on Big Ships)
    // =========================================================================
    float flow = arcCoord * 1.05 + uTime * 1.45;
    float n1 = wFbm(vec2(across * 2.8, flow * 0.62));
    float web = wFoamWeb(vec2(across * 3.8 + (n1 - 0.5) * 1.2, flow * 0.92));

    float x = across + (n1 - 0.5) * 0.28;
    float ridge = exp(-pow(x / 0.28, 2.0));
    float fade = smoothstep(0.04, 0.18, age) * pow(1.0 - age, 1.45);
    float cut = smoothstep(mix(0.25, 0.62, age), mix(0.58, 0.92, age), web * 0.7 + n1 * 0.55);

    outColor = mix(iceAqua, brightFoam, smoothstep(0.35, 0.82, ridge * cut + 0.2));
    outAlpha = clamp(ridge * cut * fade * energy * 0.62 * zoomBoost, 0.0, 0.75);
  }

  float strategicFade = smoothstep(55.0, 14.0, metersPerPx);
  outAlpha *= strategicFade;

  if (outAlpha < 0.004) discard;
  gl_FragColor = vec4(outColor, outAlpha);
}
`;
