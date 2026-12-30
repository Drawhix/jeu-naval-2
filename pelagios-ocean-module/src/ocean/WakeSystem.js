/**
 * @fileoverview Physical ship wake ribbon system for 2D top-down naval combat games.
 *
 * Tracks each ship's continuous trajectory by `id` (supporting tight turns, speed changes,
 * and natural fade-out after a ship stops or is removed) and dynamically builds three
 * sculpted animated WebGL triangle-strip layers every frame at 60 FPS:
 *  1. Continuous Bow-to-Kelvin V-Wave Wings (wrapping snugly from the pointed bow tip,
 *     hugging both hull flanks, and sweeping cleanly outward into sculpted curling Kelvin
 *     arms along the ship's real turning arc).
 *  2. Secondary Outer Kelvin Echo Wavelets (delicate wider V-ribbons on Cruisers & Battleships).
 *  3. Sculpted Turbulent Stern Propeller Plume (braided chevron foam core, clear-water
 *     pockets, and feathery wispy outer streamers widening and drifting with the current).
 *
 * Zero external dependencies — pure ES6 JavaScript + native WebGL.
 */

import { WAKE_VERTEX_SHADER, WAKE_FRAGMENT_SHADER } from '../shaders/ocean.glsl.js';

const FLOATS_PER_VERTEX = 7; // [worldX, worldY, uvAcross, uvArcNorm, ageNorm, energy, type]
const KELVIN_TAN_ANGLE = Math.tan((19.47 * Math.PI) / 180); // ~0.3535 exact Kelvin half-angle

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`WakeSystem shader compile error:\n${log}`);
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
    throw new Error(`WakeSystem program link error:\n${log}`);
  }
  return prog;
}

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Physical ship wake manager and single-draw-call WebGL ribbon renderer.
 */
export class WakeSystem {
  /**
   * @param {WebGLRenderingContext} gl
   * @param {Object} [options]
   * @param {number} [options.plumeMaxAge=22] Lifetime in seconds of the central propeller wake.
   * @param {number} [options.kelvinMaxAge=17] Lifetime in seconds of the Kelvin bow V-arms.
   * @param {number} [options.referenceSpeed=16] Speed (m/s) corresponding to full wake energy.
   * @param {number} [options.maxVertices=140000] Initial dynamic vertex buffer capacity.
   * @param {{ x: number, y: number }} [options.currentVel] Ocean surface current vector (m/s).
   */
  constructor(gl, options = {}) {
    this.gl = gl;
    this.plumeMaxAge = options.plumeMaxAge ?? 22.0;
    this.kelvinMaxAge = options.kelvinMaxAge ?? 17.0;
    this.referenceSpeed = options.referenceSpeed ?? 16.0;
    this.currentVel = {
      x: options.currentVel?.x ?? 1.2,
      y: options.currentVel?.y ?? 0.5,
    };

    /** @type {Map<string|number, Object>} */
    this._trails = new Map();
    /** @type {Array<Object>} */
    this._activeShips = [];

    this._vertexCapacity = options.maxVertices ?? 140000;
    this._vertexData = new Float32Array(this._vertexCapacity * FLOATS_PER_VERTEX);
    this._vertexCount = 0;

    this._initGL();
  }

  _initGL() {
    const gl = this.gl;
    this._program = createProgram(gl, WAKE_VERTEX_SHADER, WAKE_FRAGMENT_SHADER);

    this._attribs = {
      worldPos: gl.getAttribLocation(this._program, 'aWorldPos'),
      uv: gl.getAttribLocation(this._program, 'aUv'),
      ageIntensity: gl.getAttribLocation(this._program, 'aAgeIntensity'),
      type: gl.getAttribLocation(this._program, 'aType'),
    };

    this._uniforms = {
      resolution: gl.getUniformLocation(this._program, 'uResolution'),
      cameraPos: gl.getUniformLocation(this._program, 'uCameraPos'),
      zoom: gl.getUniformLocation(this._program, 'uZoom'),
      time: gl.getUniformLocation(this._program, 'uTime'),
      foamCausticsTex: gl.getUniformLocation(this._program, 'uFoamCausticsTex'),
      currentVel: gl.getUniformLocation(this._program, 'uCurrentVel'),
    };

    this._vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this._vertexData.byteLength, gl.DYNAMIC_DRAW);
  }

  restoreContext(gl) {
    this.gl = gl;
    this._initGL();
  }

  setCurrentVelocity(vx, vy) {
    this.currentVel.x = vx;
    this.currentVel.y = vy;
  }

  /**
   * Updates the current list of ships tracked by the wake engine.
   * @param {Array<{ id: string|number, x: number, y: number, angle: number, speed: number, length: number, width: number }>} ships
   */
  setShips(ships) {
    this._activeShips = Array.isArray(ships) ? ships : [];
  }

  clear() {
    this._trails.clear();
    this._vertexCount = 0;
  }

  /**
   * Advances wake physics, records curved trajectory nodes, and ages/drifts water parcels.
   * @param {number} dt Frame delta time in seconds.
   */
  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);

    const driftX = this.currentVel.x * clampedDt * 0.55;
    const driftY = this.currentVel.y * clampedDt * 0.55;

    // 1. Age and drift existing trail nodes
    for (const [id, trail] of this._trails.entries()) {
      const plume = trail.plume;
      for (let i = plume.length - 1; i >= 0; i--) {
        const n = plume[i];
        n.age += clampedDt;
        n.x += driftX;
        n.y += driftY;
        if (n.age >= n.maxAge) plume.splice(i, 1);
      }

      const kelvin = trail.kelvin;
      for (let i = kelvin.length - 1; i >= 0; i--) {
        const k = kelvin[i];
        k.age += clampedDt;
        k.bx += driftX * 0.45;
        k.by += driftY * 0.45;
        // Smooth physical outward Kelvin wave dispersion (fast initial peel around bow, tapering gently)
        k.offset += (k.vOut * clampedDt) / (1.0 + k.age * 0.085);
        if (k.age >= k.maxAge) kelvin.splice(i, 1);
      }

      trail.active = false;
      if (plume.length === 0 && kelvin.length === 0 && trail.orphanedFrames > 10) {
        this._trails.delete(id);
      } else {
        trail.orphanedFrames++;
      }
    }

    // 2. Sample current ships and append curved trajectory nodes
    for (let i = 0; i < this._activeShips.length; i++) {
      const ship = this._activeShips[i];
      if (!ship || ship.id === undefined || ship.id === null) continue;

      const length = Math.max(ship.length ?? 110, 12);
      const width = Math.max(ship.width ?? 14, 3);
      const angle = ship.angle ?? 0;
      const speed = Math.max(ship.speed ?? 0, 0);

      let trail = this._trails.get(ship.id);
      if (!trail) {
        trail = {
          id: ship.id,
          plume: [],
          kelvin: [],
          arcNorm: 0,
          kelvinArcNorm: 0,
          lastEmitTime: 0,
          lastKelvinTime: 0,
          lastAngle: angle,
          active: true,
          orphanedFrames: 0,
          shipSnapshot: null,
        };
        this._trails.set(ship.id, trail);
      }

      trail.active = true;
      trail.orphanedFrames = 0;
      trail.shipSnapshot = { x: ship.x, y: ship.y, angle, speed, length, width };
      trail.lastEmitTime += clampedDt;
      trail.lastKelvinTime += clampedDt;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const nx = -sinA;
      const ny = cosA;

      const energy = Math.min(1.0, Math.pow(speed / this.referenceSpeed, 0.62));
      if (speed < 0.35) continue;

      // Larger hulls (Cruisers & Battleships) generate proportionally longer, grander wakes
      const sizeScale = Math.min(1.7, Math.max(0.75, length / 145));
      const plumeLife = this.plumeMaxAge * sizeScale;
      const kelvinLife = this.kelvinMaxAge * sizeScale;
      const invWidth = 1.0 / Math.max(width, 6);

      // --- A. Stern Propeller Plume Node (tucked cleanly under the stern transom) ---
      const sternX = ship.x - cosA * (length * 0.43);
      const sternY = ship.y - sinA * (length * 0.43);

      const plume = trail.plume;
      const lastP = plume.length > 0 ? plume[plume.length - 1] : null;
      const distP = lastP ? Math.hypot(sternX - lastP.x, sternY - lastP.y) : Infinity;
      const dAng = Math.abs(angleDelta(trail.lastAngle, angle));
      const stepP = Math.max(3.5, width * 0.42);

      if (!lastP || distP >= stepP || (dAng >= 0.04 && distP >= stepP * 0.25) || trail.lastEmitTime >= 0.10) {
        if (lastP && distP < 1200) {
          // Normalize arc length by ship beam so chevron patterns scale identically for DD, CL & BB!
          trail.arcNorm += distP * invWidth;
        }
        plume.push({
          x: sternX,
          y: sternY,
          nx,
          ny,
          age: 0,
          maxAge: plumeLife,
          baseHalfW: width * 0.68,
          energy,
          arcNorm: trail.arcNorm,
        });
        trail.lastEmitTime = 0;
        trail.lastAngle = angle;
      }

      // --- B. Bow-to-Kelvin V-Wave Node (originates right at the pointed bow tip!) ---
      const bowX = ship.x + cosA * (length * 0.50);
      const bowY = ship.y + sinA * (length * 0.50);

      const kelvin = trail.kelvin;
      const lastK = kelvin.length > 0 ? kelvin[kelvin.length - 1] : null;
      const distK = lastK ? Math.hypot(bowX - lastK.bx, bowY - lastK.by) : Infinity;
      const stepK = Math.max(4.0, width * 0.45);

      if (!lastK || distK >= stepK || (dAng >= 0.045 && distK >= stepK * 0.3) || trail.lastKelvinTime >= 0.11) {
        if (lastK && distK < 1200) {
          trail.kelvinArcNorm += distK * invWidth;
        }
        // Kelvin wave spreads smoothly at ~19.47 deg (slightly wider peel for broad battleship hulls)
        const vOut = Math.max(speed * KELVIN_TAN_ANGLE * 0.94, 1.8);
        kelvin.push({
          bx: bowX,
          by: bowY,
          nx,
          ny,
          offset: width * 0.16,
          vOut,
          age: 0,
          maxAge: kelvinLife,
          armHalfW: Math.max(5.5, width * 0.56),
          shipWidth: width,
          energy,
          arcNorm: trail.kelvinArcNorm,
        });
        trail.lastKelvinTime = 0;
      }
    }
  }

  _ensureCapacity(neededVerts) {
    if (neededVerts <= this._vertexCapacity) return;
    while (this._vertexCapacity < neededVerts) {
      this._vertexCapacity *= 2;
    }
    const next = new Float32Array(this._vertexCapacity * FLOATS_PER_VERTEX);
    next.set(this._vertexData);
    this._vertexData = next;

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this._vertexData.byteLength, gl.DYNAMIC_DRAW);
  }

  _pushQuad(
    x0L, y0L, u0L, v0L, age0, e0,
    x0R, y0R, u0R, v0R,
    x1L, y1L, u1L, v1L, age1, e1,
    x1R, y1R, u1R, v1R,
    type
  ) {
    this._ensureCapacity(this._vertexCount + 6);
    const buf = this._vertexData;
    let o = this._vertexCount * FLOATS_PER_VERTEX;

    // Triangle 1: 0L -> 0R -> 1L
    buf[o++] = x0L; buf[o++] = y0L; buf[o++] = u0L; buf[o++] = v0L; buf[o++] = age0; buf[o++] = e0; buf[o++] = type;
    buf[o++] = x0R; buf[o++] = y0R; buf[o++] = u0R; buf[o++] = v0R; buf[o++] = age0; buf[o++] = e0; buf[o++] = type;
    buf[o++] = x1L; buf[o++] = y1L; buf[o++] = u1L; buf[o++] = v1L; buf[o++] = age1; buf[o++] = e1; buf[o++] = type;

    // Triangle 2: 0R -> 1R -> 1L
    buf[o++] = x0R; buf[o++] = y0R; buf[o++] = u0R; buf[o++] = v0R; buf[o++] = age0; buf[o++] = e0; buf[o++] = type;
    buf[o++] = x1R; buf[o++] = y1R; buf[o++] = u1R; buf[o++] = v1R; buf[o++] = age1; buf[o++] = e1; buf[o++] = type;
    buf[o++] = x1L; buf[o++] = y1L; buf[o++] = u1L; buf[o++] = v1L; buf[o++] = age1; buf[o++] = e1; buf[o++] = type;

    this._vertexCount += 6;
  }

  /**
   * Builds all sculpted wake ribbons into one batched vertex buffer.
   */
  _rebuildGeometry() {
    this._vertexCount = 0;

    for (const trail of this._trails.values()) {
      const snap = trail.shipSnapshot;

      // 1. Continuous Bow-to-Kelvin V-Wave Wings (+ optional secondary echo crest on big ships)
      const kelvin = trail.kelvin;
      if (kelvin.length >= 1) {
        const hasLiveHead = trail.active && snap && snap.speed >= 0.35;
        const count = hasLiveHead ? kelvin.length + 1 : kelvin.length;
        const invW = snap ? 1.0 / Math.max(snap.width, 6) : 1.0 / 14.0;

        const getKelvinNode = (idx) => {
          if (idx < kelvin.length) return kelvin[idx];
          const cosA = Math.cos(snap.angle);
          const sinA = Math.sin(snap.angle);
          const last = kelvin[kelvin.length - 1];
          const bx = snap.x + cosA * (snap.length * 0.50);
          const by = snap.y + sinA * (snap.length * 0.50);
          const d = Math.hypot(bx - last.bx, by - last.by);
          return {
            bx,
            by,
            nx: -sinA,
            ny: cosA,
            offset: snap.width * 0.08,
            age: 0,
            maxAge: last.maxAge,
            armHalfW: Math.max(4.5, snap.width * 0.44),
            shipWidth: snap.width,
            energy: Math.min(1.0, Math.pow(snap.speed / this.referenceSpeed, 0.62)),
            arcNorm: last.arcNorm + (d < 800 ? d * invW : 0),
          };
        };

        for (let i = 0; i < count - 1; i++) {
          const a = getKelvinNode(i);
          const b = getKelvinNode(i + 1);
          if (Math.hypot(b.bx - a.bx, b.by - a.by) > 900) continue;

          const ageA = Math.min(1.0, a.age / a.maxAge);
          const ageB = Math.min(1.0, b.age / b.maxAge);

          // Ribbon widens gracefully from tight bow curl into sweeping feathery Kelvin wing
          const wA = a.armHalfW * (0.68 + 2.35 * Math.pow(ageA, 0.72));
          const wB = b.armHalfW * (0.68 + 2.35 * Math.pow(ageB, 0.72));

          // Starboard V-wing (+normal): uvAcross = -1 inward, +1 outward
          const sAx = a.bx + a.nx * a.offset;
          const sAy = a.by + a.ny * a.offset;
          const sBx = b.bx + b.nx * b.offset;
          const sBy = b.by + b.ny * b.offset;

          this._pushQuad(
            sAx - a.nx * wA, sAy - a.ny * wA, -1.0, a.arcNorm, ageA, a.energy,
            sAx + a.nx * wA, sAy + a.ny * wA,  1.0, a.arcNorm,
            sBx - b.nx * wB, sBy - b.ny * wB, -1.0, b.arcNorm, ageB, b.energy,
            sBx + b.nx * wB, sBy + b.ny * wB,  1.0, b.arcNorm,
            1.0
          );

          // Port V-wing (-normal): uvAcross = -1 inward, +1 outward
          const pAx = a.bx - a.nx * a.offset;
          const pAy = a.by - a.ny * a.offset;
          const pBx = b.bx - b.nx * b.offset;
          const pBy = b.by - b.ny * b.offset;

          this._pushQuad(
            pAx + a.nx * wA, pAy + a.ny * wA, -1.0, a.arcNorm, ageA, a.energy,
            pAx - a.nx * wA, pAy - a.ny * wA,  1.0, a.arcNorm,
            pBx + b.nx * wB, pBy + b.ny * wB, -1.0, b.arcNorm, ageB, b.energy,
            pBx - b.nx * wB, pBy - b.ny * wB,  1.0, b.arcNorm,
            1.0
          );

          // Secondary subtle outer echo Kelvin wave on larger hulls (Cruisers & Battleships)
          if (a.shipWidth >= 18) {
            const off2A = a.offset * 1.48 + a.shipWidth * 0.25;
            const off2B = b.offset * 1.48 + b.shipWidth * 0.25;
            const w2A = wA * 0.58;
            const w2B = wB * 0.58;

            const s2Ax = a.bx + a.nx * off2A;
            const s2Ay = a.by + a.ny * off2A;
            const s2Bx = b.bx + b.nx * off2B;
            const s2By = b.by + b.ny * off2B;

            this._pushQuad(
              s2Ax - a.nx * w2A, s2Ay - a.ny * w2A, -1.0, a.arcNorm + 1.7, ageA, a.energy,
              s2Ax + a.nx * w2A, s2Ay + a.ny * w2A,  1.0, a.arcNorm + 1.7,
              s2Bx - b.nx * w2B, s2By - b.ny * w2B, -1.0, b.arcNorm + 1.7, ageB, b.energy,
              s2Bx + b.nx * w2B, s2By + b.ny * w2B,  1.0, b.arcNorm + 1.7,
              2.0
            );

            const p2Ax = a.bx - a.nx * off2A;
            const p2Ay = a.by - a.ny * off2A;
            const p2Bx = b.bx - b.nx * off2B;
            const p2By = b.by - b.ny * off2B;

            this._pushQuad(
              p2Ax + a.nx * w2A, p2Ay + a.ny * w2A, -1.0, a.arcNorm + 1.7, ageA, a.energy,
              p2Ax - a.nx * w2A, p2Ay - a.ny * w2A,  1.0, a.arcNorm + 1.7,
              p2Bx + b.nx * w2B, p2By + b.ny * w2B, -1.0, b.arcNorm + 1.7, ageB, b.energy,
              p2Bx - b.nx * w2B, p2By - b.ny * w2B,  1.0, b.arcNorm + 1.7,
              2.0
            );
          }
        }
      }

      // 2. Sculpted Central Turbulent Stern Propeller Plume (Row 1 Style)
      const plume = trail.plume;
      if (plume.length >= 1) {
        const hasLiveStern = trail.active && snap && snap.speed >= 0.35;
        const count = hasLiveStern ? plume.length + 1 : plume.length;
        const invW = snap ? 1.0 / Math.max(snap.width, 6) : 1.0 / 14.0;

        const getPlumeNode = (idx) => {
          if (idx < plume.length) return plume[idx];
          const cosA = Math.cos(snap.angle);
          const sinA = Math.sin(snap.angle);
          const last = plume[plume.length - 1];
          const sx = snap.x - cosA * (snap.length * 0.43);
          const sy = snap.y - sinA * (snap.length * 0.43);
          const d = Math.hypot(sx - last.x, sy - last.y);
          return {
            x: sx,
            y: sy,
            nx: -sinA,
            ny: cosA,
            age: 0,
            maxAge: last.maxAge,
            baseHalfW: snap.width * 0.64,
            energy: Math.min(1.0, Math.pow(snap.speed / this.referenceSpeed, 0.62)),
            arcNorm: last.arcNorm + (d < 800 ? d * invW : 0),
          };
        };

        for (let i = 0; i < count - 1; i++) {
          const a = getPlumeNode(i);
          const b = getPlumeNode(i + 1);
          if (Math.hypot(b.x - a.x, b.y - a.y) > 900) continue;

          const ageA = Math.min(1.0, a.age / a.maxAge);
          const ageB = Math.min(1.0, b.age / b.maxAge);

          // Generous ribbon width gives feathery outer diagonal wisps room to fan out cleanly
          const hwA = a.baseHalfW * (0.95 + 3.45 * Math.pow(ageA, 0.62));
          const hwB = b.baseHalfW * (0.95 + 3.45 * Math.pow(ageB, 0.62));

          this._pushQuad(
            a.x - a.nx * hwA, a.y - a.ny * hwA, -1.0, a.arcNorm, ageA, a.energy,
            a.x + a.nx * hwA, a.y + a.ny * hwA,  1.0, a.arcNorm,
            b.x - b.nx * hwB, b.y - b.ny * hwB, -1.0, b.arcNorm, ageB, b.energy,
            b.x + b.nx * hwB, b.y + b.ny * hwB,  1.0, b.arcNorm,
            0.0
          );
        }
      }
    }
  }

  /**
   * Renders all ship wakes in a single batched WebGL draw call.
   */
  render(camera, width, height, time, foamCausticsTex) {
    this._rebuildGeometry();
    if (this._vertexCount === 0) return;

    const gl = this.gl;
    gl.useProgram(this._program);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, foamCausticsTex);
    gl.uniform1i(this._uniforms.foamCausticsTex, 0);

    gl.uniform2f(this._uniforms.resolution, width, height);
    gl.uniform2f(this._uniforms.cameraPos, camera.x, camera.y);
    gl.uniform1f(this._uniforms.zoom, camera.zoom);
    gl.uniform1f(this._uniforms.time, time);
    gl.uniform2f(this._uniforms.currentVel, this.currentVel.x, this.currentVel.y);

    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.bufferSubData(
      gl.ARRAY_BUFFER,
      0,
      this._vertexData.subarray(0, this._vertexCount * FLOATS_PER_VERTEX)
    );

    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(this._attribs.worldPos);
    gl.vertexAttribPointer(this._attribs.worldPos, 2, gl.FLOAT, false, stride, 0);

    gl.enableVertexAttribArray(this._attribs.uv);
    gl.vertexAttribPointer(this._attribs.uv, 2, gl.FLOAT, false, stride, 8);

    gl.enableVertexAttribArray(this._attribs.ageIntensity);
    gl.vertexAttribPointer(this._attribs.ageIntensity, 2, gl.FLOAT, false, stride, 16);

    gl.enableVertexAttribArray(this._attribs.type);
    gl.vertexAttribPointer(this._attribs.type, 1, gl.FLOAT, false, stride, 24);

    gl.drawArrays(gl.TRIANGLES, 0, this._vertexCount);
    gl.disable(gl.BLEND);
  }

  destroy() {
    const gl = this.gl;
    if (!gl) return;
    if (this._vbo) gl.deleteBuffer(this._vbo);
    if (this._program) gl.deleteProgram(this._program);
    this._trails.clear();
  }
}

export default WakeSystem;
