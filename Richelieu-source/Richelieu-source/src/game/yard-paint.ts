/** Découpe au pinceau. Seul le surlignage compte, plus le trait noir qui le touche. */

export type MarkKind = "main" | "secondary" | "casemate" | "aa" | "torpedo" | "catapult";

export interface YardMark {
  id: string;
  kind: MarkKind;
  px: number;
  py: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
  src: string;
  /** Pont rebouché sous la pièce, même cadre que `src`. */
  deck?: string;
  /** 2 = rebouche du pont recalculé sur les planches. */
  deckV?: number;
  /** Portée des tubes, en pixels du dessin, depuis le pivot. */
  reach: number;
  /** 0 = proue, sens horaire. */
  rest: number;
  /** Demi-secteur de rotation, radians. */
  half: number;
  /** Nombre de tubes qui tirent ensemble. */
  tubes?: number;
  /** Calibre, en millimètres. */
  caliber?: number;
  /** Recharge entre deux salves, en secondes. */
  cooldown?: number;
}

const STORE = "fnfl-yard-marks-v1";

export function defaultHalf(kind: MarkKind) {
  switch (kind) {
    case "main":
      return 2.2;
    case "secondary":
      return 1.15;
    case "casemate":
      return 0.61;
    case "aa":
      return Math.PI;
    case "torpedo":
      return 0.85;
    case "catapult":
      return 0.45;
  }
}

export function defaultCooldown(kind: MarkKind) {
  switch (kind) {
    case "main":
      return 0.42;
    case "secondary":
      return 0.28;
    case "casemate":
      return 0.28;
    case "aa":
      return 0.12;
    case "torpedo":
      return 1.35;
    case "catapult":
      return 2.1;
  }
}

export function defaultTubes(kind: MarkKind) {
  switch (kind) {
    case "main":
      return 4;
    case "secondary":
      return 2;
    case "casemate":
      return 1;
    case "aa":
      return 2;
    case "torpedo":
      return 3;
    case "catapult":
      return 1;
  }
}

export function defaultCaliber(kind: MarkKind) {
  switch (kind) {
    case "main":
      return 380;
    case "secondary":
      return 152;
    case "casemate":
      return 138;
    case "aa":
      return 100;
    case "torpedo":
      return 550;
    case "catapult":
      return 0;
  }
}

export function markTubes(m: YardMark) {
  const n = m.tubes ?? defaultTubes(m.kind);
  const cap = m.kind === "torpedo" ? 12 : 8;
  return Math.max(1, Math.min(cap, Math.round(n) || 1));
}

export function markCaliber(m: YardMark) {
  const n = m.caliber ?? defaultCaliber(m.kind);
  return Math.max(0, Math.min(800, Math.round(n) || 0));
}

export function markCooldown(m: YardMark) {
  const n = m.cooldown ?? defaultCooldown(m.kind);
  return Math.max(0.05, Math.min(8, n || 0.05));
}

export function turnRate(kind: MarkKind) {
  switch (kind) {
    case "main":
      return 0.55;
    case "secondary":
      return 0.85;
    case "casemate":
      return 0.6;
    case "aa":
      return 4.5;
    case "torpedo":
      return 0.7;
    case "catapult":
      return 0.35;
  }
}

export function markInk(kind: MarkKind, alpha: number) {
  const rgb =
    kind === "main"
      ? "224,164,90"
      : kind === "secondary"
        ? "186,214,224"
        : kind === "casemate"
          ? "176,148,118"
          : kind === "aa"
          ? "168,198,188"
          : kind === "torpedo"
            ? "126,184,201"
            : "196,154,110";
  return `rgba(${rgb},${alpha})`;
}

export function loadMarks(): Record<string, YardMark[]> {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return {};
    const data = JSON.parse(raw) as Record<string, YardMark[]>;
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function saveMarks(data: Record<string, YardMark[]>) {
  try {
    localStorage.setItem(STORE, JSON.stringify(data));
  } catch {
    /* le dessin reste en mémoire si le stockage est plein */
  }
}

function woodAt(rgba: Uint8ClampedArray, i: number) {
  const o = i * 4;
  const r = rgba[o];
  const g = rgba[o + 1];
  const b = rgba[o + 2];
  const a = rgba[o + 3];
  return a > 16 && r - b > 30 && r - g > 10 && r > 105 && g > 60;
}

function inkAt(rgba: Uint8ClampedArray, i: number) {
  const o = i * 4;
  if (rgba[o + 3] < 40 || woodAt(rgba, i)) return false;
  const r = rgba[o];
  const g = rgba[o + 1];
  const b = rgba[o + 2];
  const lum = (r + g + b) / 3;
  const ch = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
  return lum < 42 && r < 100 && ch < 48;
}

/** Le surlignage, plus au plus un pixel pour rejoindre le trait noir qui délimite l’objet. */
export function snapMask(w: number, h: number, rgba: Uint8ClampedArray, paint: Uint8Array, _margin: number): Uint8Array | null {
  const n = w * h;
  const mask = new Uint8Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (!paint[i] || rgba[i * 4 + 3] < 40 || woodAt(rgba, i)) continue;
    mask[i] = 1;
    total++;
  }
  if (total < 3) return null;
  const neigh: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const add: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (mask[i] || rgba[i * 4 + 3] < 40 || woodAt(rgba, i)) continue;
      let touches = false;
      for (const [dx, dy] of neigh) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (mask[ny * w + nx]) {
          touches = true;
          break;
        }
      }
      if (!touches) continue;
      if (inkAt(rgba, i)) {
        add.push(i);
        continue;
      }
      let nearInk = false;
      for (const [dx, dy] of neigh) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (inkAt(rgba, ny * w + nx)) {
          nearInk = true;
          break;
        }
      }
      if (nearInk) add.push(i);
    }
  }
  for (const i of add) {
    if (mask[i]) continue;
    mask[i] = 1;
    total++;
  }
  for (const i of add) {
    if (inkAt(rgba, i)) continue;
    const x = i % w;
    const y = (i / w) | 0;
    for (const [dx, dy] of neigh) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (mask[j] || !inkAt(rgba, j)) continue;
      mask[j] = 1;
      total++;
    }
  }
  return total >= 3 ? mask : null;
}

/** Morceaux séparés (un trait de gomme entre les deux suffit à les détacher). */
export function splitMask(w: number, h: number, mask: Uint8Array) {
  const n = w * h;
  const seen = new Uint8Array(n);
  const parts: Uint8Array[] = [];
  const qx = new Int32Array(n);
  const qy = new Int32Array(n);
  const neigh: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let i = 0; i < n; i++) {
    if (!mask[i] || seen[i]) continue;
    const part = new Uint8Array(n);
    let count = 0;
    let qs = 0;
    let qe = 0;
    seen[i] = 1;
    part[i] = 1;
    qx[qe] = i % w;
    qy[qe] = (i / w) | 0;
    qe++;
    while (qs < qe) {
      const x = qx[qs];
      const y = qy[qs];
      qs++;
      count++;
      for (const [dx, dy] of neigh) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!mask[j] || seen[j]) continue;
        seen[j] = 1;
        part[j] = 1;
        qx[qe] = nx;
        qy[qe] = ny;
        qe++;
      }
    }
    if (count >= 3) parts.push(part);
  }
  return parts;
}

/** Direction des tubes : l’axe long, vers l’extrémité la plus éloignée du pivot. */
export function guessRest(w: number, mask: Uint8Array): number {
  let n = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    sx += i % w;
    sy += (i / w) | 0;
    n++;
  }
  if (n < 8) return 0;
  const cx = sx / n;
  const cy = sy / n;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const dx = (i % w) - cx;
    const dy = ((i / w) | 0) - cy;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const phi = 0.5 * Math.atan2(2 * xy, xx - yy);
  let dx = Math.cos(phi);
  let dy = Math.sin(phi);
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const p = ((i % w) - cx) * dx + (((i / w) | 0) - cy) * dy;
    if (p > pos) pos = p;
    if (p < neg) neg = p;
  }
  if (-neg > pos) {
    dx = -dx;
    dy = -dy;
  }
  const trace = xx + yy;
  const det = xx * yy - xy * xy;
  const disc = Math.sqrt(Math.max(0, (trace * trace) / 4 - det));
  const l1 = trace / 2 + disc;
  const l2 = trace / 2 - disc;
  if (l2 > 1 && l1 / l2 < 1.35) return 0;
  return Math.atan2(dx, -dy);
}

export function maskReach(w: number, mask: Uint8Array, cx: number, cy: number, rest: number) {
  const dx = Math.sin(rest);
  const dy = -Math.cos(rest);
  let max = 6;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const p = ((i % w) - cx) * dx + (((i / w) | 0) - cy) * dy;
    if (p > max) max = p;
  }
  return max;
}

/** Rebouche le trou avec la couleur des planches du pont, sans les ombres ni les traits noirs. */
export function fillDeck(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  mask: Uint8Array,
  minX: number,
  minY: number,
  bw: number,
  bh: number,
) {
  const od = new Uint8ClampedArray(bw * bh * 4);
  const tone = (samples: { r: number; g: number; b: number; lum: number }[]) => {
    if (!samples.length) return null;
    const bright = Math.max(...samples.map((s) => s.lum));
    const keep = samples.filter((s) => s.lum >= bright - 18);
    let r = 0;
    let g = 0;
    let b = 0;
    for (const s of keep) {
      r += s.r;
      g += s.g;
      b += s.b;
    }
    const n = keep.length;
    return { r: (r / n) | 0, g: (g / n) | 0, b: (b / n) | 0, lum: bright };
  };
  for (let y = 0; y < bh; y++) {
    const sy = y + minY;
    let x0 = bw;
    let x1 = -1;
    for (let x = 0; x < bw; x++) {
      const sx = x + minX;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h || !mask[sy * w + sx]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
    }
    if (x1 < 0) continue;
    const take = (from: number, dir: number) => {
      const samples: { r: number; g: number; b: number; lum: number }[] = [];
      for (let d = 1; d <= 42 && samples.length < 8; d++) {
        const sx = from + dir * d;
        if (sx < 0 || sx >= w) break;
        const j = sy * w + sx;
        if (mask[j] || rgba[j * 4 + 3] < 40 || inkAt(rgba, j) || !woodAt(rgba, j)) continue;
        const r = rgba[j * 4];
        const g = rgba[j * 4 + 1];
        const b = rgba[j * 4 + 2];
        samples.push({ r, g, b, lum: (r + g + b) / 3 });
      }
      return tone(samples);
    };
    let left = take(minX + x0, -1);
    let right = take(minX + x1, 1);
    if (!left || !right) {
      const seek = (dir: number) => {
        for (let dy = 1; dy <= 6; dy++) {
          const ny = sy + dir * dy;
          if (ny < 0 || ny >= h) break;
          const samples: { r: number; g: number; b: number; lum: number }[] = [];
          for (let sx = minX + x0 - 24; sx <= minX + x1 + 24; sx++) {
            if (sx < 0 || sx >= w) continue;
            const j = ny * w + sx;
            if (rgba[j * 4 + 3] < 40 || inkAt(rgba, j) || !woodAt(rgba, j)) continue;
            const r = rgba[j * 4];
            const g = rgba[j * 4 + 1];
            const b = rgba[j * 4 + 2];
            samples.push({ r, g, b, lum: (r + g + b) / 3 });
            if (samples.length >= 10) break;
          }
          const got = tone(samples);
          if (got) return got;
        }
        return null;
      };
      if (!left) left = seek(-1);
      if (!right) right = seek(1);
    }
    let color = left ?? right;
    if (left && right) {
      color = left.lum + 16 < right.lum ? right : right.lum + 16 < left.lum ? left : {
        r: (left.r + right.r) >> 1,
        g: (left.g + right.g) >> 1,
        b: (left.b + right.b) >> 1,
        lum: (left.lum + right.lum) / 2,
      };
    }
    if (!color) {
      const samples: { r: number; g: number; b: number; lum: number }[] = [];
      for (let d = 1; d <= 28 && samples.length < 8; d++) {
        for (const sx of [minX + x0 - d, minX + x1 + d]) {
          if (sx < 0 || sx >= w) continue;
          const j = sy * w + sx;
          if (mask[j] || rgba[j * 4 + 3] < 40 || inkAt(rgba, j)) continue;
          const r = rgba[j * 4];
          const g = rgba[j * 4 + 1];
          const b = rgba[j * 4 + 2];
          const lum = (r + g + b) / 3;
          if (lum < 70) continue;
          samples.push({ r, g, b, lum });
        }
      }
      color = tone(samples);
    }
    if (!color) continue;
    for (let x = x0; x <= x1; x++) {
      const sx = x + minX;
      if (!mask[sy * w + sx]) continue;
      const o = (y * bw + x) * 4;
      od[o] = color.r;
      od[o + 1] = color.g;
      od[o + 2] = color.b;
      od[o + 3] = 255;
    }
  }
  return od;
}

export function extractCut(rgba: Uint8ClampedArray, w: number, h: number, mask: Uint8Array) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      sx += x;
      sy += y;
      n++;
    }
  }
  if (n < 3) return null;
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const canvas = document.createElement("canvas");
  canvas.width = bw;
  canvas.height = bh;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const out = g.createImageData(bw, bh);
  const od = out.data;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const i = (y + minY) * w + (x + minX);
      if (!mask[i]) continue;
      const s = i * 4;
      const d = (y * bw + x) * 4;
      od[d] = rgba[s];
      od[d + 1] = rgba[s + 1];
      od[d + 2] = rgba[s + 2];
      od[d + 3] = 255;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const d = (y * bw + x) * 4;
        if (od[d + 3] > 0) continue;
        let r = 0;
        let gv = 0;
        let b = 0;
        let c = 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
          const e = (ny * bw + nx) * 4;
          if (od[e + 3] === 0) continue;
          r += od[e];
          gv += od[e + 1];
          b += od[e + 2];
          c++;
        }
        if (!c) continue;
        od[d] = (r / c) | 0;
        od[d + 1] = (gv / c) | 0;
        od[d + 2] = (b / c) | 0;
      }
    }
  }
  g.putImageData(out, 0, 0);
  const deckPx = fillDeck(rgba, w, h, mask, minX, minY, bw, bh);
  const deckCanvas = document.createElement("canvas");
  deckCanvas.width = bw;
  deckCanvas.height = bh;
  const dg = deckCanvas.getContext("2d");
  if (dg) {
    const deckData = dg.createImageData(bw, bh);
    deckData.data.set(deckPx);
    dg.putImageData(deckData, 0, 0);
  }
  const cx = sx / n;
  const cy = sy / n;
  const rest = guessRest(w, mask);
  const reach = maskReach(w, mask, cx, cy, rest);
  return {
    px: cx,
    py: cy,
    ox: cx - minX,
    oy: cy - minY,
    w: bw,
    h: bh,
    src: canvas.toDataURL("image/png"),
    deck: deckCanvas.toDataURL("image/png"),
    reach,
    rest,
  };
}

export function rasterizeStroke(w: number, h: number, pts: readonly { x: number; y: number }[], radius: number) {
  const mask = new Uint8Array(w * h);
  const r = Math.max(1, radius);
  const r2 = r * r;
  for (const p of pts) {
    const x0 = Math.max(0, Math.floor(p.x - r));
    const x1 = Math.min(w - 1, Math.ceil(p.x + r));
    const y0 = Math.max(0, Math.floor(p.y - r));
    const y1 = Math.min(h - 1, Math.ceil(p.y + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - p.x;
        const dy = y + 0.5 - p.y;
        if (dx * dx + dy * dy <= r2) mask[y * w + x] = 1;
      }
    }
  }
  return mask;
}

export function hitMark(marks: readonly YardMark[], x: number, y: number) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (x >= m.px - m.ox - 6 && x < m.px - m.ox + m.w + 6 && y >= m.py - m.oy - 6 && y < m.py - m.oy + m.h + 6) return m;
  }
  return null;
}
