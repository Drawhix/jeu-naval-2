/**
 * @fileoverview Pelagios — Standalone Native WebGL Tactical Ocean Engine.
 *
 * Designed for 2D top-down naval combat games (World of Warships / Ultimate Admiral /
 * Battlestations style) with infinite free camera (close-up destroyer to 50 km x 50 km
 * strategic map), exact Euclidean SDF turquoise lagoon coastlines, and physical ship wakes.
 *
 * Public API:
 *   const ocean = new OceanSystem(canvasOrContainer, options);
 *   ocean.setIslands(islands, { worldBounds, maxBeachDist });
 *   ocean.setShips(ships);
 *   ocean.update(dt);
 *   ocean.render({ x: camera.x, y: camera.y, zoom: camera.zoom });
 *
 * Zero external dependencies — pure ES6 JavaScript + native WebGL.
 */

import { OceanTextureGenerator } from './OceanTextureGenerator.js';
import { WakeSystem } from './WakeSystem.js';
import { OCEAN_VERTEX_SHADER, OCEAN_FRAGMENT_SHADER } from '../shaders/ocean.glsl.js';

const INF = 1e18;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`OceanSystem shader compile error:\n${log}`);
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`OceanSystem program link error:\n${log}`);
  }
  return prog;
}

/**
 * Exact 1D Squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher, O(n)).
 * Used in two separable passes (columns, then rows) to produce an exact 2D Euclidean SDF.
 */
function edt1D(f, n, v, z, out) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    out[q] = dx * dx + f[v[k]];
  }
}

/**
 * Computes exact 2D Euclidean Distance Transform for a binary grid `width x height`.
 * Pixels with `targetValue` have distance 0; all other pixels get exact Euclidean pixel distance.
 */
function computeExactEDT2D(mask, width, height, targetValue) {
  const size = width * height;
  const grid = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    grid[i] = mask[i] === targetValue ? 0 : INF;
  }

  const maxDim = Math.max(width, height);
  const f = new Float32Array(maxDim);
  const out = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);

  // Pass 1: Transform along columns
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      f[y] = grid[y * width + x];
    }
    edt1D(f, height, v, z, out);
    for (let y = 0; y < height; y++) {
      grid[y * width + x] = out[y];
    }
  }

  // Pass 2: Transform along rows
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      f[x] = grid[rowOff + x];
    }
    edt1D(f, width, v, z, out);
    for (let x = 0; x < width; x++) {
      grid[rowOff + x] = Math.sqrt(out[x]);
    }
  }

  return grid;
}

/**
 * Exact ray-casting point-in-polygon test.
 */
function pointInPolygon(px, py, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Main WebGL Ocean Renderer & Tactical Simulation Surface.
 */
export class OceanSystem {
  /**
   * @param {HTMLCanvasElement | HTMLElement} canvasOrContainer Existing <canvas> or parent DOM container.
   * @param {Object} [options]
   * @param {number} [options.textureSize=1024] Procedural seamless texture resolution.
   * @param {number} [options.sdfResolution=512] Exact Euclidean SDF grid resolution for islands.
   * @param {number} [options.waveIntensity=1.0] Wave slope / chop amplitude multiplier (0.3 .. 2.0).
   * @param {number} [options.cloudOpacity=0.36] High-altitude cloud shadow strength (0 .. 1).
   * @param {number} [options.sunAzimuth=38] Sun compass azimuth in degrees.
   * @param {number} [options.sunElevation=42] Sun altitude above horizon in degrees.
   * @param {{ x: number, y: number }} [options.currentVel] Ocean surface drift velocity (m/s).
   * @param {boolean} [options.renderIslands=true] Whether shader renders beach/island terrain inside SDF.
   * @param {number} [options.maxDpr=2] Maximum devicePixelRatio cap for locked 60 FPS on 4K displays.
   * @param {number} [options.seed=1.37] Deterministic seed for procedural textures.
   */
  constructor(canvasOrContainer, options = {}) {
    if (!canvasOrContainer) {
      throw new Error('OceanSystem requires a <canvas> element or a container HTMLElement.');
    }

    this._ownsCanvas = !(canvasOrContainer instanceof HTMLCanvasElement);
    if (this._ownsCanvas) {
      this.container = canvasOrContainer;
      /** @type {HTMLCanvasElement} */
      this.canvas = document.createElement('canvas');
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.canvas.style.display = 'block';
      this.container.appendChild(this.canvas);
    } else {
      /** @type {HTMLCanvasElement} */
      this.canvas = canvasOrContainer;
      this.container = canvasOrContainer.parentElement;
    }

    this.options = {
      textureSize: options.textureSize ?? 1024,
      sdfResolution: options.sdfResolution ?? 512,
      waveIntensity: options.waveIntensity ?? 1.0,
      cloudOpacity: options.cloudOpacity ?? 0.36,
      sunAzimuth: options.sunAzimuth ?? 38,
      sunElevation: options.sunElevation ?? 42,
      currentVel: {
        x: options.currentVel?.x ?? 1.3,
        y: options.currentVel?.y ?? 0.55,
      },
      renderIslands: options.renderIslands ?? true,
      maxDpr: options.maxDpr ?? 2,
      seed: options.seed ?? 1.37,
    };

    this.time = 0;
    this.cssWidth = 1;
    this.cssHeight = 1;
    this.dpr = 1;
    this.sdfBakeTimeMs = 0;

    // Last island configuration (preserved across WebGL context loss/restore)
    this._lastIslands = null;
    this._lastIslandConfig = null;
    this._hasIslands = false;
    this._worldBounds = { minX: -25000, minY: -25000, maxX: 25000, maxY: 25000 };
    this._maxBeachDist = 650;

    this._sunDir = this._computeSunVector(this.options.sunAzimuth, this.options.sunElevation);

    this.textureGenerator = new OceanTextureGenerator({
      size: this.options.textureSize,
      seed: this.options.seed,
    });

    this._initWebGL();
    this._bindContextEvents();
    this.resize();
  }

  _computeSunVector(azimuthDeg, elevationDeg) {
    const az = (azimuthDeg * Math.PI) / 180;
    const el = (Math.max(10, Math.min(82, elevationDeg)) * Math.PI) / 180;
    const cosEl = Math.cos(el);
    return [Math.cos(az) * cosEl, Math.sin(az) * cosEl, Math.sin(el)];
  }

  _initWebGL() {
    const gl =
      this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      }) || this.canvas.getContext('experimental-webgl');

    if (!gl) {
      throw new Error('WebGL is not supported by this browser or GPU.');
    }
    this.gl = gl;

    // Compile main ocean shader program
    this._oceanProgram = createProgram(gl, OCEAN_VERTEX_SHADER, OCEAN_FRAGMENT_SHADER);

    this._oceanAttribs = {
      pos: gl.getAttribLocation(this._oceanProgram, 'aPos'),
    };

    this._oceanUniforms = {
      heightNormalTex: gl.getUniformLocation(this._oceanProgram, 'uHeightNormalTex'),
      foamCausticsTex: gl.getUniformLocation(this._oceanProgram, 'uFoamCausticsTex'),
      sdfTex: gl.getUniformLocation(this._oceanProgram, 'uSdfTex'),
      resolution: gl.getUniformLocation(this._oceanProgram, 'uResolution'),
      cameraPos: gl.getUniformLocation(this._oceanProgram, 'uCameraPos'),
      zoom: gl.getUniformLocation(this._oceanProgram, 'uZoom'),
      time: gl.getUniformLocation(this._oceanProgram, 'uTime'),
      worldBounds: gl.getUniformLocation(this._oceanProgram, 'uWorldBounds'),
      maxBeachDist: gl.getUniformLocation(this._oceanProgram, 'uMaxBeachDist'),
      hasIslands: gl.getUniformLocation(this._oceanProgram, 'uHasIslands'),
      renderIslands: gl.getUniformLocation(this._oceanProgram, 'uRenderIslands'),
      sunDir: gl.getUniformLocation(this._oceanProgram, 'uSunDir'),
      waveIntensity: gl.getUniformLocation(this._oceanProgram, 'uWaveIntensity'),
      cloudOpacity: gl.getUniformLocation(this._oceanProgram, 'uCloudOpacity'),
      currentVel: gl.getUniformLocation(this._oceanProgram, 'uCurrentVel'),
    };

    // Fullscreen triangle-strip quad
    this._quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._quadVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    // Generate 1024x1024 100% seamless procedural textures on GPU (< 15 ms)
    const generated = this.textureGenerator.generateWebGLTextures(gl);
    this._heightNormalTex = generated.heightNormal;
    this._foamCausticsTex = generated.foamCaustics;

    // Create default neutral 2x2 SDF texture until setIslands() is called
    this._sdfTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this._sdfTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      2,
      2,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 0, 255, 255, 255, 0, 255, 255, 255, 0, 255, 255, 255, 0, 255])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Initialize or restore WakeSystem
    if (!this.wakeSystem) {
      this.wakeSystem = new WakeSystem(gl, {
        currentVel: this.options.currentVel,
      });
    } else {
      this.wakeSystem.restoreContext(gl);
    }

    // Re-bake SDF if islands were already configured before context loss
    if (this._lastIslands) {
      this.setIslands(this._lastIslands, this._lastIslandConfig);
    }
  }

  _bindContextEvents() {
    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this._initWebGL();
      this.resize();
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
  }

  /**
   * Resizes the WebGL viewport cleanly to match canvas/container CSS dimensions and DPR.
   *
   * @param {number} [width] Optional CSS width override.
   * @param {number} [height] Optional CSS height override.
   * @param {number} [dpr] Optional devicePixelRatio override.
   */
  resize(width, height, dpr) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(width ?? rect.width ?? this.canvas.clientWidth ?? 1280));
    const h = Math.max(1, Math.round(height ?? rect.height ?? this.canvas.clientHeight ?? 720));
    const ratio = Math.min(this.options.maxDpr, dpr ?? (window.devicePixelRatio || 1));

    this.cssWidth = w;
    this.cssHeight = h;
    this.dpr = ratio;

    const backW = Math.max(1, Math.round(w * ratio));
    const backH = Math.max(1, Math.round(h * ratio));

    if (this.canvas.width !== backW || this.canvas.height !== backH) {
      this.canvas.width = backW;
      this.canvas.height = backH;
    }
  }

  /**
   * Updates visual/environment options dynamically at runtime.
   *
   * @param {Partial<OceanSystem['options']>} partial
   */
  setOptions(partial = {}) {
    if (partial.waveIntensity !== undefined) this.options.waveIntensity = partial.waveIntensity;
    if (partial.cloudOpacity !== undefined) this.options.cloudOpacity = partial.cloudOpacity;
    if (partial.renderIslands !== undefined) this.options.renderIslands = Boolean(partial.renderIslands);

    if (partial.sunAzimuth !== undefined || partial.sunElevation !== undefined) {
      if (partial.sunAzimuth !== undefined) this.options.sunAzimuth = partial.sunAzimuth;
      if (partial.sunElevation !== undefined) this.options.sunElevation = partial.sunElevation;
      this._sunDir = this._computeSunVector(this.options.sunAzimuth, this.options.sunElevation);
    }

    if (partial.currentVel) {
      this.options.currentVel.x = partial.currentVel.x ?? this.options.currentVel.x;
      this.options.currentVel.y = partial.currentVel.y ?? this.options.currentVel.y;
      this.wakeSystem.setCurrentVelocity(this.options.currentVel.x, this.options.currentVel.y);
    }
  }

  /**
   * Configures circular and/or polygonal islands and computes an Exact Euclidean
   * Signed Distance Field (SDF) texture for dynamic turquoise lagoons, animated
   * caustics, and breaking coastal surf rollers.
   *
   * @param {Array<{ x: number, y: number, radius: number } | { polygon: Array<{ x: number, y: number }> }>} islands
   * @param {Object} [config]
   * @param {{ minX: number, minY: number, maxX: number, maxY: number }} [config.worldBounds]
   * @param {number} [config.maxBeachDist=650] Distance in meters for shallow lagoon & beach gradient.
   * @param {number} [config.resolution] Optional SDF grid resolution override (default 512).
   */
  setIslands(islands, config = {}) {
    const t0 = performance.now();
    this._lastIslands = islands || [];
    this._lastIslandConfig = config;

    const bounds = config.worldBounds ?? {
      minX: -25000,
      minY: -25000,
      maxX: 25000,
      maxY: 25000,
    };
    const maxBeachDist = Math.max(40, config.maxBeachDist ?? 650);
    const res = config.resolution ?? this.options.sdfResolution;

    this._worldBounds = bounds;
    this._maxBeachDist = maxBeachDist;

    if (!islands || islands.length === 0) {
      this._hasIslands = false;
      this.sdfBakeTimeMs = performance.now() - t0;
      return;
    }

    const worldW = bounds.maxX - bounds.minX;
    const worldH = bounds.maxY - bounds.minY;
    const cellX = worldW / res;
    const cellY = worldH / res;
    const cellMeters = 0.5 * (cellX + cellY);

    // 1. Rasterize circular and polygonal islands into binary land mask
    const mask = new Uint8Array(res * res);

    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (!isl) continue;

      if (Array.isArray(isl.polygon) && isl.polygon.length >= 3) {
        const poly = isl.polygon;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let p = 0; p < poly.length; p++) {
          if (poly[p].x < minX) minX = poly[p].x;
          if (poly[p].x > maxX) maxX = poly[p].x;
          if (poly[p].y < minY) minY = poly[p].y;
          if (poly[p].y > maxY) maxY = poly[p].y;
        }
        const gx0 = Math.max(0, Math.floor((minX - bounds.minX) / cellX) - 1);
        const gx1 = Math.min(res - 1, Math.ceil((maxX - bounds.minX) / cellX) + 1);
        const gy0 = Math.max(0, Math.floor((minY - bounds.minY) / cellY) - 1);
        const gy1 = Math.min(res - 1, Math.ceil((maxY - bounds.minY) / cellY) + 1);

        for (let gy = gy0; gy <= gy1; gy++) {
          const wy = bounds.minY + (gy + 0.5) * cellY;
          const rowOff = gy * res;
          for (let gx = gx0; gx <= gx1; gx++) {
            const wx = bounds.minX + (gx + 0.5) * cellX;
            if (pointInPolygon(wx, wy, poly)) {
              mask[rowOff + gx] = 1;
            }
          }
        }
      } else if (typeof isl.radius === 'number' && isl.radius > 0) {
        const cx = isl.x;
        const cy = isl.y;
        const r = isl.radius;
        const r2 = r * r;

        const gx0 = Math.max(0, Math.floor((cx - r - bounds.minX) / cellX) - 1);
        const gx1 = Math.min(res - 1, Math.ceil((cx + r - bounds.minX) / cellX) + 1);
        const gy0 = Math.max(0, Math.floor((cy - r - bounds.minY) / cellY) - 1);
        const gy1 = Math.min(res - 1, Math.ceil((cy + r - bounds.minY) / cellY) + 1);

        for (let gy = gy0; gy <= gy1; gy++) {
          const wy = bounds.minY + (gy + 0.5) * cellY;
          const dy = wy - cy;
          const dy2 = dy * dy;
          const rowOff = gy * res;
          for (let gx = gx0; gx <= gx1; gx++) {
            const wx = bounds.minX + (gx + 0.5) * cellX;
            const dx = wx - cx;
            if (dx * dx + dy2 <= r2) {
              mask[rowOff + gx] = 1;
            }
          }
        }
      }
    }

    // 2. Exact Euclidean Distance Transform (water outside + land inside -> Signed Distance Field)
    const distOutsidePx = computeExactEDT2D(mask, res, res, 1);
    const distInsidePx = computeExactEDT2D(mask, res, res, 0);

    // 3. Pack dual-range SDF + island highland elevation into RGBA texture
    const pixels = new Uint8Array(res * res * 4);
    const wideRange = maxBeachDist * 4.0;
    const peakRef = Math.max(maxBeachDist * 1.4, 700);

    for (let i = 0; i < res * res; i++) {
      const signedMeters =
        mask[i] === 1
          ? -Math.max(0, distInsidePx[i] - 0.5) * cellMeters
          : Math.max(0, distOutsidePx[i] - 0.5) * cellMeters;

      const fineNorm = Math.max(0, Math.min(1, (signedMeters / maxBeachDist) * 0.5 + 0.5));
      const wideNorm = Math.max(0, Math.min(1, (signedMeters / wideRange) * 0.5 + 0.5));
      const elevNorm =
        signedMeters < 0
          ? Math.max(0, Math.min(1, Math.sqrt(-signedMeters / peakRef)))
          : 0;

      const p = i * 4;
      pixels[p] = Math.round(fineNorm * 255);
      pixels[p + 1] = Math.round(wideNorm * 255);
      pixels[p + 2] = Math.round(elevNorm * 255);
      pixels[p + 3] = 255;
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this._sdfTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, res, res, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this._hasIslands = true;
    this.sdfBakeTimeMs = performance.now() - t0;
  }

  /**
   * Passes the current fleet state to the wake engine.
   *
   * @param {Array<{ id: string|number, x: number, y: number, angle: number, speed: number, length: number, width: number }>} ships
   */
  setShips(ships) {
    this.wakeSystem.setShips(ships);
  }

  /**
   * Advances wave animations, cloud drift, and physical ship wake trails.
   *
   * @param {number} dt Delta time in seconds.
   */
  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);
    this.time += clampedDt;
    this.wakeSystem.update(clampedDt);
  }

  /**
   * Renders the ocean surface, coastal lagoons/surf, and physical ship wakes.
   *
   * @param {{ x: number, y: number, zoom: number }} camera
   *   `x, y`: world coordinates at viewport center (meters).
   *   `zoom`: CSS pixels per meter (e.g., 3.5 = close-up destroyer, 0.025 = 50 km strategic map).
   */
  render(camera) {
    if (this._contextLost || !this.gl) return;
    const gl = this.gl;

    // Auto-sync backing buffer if canvas CSS size changed
    const rectW = Math.max(1, Math.round(this.canvas.clientWidth || this.cssWidth));
    const rectH = Math.max(1, Math.round(this.canvas.clientHeight || this.cssHeight));
    if (rectW !== this.cssWidth || rectH !== this.cssHeight) {
      this.resize(rectW, rectH);
    }

    const backW = this.canvas.width;
    const backH = this.canvas.height;
    // Scale zoom by DPR so camera.zoom always stays in intuitive CSS pixels per meter
    const effectiveZoom = Math.max(1e-5, camera.zoom) * this.dpr;

    gl.viewport(0, 0, backW, backH);

    // --- PASS 1: INFINITE ZOOM OCEAN & SDF COASTLINE ---
    gl.useProgram(this._oceanProgram);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._heightNormalTex);
    gl.uniform1i(this._oceanUniforms.heightNormalTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._foamCausticsTex);
    gl.uniform1i(this._oceanUniforms.foamCausticsTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this._sdfTex);
    gl.uniform1i(this._oceanUniforms.sdfTex, 2);

    const wb = this._worldBounds;
    gl.uniform2f(this._oceanUniforms.resolution, backW, backH);
    gl.uniform2f(this._oceanUniforms.cameraPos, camera.x, camera.y);
    gl.uniform1f(this._oceanUniforms.zoom, effectiveZoom);
    gl.uniform1f(this._oceanUniforms.time, this.time);

    gl.uniform4f(
      this._oceanUniforms.worldBounds,
      wb.minX,
      wb.minY,
      1.0 / Math.max(1, wb.maxX - wb.minX),
      1.0 / Math.max(1, wb.maxY - wb.minY)
    );
    gl.uniform1f(this._oceanUniforms.maxBeachDist, this._maxBeachDist);
    gl.uniform1f(this._oceanUniforms.hasIslands, this._hasIslands ? 1.0 : 0.0);
    gl.uniform1f(this._oceanUniforms.renderIslands, this.options.renderIslands ? 1.0 : 0.0);

    gl.uniform3f(this._oceanUniforms.sunDir, this._sunDir[0], this._sunDir[1], this._sunDir[2]);
    gl.uniform1f(this._oceanUniforms.waveIntensity, this.options.waveIntensity);
    gl.uniform1f(this._oceanUniforms.cloudOpacity, this.options.cloudOpacity);
    gl.uniform2f(
      this._oceanUniforms.currentVel,
      this.options.currentVel.x,
      this.options.currentVel.y
    );

    gl.bindBuffer(gl.ARRAY_BUFFER, this._quadVbo);
    gl.enableVertexAttribArray(this._oceanAttribs.pos);
    gl.vertexAttribPointer(this._oceanAttribs.pos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // --- PASS 2: PHYSICAL SHIP WAKES (KELVIN V-ARMS + PROPELLER PLUMES) ---
    this.wakeSystem.render(
      { x: camera.x, y: camera.y, zoom: effectiveZoom },
      backW,
      backH,
      this.time,
      this._foamCausticsTex
    );
  }

  /**
   * Converts canvas CSS coordinates (sx, sy) into world coordinates in meters.
   *
   * @param {number} sx
   * @param {number} sy
   * @param {{ x: number, y: number, zoom: number }} camera
   * @returns {{ x: number, y: number }}
   */
  screenToWorld(sx, sy, camera) {
    return {
      x: camera.x + (sx - this.cssWidth * 0.5) / camera.zoom,
      y: camera.y + (sy - this.cssHeight * 0.5) / camera.zoom,
    };
  }

  /**
   * Converts world coordinates in meters (wx, wy) into canvas CSS coordinates.
   *
   * @param {number} wx
   * @param {number} wy
   * @param {{ x: number, y: number, zoom: number }} camera
   * @returns {{ x: number, y: number }}
   */
  worldToScreen(wx, wy, camera) {
    return {
      x: (wx - camera.x) * camera.zoom + this.cssWidth * 0.5,
      y: (wy - camera.y) * camera.zoom + this.cssHeight * 0.5,
    };
  }

  /**
   * Exports one of the procedural 1024x1024 seamless textures as a downloadable PNG.
   * @param {'heightNormal' | 'foamCaustics'} type
   */
  exportTexturePNG(type) {
    this.textureGenerator.exportPNG(type);
  }

  /**
   * Returns texture preview data URLs for UI inspection.
   * @param {'heightNormal' | 'foamCaustics'} type
   * @returns {string}
   */
  getTexturePreviewURL(type) {
    return this.textureGenerator.toDataURL(type, { opaquePreview: true });
  }

  /**
   * Returns generation timing telemetry (startup texture bake & SDF bake in ms).
   */
  getStats() {
    return {
      textureGenMs: this.textureGenerator.generationTimeMs,
      sdfBakeMs: this.sdfBakeTimeMs,
      textureSize: this.options.textureSize,
      sdfResolution: this.options.sdfResolution,
    };
  }

  /**
   * Cleans up all WebGL objects and DOM event listeners.
   */
  destroy() {
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);

    if (this.wakeSystem) this.wakeSystem.destroy();

    const gl = this.gl;
    if (gl) {
      if (this._quadVbo) gl.deleteBuffer(this._quadVbo);
      if (this._heightNormalTex) gl.deleteTexture(this._heightNormalTex);
      if (this._foamCausticsTex) gl.deleteTexture(this._foamCausticsTex);
      if (this._sdfTex) gl.deleteTexture(this._sdfTex);
      if (this._oceanProgram) gl.deleteProgram(this._oceanProgram);
    }

    if (this._ownsCanvas && this.canvas.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
  }
}

export default OceanSystem;
