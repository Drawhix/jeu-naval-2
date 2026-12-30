import { useEffect, useRef, useState, type PointerEvent } from "react";
import { loadCustomShips, replaceCustomShips, saveCustomShip, type CustomMount, type CustomShip, type PlaneRole, type ShellType } from "@/game/custom-ships";
import { saveFleet, type FleetFile } from "@/game/fleet-store";
import { readFleet } from "@/game/fleet-load";
import { SHEETS } from "@/game/sheet-catalog";
import {
  defaultCaliber,
  defaultCooldown,
  defaultTubes,
  guessRest,
  type MarkKind,
} from "@/game/yard-paint";

const WORK = "fnfl-sheet-work-v1";
const ACTIVE = "fnfl-active-ship";

const SHELLS: { id: ShellType; label: string }[] = [
  { id: "ap", label: "Obus AP" },
  { id: "he", label: "Obus HE" },
  { id: "aa", label: "Obus DCA" },
];

const PLANES: { id: PlaneRole; label: string }[] = [
  { id: "fighter", label: "Chasseur" },
  { id: "torpedo", label: "Torpilleur" },
  { id: "bomber", label: "Bombardier" },
  { id: "skip", label: "Bombardier à ricochet" },
  { id: "asw", label: "Avion ASM" },
];

const KINDS: { id: MarkKind; label: string }[] = [
  { id: "main", label: "Principale" },
  { id: "secondary", label: "Secondaire" },
  { id: "casemate", label: "Casemate" },
  { id: "aa", label: "DCA" },
  { id: "torpedo", label: "Tube" },
  { id: "catapult", label: "Catapulte" },
];

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Piece {
  id: string;
  group: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  artRest: number;
}

interface Spec {
  kind: MarkKind;
  kinds: MarkKind[];
  shell: ShellType;
  plane: PlaneRole;
  planes: PlaneRole[];
  rest: number;
  sector: number;
  sweep: number;
  tubes: number;
  caliber: number;
  cooldown: number;
  turn: number;
  range: number;
  dispersion: number;
  shotSpeed: number;
  damage: number;
  scale: number;
  /** La partie couverte par la coque ne se dessine pas. */
  underDeck: boolean;
  /** Pivot, en pixels du dessin, depuis le centre du sprite. */
  pivotX: number;
  pivotY: number;
}

interface Mount extends Spec {
  id: string;
  sourceId: string;
  group: string;
  src: string;
  w: number;
  h: number;
  artRest: number;
  px: number;
  py: number;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  kind: MarkKind;
  scale: number;
  trail: { x: number; y: number }[];
}

interface Work {
  name?: string;
  year?: number;
  speed?: number;
  turn?: number;
  hp?: number;
  mounts?: Mount[];
  templates?: Record<string, Spec>;
}

function wrapAng(d: number) {
  const tau = Math.PI * 2;
  while (d > Math.PI) d -= tau;
  while (d < -Math.PI) d += tau;
  return d;
}

function clampAim(desired: number, arc: number, half: number) {
  let off = wrapAng(desired - arc);
  if (Math.abs(off) > half) off = Math.sign(off) * half;
  return wrapAng(arc + off);
}

function degOf(rad: number) {
  return ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360;
}

function radOf(deg: number) {
  return (deg * Math.PI) / 180;
}

function spriteLocal(m: { px: number; py: number; artRest: number; scale: number; pivotX?: number; pivotY?: number }, x: number, y: number, ang: number) {
  const rot = ang - m.artRest;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const dx = x - m.px;
  const dy = y - m.py;
  return {
    x: (dx * c + dy * s) / m.scale + (m.pivotX ?? 0),
    y: (-dx * s + dy * c) / m.scale + (m.pivotY ?? 0),
  };
}

function arcStep(current: number, desired: number, sector: number, half: number) {
  if (half >= Math.PI - 0.001) return wrapAng(desired - current);
  const from = Math.max(-half, Math.min(half, wrapAng(current - sector)));
  const to = Math.max(-half, Math.min(half, wrapAng(desired - sector)));
  return to - from;
}

function barrelTips(img: HTMLImageElement, artRest: number, tubes: number) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return [{ x: 0, y: -h / 2 }];
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h).data;
  const fwX = Math.sin(artRest);
  const fwY = -Math.cos(artRest);
  const latX = Math.cos(artRest);
  const latY = Math.sin(artRest);
  const cx = w / 2;
  const cy = h / 2;
  let fMax = -1e9;
  const pts: { x: number; y: number; f: number; l: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 30) continue;
      const dx = x - cx;
      const dy = y - cy;
      const f = dx * fwX + dy * fwY;
      const l = dx * latX + dy * latY;
      if (f > fMax) fMax = f;
      pts.push({ x: dx, y: dy, f, l });
    }
  }
  if (!pts.length) return [{ x: 0, y: -h / 2 }];
  const front = pts.filter((p) => p.f >= fMax - 3.5);
  front.sort((a, b) => a.l - b.l);
  const clusters: { x: number; y: number; l: number; n: number }[] = [];
  for (const p of front) {
    const last = clusters[clusters.length - 1];
    if (!last || p.l - last.l > 2.8) clusters.push({ x: p.x, y: p.y, l: p.l, n: 1 });
    else {
      last.x += p.x;
      last.y += p.y;
      last.l = p.l;
      last.n += 1;
    }
  }
  const tips = clusters.map((c) => ({ x: c.x / c.n, y: c.y / c.n, l: c.l }));
  if (!tips.length) return [{ x: fwX * fMax, y: fwY * fMax }];
  if (tubes <= 1) {
    const mid = tips[Math.floor((tips.length - 1) / 2)];
    return [{ x: mid.x, y: mid.y }];
  }
  if (tips.length === tubes) return tips.map((t) => ({ x: t.x, y: t.y }));
  const l0 = tips[0].l;
  const l1 = tips[tips.length - 1].l;
  const f = front.reduce((sum, p) => sum + p.f, 0) / front.length;
  const out: { x: number; y: number }[] = [];
  for (let k = 0; k < tubes; k++) {
    const l = l0 + ((l1 - l0) * k) / (tubes - 1);
    out.push({ x: fwX * f + latX * l, y: fwY * f + latY * l });
  }
  return out;
}

function guessKind(w: number, h: number): MarkKind {
  if (w > h * 1.15 && h < 140) return "catapult";
  if (w < 60 && h < 80) return "aa";
  if (h > 165 || w > 105) return "main";
  return "secondary";
}

function defaultShell(kind: MarkKind): ShellType {
  if (kind === "main") return "ap";
  if (kind === "aa") return "aa";
  return "he";
}

function planesOf(m: { plane?: PlaneRole; planes?: PlaneRole[] }): PlaneRole[] {
  const list = m.planes?.filter(Boolean);
  if (list && list.length) return list;
  return [m.plane || "fighter"];
}

function rolesOf(m: { kind: MarkKind; kinds?: MarkKind[] }) {
  const list = m.kinds?.filter(Boolean);
  if (list && list.length) return list.includes(m.kind) ? list : [m.kind, ...list];
  return [m.kind];
}

function defaultsFor(kind: MarkKind): Spec {
  const sweep = kind === "aa" ? 360 : kind === "main" ? 300 : kind === "casemate" ? 70 : kind === "secondary" ? 160 : kind === "torpedo" ? 90 : 50;
  const turn = kind === "main" ? 25 : kind === "casemate" ? 28 : kind === "secondary" ? 40 : kind === "aa" ? 120 : kind === "torpedo" ? 30 : 15;
  const range = kind === "main" ? 780 : kind === "casemate" || kind === "secondary" ? 520 : kind === "aa" ? 260 : kind === "torpedo" ? 420 : 300;
  const dispersion = kind === "main" ? 3.2 : kind === "aa" ? 8 : kind === "torpedo" ? 2.2 : kind === "casemate" ? 5 : 4.4;
  const shotSpeed = kind === "main" ? 420 : kind === "torpedo" ? 160 : kind === "aa" ? 380 : kind === "catapult" ? 90 : kind === "casemate" ? 320 : 340;
  const damage = kind === "main" ? 100 : kind === "secondary" ? 28 : kind === "casemate" ? 26 : kind === "aa" ? 8 : kind === "torpedo" ? 70 : 0;
  return {
    kind,
    kinds: [kind],
    shell: defaultShell(kind),
    plane: "fighter",
    planes: ["fighter"],
    rest: 0,
    sector: 0,
    sweep,
    tubes: defaultTubes(kind),
    caliber: defaultCaliber(kind),
    cooldown: defaultCooldown(kind),
    turn,
    range,
    dispersion,
    shotSpeed,
    damage,
    scale: 1,
    underDeck: kind === "casemate",
    pivotX: 0,
    pivotY: 0,
  };
}

function specOf(m: Mount): Spec {
  return {
    kind: m.kind,
    kinds: rolesOf(m),
    shell: m.shell || defaultShell(m.kind),
    plane: planesOf(m)[0],
    planes: planesOf(m),
    rest: m.rest,
    sector: m.sector,
    sweep: m.sweep,
    tubes: m.tubes,
    caliber: m.caliber,
    cooldown: m.cooldown,
    turn: m.turn,
    range: m.range,
    dispersion: m.dispersion,
    shotSpeed: m.shotSpeed,
    damage: m.damage,
    scale: m.scale,
    underDeck: !!m.underDeck,
    pivotX: m.pivotX ?? 0,
    pivotY: m.pivotY ?? 0,
  };
}

function loadBag(): Record<string, Work> {
  try {
    const raw = localStorage.getItem(WORK);
    if (!raw) return {};
    const data = JSON.parse(raw) as Record<string, Work> & Work;
    if (data && Array.isArray(data.mounts)) return { dunkerque: data };
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function richer(a: Work | undefined, b: Work | undefined) {
  if (!a) return b;
  if (!b) return a;
  return (b.mounts?.length ?? 0) > (a.mounts?.length ?? 0) ? b : a;
}

function mergeWork(local: Record<string, Work>, disk: Record<string, unknown>) {
  const out: Record<string, Work> = { ...local };
  for (const [id, value] of Object.entries(disk)) {
    if (!value || typeof value !== "object") continue;
    out[id] = richer(out[id], value as Work) ?? (value as Work);
  }
  return out;
}

function white(r: number, g: number, b: number) {
  return r > 242 && g > 242 && b > 242;
}

function hullCover(img: HTMLImageElement, box: Rect) {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return canvas;
  g.drawImage(img, 0, 0);
  const frame = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = frame.data;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      const onHull = x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h;
      const ship = onHull && !white(d[i], d[i + 1], d[i + 2]);
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = ship ? 255 : 0;
    }
  }
  g.putImageData(frame, 0, 0);
  return canvas;
}

function extract(img: HTMLImageElement) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return { pieces: [] as Piece[], hull: { x: 0, y: 0, w, h } };
  g.drawImage(img, 0, 0);
  const rgba = g.getImageData(0, 0, w, h).data;
  const cols = new Int32Array(w);
  for (let y = 0; y < h; y += 3) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (!white(rgba[o], rgba[o + 1], rgba[o + 2])) cols[x]++;
    }
  }
  const limit = Math.max(1, (((h / 3) * 0.02) | 0));
  let bestStart = -1;
  let bestLen = 0;
  let run = 0;
  let runStart = 0;
  for (let x = 0; x < w; x++) {
    if (cols[x] <= limit) {
      if (run === 0) runStart = x;
      run++;
      if (run > bestLen && runStart > w * 0.18 && runStart < w * 0.72) {
        bestLen = run;
        bestStart = runStart;
      }
    } else run = 0;
  }
  const split = bestLen >= 8 ? bestStart + ((bestLen / 2) | 0) : (w * 0.48) | 0;
  const seen = new Uint8Array(w * h);
  const boxes: { n: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);
  const inkAt = (x: number, y: number) => {
    const o = (y * w + x) * 4;
    return !white(rgba[o], rgba[o + 1], rgba[o + 2]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = split + 4; x < w; x++) {
      const i0 = y * w + x;
      if (seen[i0] || !inkAt(x, y)) continue;
      let qs = 0;
      let qe = 0;
      seen[i0] = 1;
      qx[qe] = x;
      qy[qe] = y;
      qe++;
      let n = 0;
      let x0 = x;
      let y0 = y;
      let x1 = x;
      let y1 = y;
      while (qs < qe) {
        const cx = qx[qs];
        const cy = qy[qs];
        qs++;
        n++;
        if (cx < x0) x0 = cx;
        if (cy < y0) y0 = cy;
        if (cx > x1) x1 = cx;
        if (cy > y1) y1 = cy;
        const nxt: readonly (readonly [number, number])[] = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of nxt) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < split + 4 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (seen[j] || !inkAt(nx, ny)) continue;
          seen[j] = 1;
          qx[qe] = nx;
          qy[qe] = ny;
          qe++;
        }
      }
      const bw = x1 - x0 + 1;
      const bh = y1 - y0 + 1;
      const text = bh <= 24 && bw > bh * 1.5;
      if (n >= 250 && Math.min(bw, bh) >= 16 && !text) boxes.push({ n, x0, y0, x1, y1 });
    }
  }
  boxes.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const pieces: Piece[] = boxes.map((box, index) => {
    const bw = box.x1 - box.x0 + 1;
    const bh = box.y1 - box.y0 + 1;
    const crop = document.createElement("canvas");
    crop.width = bw;
    crop.height = bh;
    const cg = crop.getContext("2d");
    if (!cg) {
      return {
        id: `p${index}`,
        group: "0-0",
        src: "",
        x: box.x0,
        y: box.y0,
        w: bw,
        h: bh,
        artRest: 0,
      };
    }
    const frame = cg.createImageData(bw, bh);
    const mask = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const o = ((y + box.y0) * w + (x + box.x0)) * 4;
        const r = rgba[o];
        const gc = rgba[o + 1];
        const b = rgba[o + 2];
        const i = (y * bw + x) * 4;
        frame.data[i] = r;
        frame.data[i + 1] = gc;
        frame.data[i + 2] = b;
        const a = white(r, gc, b) ? 0 : 255;
        frame.data[i + 3] = a;
        if (a) mask[y * bw + x] = 1;
      }
    }
    cg.putImageData(frame, 0, 0);
    return {
      id: `p${index}`,
      group: `${Math.round(bw / 6)}-${Math.round(bh / 6)}`,
      src: crop.toDataURL("image/png"),
      x: box.x0,
      y: box.y0,
      w: bw,
      h: bh,
      artRest: guessRest(bw, mask),
    };
  });
  let bestN = 0;
  let hull = { x: 0, y: 0, w: split, h };
  const seenHull = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < split - 6; x++) {
      const i0 = y * w + x;
      if (seenHull[i0] || !inkAt(x, y)) continue;
      let qs = 0;
      let qe = 0;
      seenHull[i0] = 1;
      qx[qe] = x;
      qy[qe] = y;
      qe++;
      let n = 0;
      let x0 = x;
      let y0 = y;
      let x1 = x;
      let y1 = y;
      while (qs < qe) {
        const cx = qx[qs];
        const cy = qy[qs];
        qs++;
        n++;
        if (cx < x0) x0 = cx;
        if (cy < y0) y0 = cy;
        if (cx > x1) x1 = cx;
        if (cy > y1) y1 = cy;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= split - 6 || ny >= h) continue;
          const j = ny * w + nx;
          if (seenHull[j] || !inkAt(nx, ny)) continue;
          seenHull[j] = 1;
          qx[qe] = nx;
          qy[qe] = ny;
          qe++;
        }
      }
      if (n > bestN) {
        bestN = n;
        hull = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
      }
    }
  }
  return { pieces: pieces.filter((p) => p.src), hull };
}

function inside(rect: Rect, x: number, y: number, pad = 0) {
  return x >= rect.x - pad && y >= rect.y - pad && x <= rect.x + rect.w + pad && y <= rect.y + rect.h + pad;
}

export function SheetYard({
  onClose,
  onCatalog,
  onPlayable,
}: {
  onClose: () => void;
  onCatalog: () => void;
  onPlayable: (ship: CustomShip) => void;
}) {
  const bag = useRef(loadBag());
  const fleetShips = useRef<CustomShip[]>([]);
  const activeId = useRef(typeof localStorage === "undefined" ? "" : localStorage.getItem(ACTIVE) ?? "");
  const opening = SHEETS.find((s) => s.id === "dunkerque") ?? SHEETS[0];
  const saved = bag.current[opening.id] ?? {};
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sheetId, setSheetId] = useState(opening.id);
  const [sheetUrl, setSheetUrl] = useState(opening.src);
  const [name, setName] = useState(saved.name || opening.name);
  const [year, setYear] = useState(saved.year || opening.year);
  const [shipSpeed, setShipSpeed] = useState(saved.speed || 32);
  const [shipTurn, setShipTurn] = useState(saved.turn || 6);
  const [shipHp, setShipHp] = useState(saved.hp || 180);
  const [tab, setTab] = useState<"ship" | "gun">("gun");
  const [mounts, setMounts] = useState<Mount[]>(saved.mounts ?? []);
  const [templates, setTemplates] = useState<Record<string, Spec>>(saved.templates ?? {});
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("Glisse une arme de droite sur la coque. L'original reste en place.");
  const [tool, setTool] = useState<"place" | "aim" | "pan" | "pivot">("place");
  const [trial, setTrial] = useState(false);
  const [zoomUi, setZoomUi] = useState(1);
  const [ready, setReady] = useState(false);
  const images = useRef(new Map<string, HTMLImageElement>());
  const pieces = useRef<Piece[]>([]);
  const hull = useRef<Rect>({ x: 0, y: 0, w: 1, h: 1 });
  const sheetImg = useRef<HTMLImageElement | null>(null);
  const baked = useRef<HTMLCanvasElement | null>(null);
  const cover = useRef<HTMLCanvasElement | null>(null);
  const cam = useRef({ zoom: 1, x: 0, y: 0 });
  const view = useRef({ left: 0, top: 0, scale: 1, imgW: 1, imgH: 1 });
  const live = useRef({ mounts, selected, tool, trial, templates });
  live.current = { mounts, selected, tool, trial, templates };
  const drag = useRef<
    | { kind: "copy"; piece: Piece; x: number; y: number }
    | { kind: "move"; id: string; dx: number; dy: number }
    | { kind: "pan"; x: number; y: number; camX: number; camY: number }
    | { kind: "aim"; id: string }
    | { kind: "pivot"; id: string }
    | null
  >(null);
  const rig = useRef({ ang: {} as Record<string, number>, cd: {} as Record<string, number>, flash: {} as Record<string, number>, shots: [] as Shot[] });
  const muzzleCache = useRef(new Map<string, { x: number; y: number }[]>());
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const liveMounts = useRef(mounts);
  const liveTemplates = useRef(templates);
  const liveSheet = useRef(sheetId);
  liveMounts.current = mounts;
  liveTemplates.current = templates;
  liveSheet.current = sheetId;
  const [booted, setBooted] = useState(false);
  const [kept, setKept] = useState("");
  const canSave = useRef(false);

  useEffect(() => {
    let stop = false;
    readFleet()
      .then((file) => {
        if (stop) return;
        const merged = mergeWork(loadBag(), file.work ?? {});
        const here = liveSheet.current;
        merged[here] = richer(merged[here], { name, year, mounts: liveMounts.current, templates: liveTemplates.current }) ?? merged[here];
        bag.current = merged;
        const work = merged[here];
        if (work) {
          if (work.name) setName(work.name);
          if (work.year) setYear(work.year);
          if (work.speed) setShipSpeed(work.speed);
          if (work.turn) setShipTurn(work.turn);
          if (work.hp) setShipHp(work.hp);
          if ((work.mounts?.length ?? 0) >= liveMounts.current.length) setMounts(work.mounts ?? []);
          if (work.templates) setTemplates(work.templates ?? {});
        }
        if (typeof file.active === "string" && file.active) activeId.current = file.active;
        const localShips = loadCustomShips();
        const diskShips = Array.isArray(file.ships) ? (file.ships as CustomShip[]) : [];
        const map = new Map<string, CustomShip>();
        for (const s of diskShips) if (s?.id && s.mounts?.length && s.hull) map.set(s.id, s);
        for (const s of localShips) if (s?.id && s.mounts?.length && s.hull) map.set(s.id, s);
        fleetShips.current = [...map.values()];
        replaceCustomShips(fleetShips.current);
        canSave.current = true;
        try {
          localStorage.setItem(WORK, JSON.stringify(merged));
        } catch {
          /* quota */
        }
        if (!stop) setBooted(true);
      })
      .catch(() => {
        if (!stop) setBooted(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  useEffect(() => {
    if (!booted || !canSave.current) return;
    bag.current[sheetId] = { name, year, speed: shipSpeed, turn: shipTurn, hp: shipHp, mounts, templates };
    const raw = JSON.stringify(bag.current);
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(WORK, raw);
      } catch {
        /* quota */
      }
      fleetShips.current = fleetShips.current.map((ship) =>
        ship.id === sheetId ? { ...ship, hp: shipHp, speed: shipSpeed, turn: shipTurn } : ship,
      );
      const payload: FleetFile = { work: bag.current, ships: fleetShips.current, active: activeId.current };
      saveFleet({ data: payload })
        .then(() => setKept("Navire enregistré."))
        .catch(() => setKept("Enregistrement impossible."));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [booted, sheetId, name, year, shipSpeed, shipTurn, shipHp, mounts, templates]);

  useEffect(() => {
    let stop = false;
    const img = new Image();
    img.src = sheetUrl;
    img.onload = () => {
      if (stop) return;
      sheetImg.current = img;
      const found = extract(img);
      pieces.current = found.pieces;
      hull.current = found.hull;
      cover.current = hullCover(img, found.hull);
      for (const p of found.pieces) {
        const el = new Image();
        el.src = p.src;
        images.current.set(p.src, el);
      }
      setReady(true);
      setNote(
        found.pieces.length
          ? `${found.pieces.length} armes à droite. Glisse-en une sur la coque : une copie reste à sa place.`
          : "Aucune arme détectée à droite de la coque.",
      );
    };
    return () => {
      stop = true;
    };
  }, [sheetUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.max(1, Math.floor(rect.width * dpr));
      const ph = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext("2d");
      const img = sheetImg.current;
      if (!ctx || !img?.complete || rect.width < 2) {
        raf = requestAnimationFrame(loop);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = "#12343c";
      ctx.fillRect(0, 0, rect.width, rect.height);
      const imgW = img.naturalWidth;
      const imgH = img.naturalHeight;
      const fit = (Math.min(rect.width, rect.height) * 0.92) / Math.max(imgW, imgH);
      let zoom = cam.current.zoom;
      if (zoom < 1) zoom = 1;
      if (zoom > 8) zoom = 8;
      cam.current.zoom = zoom;
      const scale = fit * zoom;
      const maxX = Math.max(40, (imgW * scale - rect.width) / 2 + 80);
      const maxY = Math.max(40, (imgH * scale - rect.height) / 2 + 80);
      cam.current.x = zoom <= 1 ? 0 : Math.max(-maxX, Math.min(maxX, cam.current.x));
      cam.current.y = zoom <= 1 ? 0 : Math.max(-maxY, Math.min(maxY, cam.current.y));
      const left = rect.width / 2 - (imgW * scale) / 2 + cam.current.x;
      const top = rect.height / 2 - (imgH * scale) / 2 + cam.current.y;
      view.current = { left, top, scale, imgW, imgH };
      const base = baked.current ?? img;
      ctx.drawImage(base, left, top, imgW * scale, imgH * scale);
      const hullRect = hull.current;
      ctx.strokeStyle = "rgba(224,164,90,0.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(left + hullRect.x * scale, top + hullRect.y * scale, hullRect.w * scale, hullRect.h * scale);
      const state = live.current;
      const gun = rig.current;
      const drawn: { m: Mount; el: HTMLImageElement; px: number; py: number }[] = [];
      for (const m of state.mounts) {
        const el = readyImage(m.src);
        if (!el) continue;
        const half = m.sweep >= 359 ? Math.PI : radOf(m.sweep) / 2;
        const idle = clampAim(m.rest, m.sector, half);
        if (gun.ang[m.id] === undefined) gun.ang[m.id] = idle;
        gun.flash[m.id] = Math.max(0, (gun.flash[m.id] ?? 0) - dt);
        gun.cd[m.id] = Math.max(0, (gun.cd[m.id] ?? 0) - dt);
        const dragging = drag.current?.kind === "move" && drag.current.id === m.id ? drag.current : null;
        const px = dragging ? dragPoint().x + dragging.dx : m.px;
        const py = dragging ? dragPoint().y + dragging.dy : m.py;
        let desired = idle;
        if (state.trial && pointer.current.on) {
          const p = pointer.current;
          desired = clampAim(Math.atan2(p.x - m.px, -(p.y - m.py)), m.sector, half);
        }
        const diff = arcStep(gun.ang[m.id], desired, m.sector, half);
        const step = radOf(m.turn) * dt;
        const from = half >= Math.PI - 0.001 ? wrapAng(gun.ang[m.id] - m.sector) : Math.max(-half, Math.min(half, wrapAng(gun.ang[m.id] - m.sector)));
        const move = Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
        gun.ang[m.id] = wrapAng(m.sector + from + move);
        if (state.trial && gun.cd[m.id] <= 0 && Math.abs(diff) < 0.18) {
          gun.cd[m.id] = m.cooldown;
          gun.flash[m.id] = m.kind === "catapult" ? 0 : 0.22;
          const ang = gun.ang[m.id];
          const n = Math.max(1, Math.min(m.kind === "torpedo" ? 12 : 8, Math.round(m.tubes) || 1));
          const tips = tipsFor(m.src, m.artRest, n);
          const life = m.range / Math.max(40, m.shotSpeed);
          for (let k = 0; k < tips.length; k++) {
            const spread = tips.length <= 1 ? 0 : Math.max(radOf(1.8), (radOf(m.dispersion) * 1.8) / (tips.length - 1));
            const fan = ((tips.length - 1) / 2 - k) * spread;
            const rot = ang - m.artRest;
            const c = Math.cos(rot);
            const s = Math.sin(rot);
            const ox = m.pivotX ?? 0;
            const oy = m.pivotY ?? 0;
            const fwX = Math.sin(m.artRest);
            const fwY = -Math.cos(m.artRest);
            const latX = Math.cos(m.artRest);
            const latY = Math.sin(m.artRest);
            let forward = 0;
            for (const tip of tips) forward += tip.x * fwX + tip.y * fwY;
            forward /= tips.length;
            const slot = tips.length <= 1 ? 0 : (k - (tips.length - 1) / 2) / ((tips.length - 1) / 2);
            const half = 0.5 * (Math.abs(m.w * Math.cos(m.artRest)) + Math.abs(m.h * Math.sin(m.artRest)));
            const lat = slot * half * 0.86;
            const lx = (fwX * forward + latX * lat - ox) * m.scale;
            const ly = (fwY * forward + latY * lat - oy) * m.scale;
            const dir = ang + fan;
            const dirx = Math.sin(dir);
            const diry = -Math.cos(dir);
            gun.shots.push({
              x: px + lx * c - ly * s + dirx * 3,
              y: py + lx * s + ly * c + diry * 3,
              vx: dirx * m.shotSpeed,
              vy: diry * m.shotSpeed,
              life,
              max: life,
              kind: m.kind,
              scale: m.kind === "torpedo" ? 1.15 : Math.max(0.55, Math.min(1.7, m.caliber / 200)),
              trail: [],
            });
          }
        }
        drawn.push({ m, el, px, py });
      }
      for (const pass of [true, false]) {
        for (const pose of drawn) {
          if (!!pose.m.underDeck !== pass) continue;
          drawMount(
            ctx,
            pose.el,
            pose.m,
            pose.px,
            pose.py,
            gun.ang[pose.m.id] ?? pose.m.rest,
            left,
            top,
            scale,
            gun.flash[pose.m.id] ?? 0,
            pose.m.id === state.selected,
            pass ? cover.current : null,
            imgW,
            imgH,
            tipsFor(pose.m.src, pose.m.artRest, Math.max(1, Math.round(pose.m.tubes) || 1)),
          );
          if (pose.m.id === state.selected) drawArc(ctx, pose.m, pose.px, pose.py, left, top, scale);
        }
      }
      for (let i = gun.shots.length - 1; i >= 0; i--) {
        const s = gun.shots[i];
        if (!s.trail) s.trail = [];
        if (!s.max) s.max = Math.max(0.2, s.life);
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 12) s.trail.shift();
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) gun.shots.splice(i, 1);
      }
      for (const s of gun.shots) {
        const fade = Math.min(1, s.life / Math.max(0.08, s.max * 0.25));
        const torp = s.kind === "torpedo";
        ctx.lineCap = "round";
        for (let i = 1; i < s.trail.length; i++) {
          const t = i / s.trail.length;
          const ax = left + s.trail[i - 1].x * scale;
          const ay = top + s.trail[i - 1].y * scale;
          const bx = left + s.trail[i].x * scale;
          const by = top + s.trail[i].y * scale;
          ctx.strokeStyle = torp ? `rgba(190, 214, 220, ${t * 0.35 * fade})` : `rgba(255, 148, 64, ${t * 0.55 * fade})`;
          ctx.lineWidth = (torp ? 2.2 : 1.4) * t * s.scale;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        const x = left + s.x * scale;
        const y = top + s.y * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(s.vy, s.vx));
        const len = (torp ? 16 : 8) * s.scale;
        const rad = torp ? 2.3 : 1.5 * s.scale;
        ctx.fillStyle = torp ? `rgba(176, 198, 204, ${fade})` : `rgba(72, 58, 46, ${fade})`;
        ctx.beginPath();
        ctx.ellipse(-len * 0.05, 0, len / 2, rad, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = torp ? `rgba(230, 244, 246, ${fade})` : `rgba(255, 214, 150, ${0.95 * fade})`;
        ctx.beginPath();
        ctx.ellipse(len * 0.28, 0, len * 0.16, rad * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const copying = drag.current?.kind === "copy" ? drag.current : null;
      if (copying) {
        const el = readyImage(copying.piece.src);
        if (el) {
          const spec = state.templates[copying.piece.group];
          const base = defaultsFor(spec?.kind ?? guessKind(copying.piece.w, copying.piece.h));
          const merged = spec ? { ...base, ...spec } : base;
          const ghost: Mount = {
            ...merged,
            id: "ghost",
            sourceId: copying.piece.id,
            group: copying.piece.group,
            src: copying.piece.src,
            w: copying.piece.w,
            h: copying.piece.h,
            artRest: copying.piece.artRest,
            px: copying.x,
            py: copying.y,
          };
          ctx.save();
          ctx.globalAlpha = 0.85;
          drawMount(ctx, el, ghost, copying.x, copying.y, ghost.rest, left, top, scale, 0, false, ghost.underDeck ? cover.current : null, imgW, imgH, []);
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  function readyImage(src: string) {
    let el = images.current.get(src);
    if (!el) {
      el = new Image();
      el.src = src;
      images.current.set(src, el);
    }
    return el.complete && el.naturalWidth > 0 ? el : null;
  }

  function tipsFor(src: string, artRest: number, tubes: number) {
    const key = `${src}|${tubes}|${artRest.toFixed(3)}`;
    const hit = muzzleCache.current.get(key);
    if (hit) return hit;
    const el = readyImage(src);
    const tips = el ? barrelTips(el, artRest, tubes) : [{ x: 0, y: -8 }];
    muzzleCache.current.set(key, tips);
    return tips;
  }

  const pointer = useRef({ x: 0, y: 0, on: false });
  function dragPoint() {
    return pointer.current;
  }

  function toSheet(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const v = view.current;
    return { x: (clientX - rect.left - v.left) / v.scale, y: (clientY - rect.top - v.top) / v.scale };
  }

  function mountAngle(m: Mount) {
    return rig.current.ang[m.id] ?? m.rest;
  }

  function hitMount(x: number, y: number) {
    const list = live.current.mounts;
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      const local = spriteLocal(m, x, y, mountAngle(m));
      if (Math.abs(local.x) <= m.w / 2 && Math.abs(local.y) <= m.h / 2) return m;
    }
    return null;
  }

  function placePivot(m: Mount, x: number, y: number) {
    const ang = mountAngle(m);
    const rot = ang - m.artRest;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const ox = (m.pivotX ?? 0) * m.scale;
    const oy = (m.pivotY ?? 0) * m.scale;
    const cx = m.px - (ox * c - oy * s);
    const cy = m.py - (ox * s + oy * c);
    const dx = x - cx;
    const dy = y - cy;
    const lx = (dx * c + dy * s) / m.scale;
    const ly = (-dx * s + dy * c) / m.scale;
    const pivotX = Math.max(-m.w / 2, Math.min(m.w / 2, lx));
    const pivotY = Math.max(-m.h / 2, Math.min(m.h / 2, ly));
    const nx = pivotX * m.scale;
    const ny = pivotY * m.scale;
    patch(m.id, { pivotX, pivotY, px: cx + nx * c - ny * s, py: cy + nx * s + ny * c }, true);
  }

  function hitPiece(x: number, y: number) {
    for (let i = pieces.current.length - 1; i >= 0; i--) {
      const p = pieces.current[i];
      if (x >= p.x && y >= p.y && x <= p.x + p.w && y <= p.y + p.h) return p;
    }
    return null;
  }

  function placeCopy(piece: Piece, x: number, y: number) {
    const spec = live.current.templates[piece.group];
    const base = defaultsFor(spec?.kind ?? guessKind(piece.w, piece.h));
    const merged = spec ? { ...base, ...spec } : base;
    const mount: Mount = {
      ...merged,
      id: `t${Date.now().toString(36)}`,
      sourceId: piece.id,
      group: piece.group,
      src: piece.src,
      w: piece.w,
      h: piece.h,
      artRest: piece.artRest,
      px: x,
      py: y,
    };
    setMounts((list) => [...list, mount]);
    setSelected(mount.id);
    setTemplates((prev) => (prev[piece.group] ? prev : { ...prev, [piece.group]: specOf(mount) }));
    setNote(spec ? "Réglages de la première pièce identique repris." : "Pose la première. Ses réglages serviront aux copies.");
  }

  function patch(id: string, partial: Partial<Mount>, remember: boolean) {
    setMounts((list) => {
      const next = list.map((m) => (m.id === id ? { ...m, ...partial } : m));
      if (remember) {
        const edited = next.find((m) => m.id === id);
        if (edited) setTemplates((prev) => ({ ...prev, [edited.group]: specOf(edited) }));
      }
      return next;
    });
  }

  function bakeShip(): CustomShip | null {
    const img = baked.current ?? sheetImg.current;
    if (!img) return null;
    const box = hull.current;
    const canvas = document.createElement("canvas");
    canvas.width = box.w;
    canvas.height = box.h;
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    const frame = g.getImageData(0, 0, box.w, box.h);
    for (let i = 0; i < frame.data.length; i += 4) {
      if (white(frame.data[i], frame.data[i + 1], frame.data[i + 2])) frame.data[i + 3] = 0;
    }
    g.putImageData(frame, 0, 0);
    const mountsOut: CustomMount[] = mounts.map((m) => ({
      id: m.id,
      sourceId: m.sourceId,
      kind: m.kind,
      kinds: rolesOf(m),
      shell: m.shell || defaultShell(m.kind),
      plane: planesOf(m)[0],
      planes: planesOf(m),
      src: m.src,
      w: m.w,
      h: m.h,
      px: m.px - box.x,
      py: m.py - box.y,
      scale: m.scale,
      artRest: m.artRest,
      rest: m.rest,
      sector: m.sector,
      sweep: m.sweep,
      tubes: m.tubes,
      caliber: m.caliber,
      cooldown: m.cooldown,
      turn: m.turn,
      range: m.range,
      dispersion: m.dispersion,
      shotSpeed: m.shotSpeed,
      damage: m.damage,
      underDeck: !!m.underDeck,
      pivotX: m.pivotX ?? 0,
      pivotY: m.pivotY ?? 0,
    }));
    const id = name
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "navire";
    return { id, name: name.trim() || "Navire", year, speed: shipSpeed, turn: shipTurn, hp: shipHp, hull: canvas.toDataURL("image/png"), hullW: box.w, hullH: box.h, mounts: mountsOut };
  }

  function remember(ship: CustomShip) {
    fleetShips.current = fleetShips.current.filter((s) => s.id !== ship.id).concat(ship);
    saveCustomShip(ship);
    return fleetShips.current;
  }

  function saveShip() {
    const ship = bakeShip();
    if (!ship) return;
    const ships = remember(ship);
    bag.current[sheetId] = { name, year, speed: shipSpeed, turn: shipTurn, hp: shipHp, mounts, templates };
    saveFleet({ data: { work: bag.current, ships, active: activeId.current } })
      .then(() => setKept("Navire enregistré."))
      .catch(() => setKept("Enregistrement impossible."));
    setNote(`${ship.name} est enregistré avec ${ship.mounts.length} pièce${ship.mounts.length > 1 ? "s" : ""}.`);
  }

  function playShip() {
    const ship = bakeShip();
    if (!ship || !ship.mounts.length) return;
    const ships = remember(ship);
    activeId.current = ship.id;
    try {
      localStorage.setItem(ACTIVE, ship.id);
    } catch {
      /* ignore quota */
    }
    bag.current[sheetId] = { name, year, speed: shipSpeed, turn: shipTurn, hp: shipHp, mounts, templates };
    saveFleet({ data: { work: bag.current, ships, active: ship.id } })
      .then(() => setKept(`${ship.name} est le navire jouable.`))
      .catch(() => setKept("Enregistrement impossible."));
    onPlayable(ship);
    setNote(`${ship.name} remplace le navire jouable.`);
  }

  function downloadFleet() {
    bag.current[sheetId] = { name, year, speed: shipSpeed, turn: shipTurn, hp: shipHp, mounts, templates };
    const blob = new Blob([JSON.stringify({ work: bag.current, ships: fleetShips.current, active: activeId.current })], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "navires-fnfl.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function importFleet(file: File) {
    file.text().then((raw) => {
      const data = JSON.parse(raw) as FleetFile;
      const merged = mergeWork({}, data.work ?? {});
      bag.current = merged;
      try {
        localStorage.setItem(WORK, JSON.stringify(merged));
      } catch {
        /* quota */
      }
      if (Array.isArray(data.ships) && data.ships.length) {
        fleetShips.current = data.ships as CustomShip[];
        replaceCustomShips(fleetShips.current);
      }
      const work = merged[sheetId];
      if (work) {
        if (work.name) setName(work.name);
        if (work.year) setYear(work.year);
        if (work.speed) setShipSpeed(work.speed);
        if (work.turn) setShipTurn(work.turn);
        if (work.hp) setShipHp(work.hp);
        setMounts(work.mounts ?? []);
        setTemplates(work.templates ?? {});
      }
      if (typeof data.active === "string" && data.active) activeId.current = data.active;
      setBooted(true);
      saveFleet({ data: { work: merged, ships: fleetShips.current, active: activeId.current } })
        .then(() => setKept("Copie importée dans le projet."))
        .catch(() => setNote("Import lu, mais pas écrit dans le projet."));
    }).catch(() => setNote("Fichier illisible."));
  }

  const selectedMount = mounts.find((m) => m.id === selected) ?? null;

  function onDown(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toSheet(e.clientX, e.clientY);
    if (!p) return;
    pointer.current = { x: p.x, y: p.y, on: true };
    if (live.current.trial) return;
    if (tool === "pan") {
      drag.current = { kind: "pan", x: e.clientX, y: e.clientY, camX: cam.current.x, camY: cam.current.y };
      return;
    }
    const hit = hitMount(p.x, p.y);
    if (hit) {
      setSelected(hit.id);
      if (tool === "pivot") {
        drag.current = { kind: "pivot", id: hit.id };
        placePivot(hit, p.x, p.y);
      } else if (tool === "aim") drag.current = { kind: "aim", id: hit.id };
      else drag.current = { kind: "move", id: hit.id, dx: hit.px - p.x, dy: hit.py - p.y };
      return;
    }
    const piece = hitPiece(p.x, p.y);
    if (piece && tool === "place") {
      drag.current = { kind: "copy", piece, x: p.x, y: p.y };
      return;
    }
    setSelected(null);
    drag.current = { kind: "pan", x: e.clientX, y: e.clientY, camX: cam.current.x, camY: cam.current.y };
  }

  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    const p = toSheet(e.clientX, e.clientY);
    if (!p) return;
    pointer.current = { x: p.x, y: p.y, on: true };
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pan") {
      cam.current.x = d.camX + (e.clientX - d.x);
      cam.current.y = d.camY + (e.clientY - d.y);
      setZoomUi(cam.current.zoom);
      return;
    }
    if (d.kind === "copy") {
      d.x = p.x;
      d.y = p.y;
      return;
    }
    if (d.kind === "aim") {
      const m = live.current.mounts.find((item) => item.id === d.id);
      if (!m) return;
      patch(d.id, { rest: Math.atan2(p.x - m.px, -(p.y - m.py)) }, true);
      return;
    }
    if (d.kind === "pivot") {
      const m = live.current.mounts.find((item) => item.id === d.id);
      if (m) placePivot(m, p.x, p.y);
    }
  }

  function onUp() {
    pointer.current.on = false;
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === "copy") {
      if (!inside(hull.current, d.x, d.y, 12)) {
        setNote("Lâche l'arme sur la coque, à gauche.");
        return;
      }
      placeCopy(d.piece, d.x, d.y);
      return;
    }
    if (d.kind === "move") {
      const p = pointer.current;
      const px = p.x + d.dx;
      const py = p.y + d.dy;
      if (!inside(hull.current, px, py, 12)) {
        setNote("Garde la pièce sur la coque.");
        return;
      }
      patch(d.id, { px, py }, false);
    }
  }

  function zoomBy(factor: number) {
    if (factor === 0) cam.current = { zoom: 1, x: 0, y: 0 };
    else cam.current.zoom = Math.max(1, Math.min(8, cam.current.zoom * factor));
    setZoomUi(cam.current.zoom);
  }

  function onFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || "");
      if (!url.startsWith("data:image")) return;
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      rig.current = { ang: {}, cd: {}, flash: {}, shots: [] };
      baked.current = null;
      setSheetId("import");
      setSheetUrl(url);
      setMounts([]);
      setTemplates({});
      setSelected(null);
      if (base) setName(base);
      setNote("Nouvelle planche chargée.");
    };
    reader.readAsDataURL(file);
  }

  function openSheet(id: string) {
    const ship = SHEETS.find((s) => s.id === id);
    if (!ship || ship.id === sheetId) return;
    const work = bag.current[id] ?? {};
    rig.current = { ang: {}, cd: {}, flash: {}, shots: [] };
    baked.current = null;
    cam.current = { zoom: 1, x: 0, y: 0 };
    setZoomUi(1);
    setSelected(null);
    setSheetId(id);
    setSheetUrl(ship.src);
    setName(work.name || ship.name);
    setYear(work.year || ship.year);
    setShipSpeed(work.speed || 32);
    setShipTurn(work.turn || 6);
    setShipHp(work.hp || 180);
    setMounts(work.mounts ?? []);
    setTemplates(work.templates ?? {});
    setNote(`${ship.name}. Glisse les armes de droite sur la coque.`);
  }

  const currentSheet = SHEETS.find((s) => s.id === sheetId);
  const nationSheets = SHEETS.filter((s) => s.nation === (currentSheet?.nation ?? "fr"));
  const nationIndex = Math.max(0, nationSheets.findIndex((s) => s.id === sheetId));

  return (
    <div className="absolute inset-0 z-[70] flex flex-col bg-abyss text-foam">
      <header className="flex items-start justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <p className="text-xs tracking-[0.18em] text-brass">
            {currentSheet?.nation === "de" ? "ALLEMAGNE" : "FRANCE"}
            {currentSheet?.tier ? ` · ${currentSheet.tier}` : ""}
            {currentSheet?.hull ? ` · ${currentSheet.hull}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              value={name}
              aria-label="Nom du navire"
              className="h-11 min-w-0 flex-1 rounded-lg border border-foam/20 bg-ink px-3 font-display text-2xl"
              onChange={(e) => setName(e.target.value)}
            />
            <input
              type="number"
              value={year}
              aria-label="Année"
              className="h-11 w-24 rounded-lg border border-foam/20 bg-ink px-3"
              onChange={(e) => setYear(Number(e.target.value) || year)}
            />
          </div>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-lg border border-foam/20 px-3 text-sm"
              onClick={() => openSheet(nationSheets[(nationIndex - 1 + nationSheets.length) % nationSheets.length].id)}
            >
              Précédent
            </button>
            <select
              aria-label="Navire"
              className="h-11 min-w-0 flex-1 rounded-lg border border-foam/20 bg-ink px-2 text-sm"
              value={SHEETS.some((s) => s.id === sheetId) ? sheetId : ""}
              onChange={(e) => openSheet(e.target.value)}
            >
              {SHEETS.some((s) => s.id === sheetId) ? null : <option value="">Planche importée</option>}
              <optgroup label="Français">
                {SHEETS.filter((s) => s.nation === "fr").map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.year}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Allemand">
                {SHEETS.filter((s) => s.nation === "de").map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.tier} · {s.hull} · {s.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-lg border border-foam/20 px-3 text-sm"
              onClick={() => openSheet(nationSheets[(nationIndex + 1) % nationSheets.length].id)}
            >
              Suivant
            </button>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <button type="button" className="min-h-11 rounded-lg bg-ink px-3 text-sm" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="min-h-11 rounded-lg border border-foam/20 px-3 text-sm" onClick={onCatalog}>
            Ancien outil
          </button>
        </div>
      </header>
      <canvas
        ref={canvasRef}
        className="min-h-0 w-full flex-1 touch-none"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => {
          e.preventDefault();
          zoomBy(e.deltaY > 0 ? 0.9 : 1.12);
        }}
      />
      <div className="max-h-[48%] overflow-y-auto px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p className="mb-2 text-center text-sm text-mist">{note}</p>
        <div className="mb-3 flex flex-wrap justify-center gap-2">
          <Chip on={tab === "ship"} label="Navire" onClick={() => setTab("ship")} />
          <Chip on={tab === "gun"} label="Arme" onClick={() => setTab("gun")} />
          <Chip on={tool === "place"} label="Poser" onClick={() => setTool("place")} />
          <Chip on={tool === "pivot"} label="Pivot" onClick={() => setTool("pivot")} />
          <Chip on={tool === "aim"} label="Avant" onClick={() => setTool("aim")} />
          <Chip on={tool === "pan"} label="Déplacer" onClick={() => setTool("pan")} />
          <Chip on={trial} label="Essai" onClick={() => setTrial((v) => !v)} />
          <button type="button" className="min-h-11 rounded-full border border-foam/20 px-3 text-sm" onClick={() => zoomBy(1 / 1.25)}>
            −
          </button>
          <button type="button" className="min-h-11 rounded-full border border-foam/20 px-3 text-sm" onClick={() => zoomBy(0)}>
            ×{zoomUi <= 1.05 ? "1" : zoomUi.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
          </button>
          <button type="button" className="min-h-11 rounded-full border border-foam/20 px-3 text-sm" onClick={() => zoomBy(1.25)}>
            +
          </button>
          <button type="button" className="min-h-11 rounded-full border border-foam/20 px-3 text-sm" onClick={() => fileRef.current?.click()}>
            Autre image
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {tab === "ship" ? (
          <div className="mb-3 flex flex-col gap-2">
            <Slider label="Vitesse" min={8} max={45} step={0.5} value={shipSpeed} suffix=" nd" onChange={setShipSpeed} />
            <Slider label="Rotation" min={1} max={40} step={0.5} value={shipTurn} suffix=" °/s" onChange={setShipTurn} />
            <Slider label="Points de vie" min={40} max={20000} step={10} value={shipHp} suffix="" onChange={setShipHp} />
            <p className="text-center text-xs text-mist">La vitesse est en nœuds. La rotation est la barre à fond, en degrés par seconde. Les points de vie sont ceux de la coque, avant les bonus.</p>
          </div>
        ) : selectedMount ? (
          <div className="mb-3 flex flex-col gap-2">
            <div className="flex flex-wrap justify-center gap-2">
              {KINDS.map((c) => (
                <Chip
                  key={c.id}
                  on={rolesOf(selectedMount).includes(c.id)}
                  label={c.label}
                  onClick={() => {
                    const cur = rolesOf(selectedMount);
                    const has = cur.includes(c.id);
                    const next = has ? cur.filter((id) => id !== c.id) : [...cur, c.id];
                    const kinds = next.length ? next : [c.id];
                    const kind = kinds.includes(selectedMount.kind) ? selectedMount.kind : kinds[0];
                    const patchNext: Partial<Mount> = { kind, kinds };
                    if (c.id === "casemate" && !has) patchNext.underDeck = true;
                    if (!selectedMount.shell) patchNext.shell = defaultShell(kind);
                    if (kinds.includes("catapult") && !planesOf(selectedMount).length) patchNext.planes = ["fighter"];
                    patch(selectedMount.id, patchNext, true);
                  }}
                />
              ))}
            </div>
            {rolesOf(selectedMount).some((role) => role === "main" || role === "secondary" || role === "casemate" || role === "aa") ? (
              <div className="flex flex-wrap justify-center gap-2">
                {SHELLS.map((c) => (
                  <Chip key={c.id} on={(selectedMount.shell || defaultShell(selectedMount.kind)) === c.id} label={c.label} onClick={() => patch(selectedMount.id, { shell: c.id }, true)} />
                ))}
              </div>
            ) : null}
            {rolesOf(selectedMount).includes("catapult") ? (
              <div className="flex flex-wrap justify-center gap-2">
                {PLANES.map((c) => (
                  <Chip
                    key={c.id}
                    on={planesOf(selectedMount).includes(c.id)}
                    label={c.label}
                    onClick={() => {
                      const cur = planesOf(selectedMount);
                      const next = cur.includes(c.id) ? cur.filter((id) => id !== c.id) : [...cur, c.id];
                      const planes = next.length ? next : [c.id];
                      patch(selectedMount.id, { planes, plane: planes[0] }, true);
                    }}
                  />
                ))}
              </div>
            ) : null}
            <Chip
              on={!!selectedMount.underDeck}
              label="Sous le pont"
              onClick={() => patch(selectedMount.id, { underDeck: !selectedMount.underDeck }, true)}
            />
            <Slider label="Taille" min={25} max={200} step={1} value={Math.round(selectedMount.scale * 100)} suffix="%" onChange={(n) => patch(selectedMount.id, { scale: n / 100 }, true)} />
            <Slider label="Avant" min={0} max={359} step={1} value={degOf(selectedMount.rest)} suffix="°" onChange={(n) => patch(selectedMount.id, { rest: radOf(n) }, true)} />
            <Slider label="Secteur" min={0} max={359} step={1} value={degOf(selectedMount.sector)} suffix="°" onChange={(n) => patch(selectedMount.id, { sector: radOf(n) }, true)} />
            <Slider label="Ouverture" min={0} max={360} step={1} value={Math.round(selectedMount.sweep)} suffix="°" onChange={(n) => patch(selectedMount.id, { sweep: n }, true)} />
            <Slider label="Tubes" min={1} max={rolesOf(selectedMount).includes("torpedo") ? 12 : 8} step={1} value={selectedMount.tubes} suffix="" onChange={(n) => patch(selectedMount.id, { tubes: n }, true)} />
            <Slider label="Calibre" min={0} max={800} step={1} value={selectedMount.caliber} suffix=" mm" onChange={(n) => patch(selectedMount.id, { caliber: n }, true)} />
            <Slider label="Recharge" min={0.05} max={8} step={0.05} value={selectedMount.cooldown} suffix=" s" onChange={(n) => patch(selectedMount.id, { cooldown: n }, true)} />
            <Slider label="Rotation" min={1} max={180} step={1} value={selectedMount.turn} suffix=" °/s" onChange={(n) => patch(selectedMount.id, { turn: n }, true)} />
            <Slider label="Portée" min={40} max={10000} step={10} value={selectedMount.range} suffix="" onChange={(n) => patch(selectedMount.id, { range: n }, true)} />
            <Slider label="Éventail" min={0} max={24} step={0.1} value={selectedMount.dispersion} suffix="°" onChange={(n) => patch(selectedMount.id, { dispersion: n }, true)} />
            <Slider label="Vitesse" min={40} max={900} step={10} value={selectedMount.shotSpeed} suffix="" onChange={(n) => patch(selectedMount.id, { shotSpeed: n }, true)} />
            <Slider label="Dégâts" min={0} max={3000} step={1} value={selectedMount.damage} suffix="" onChange={(n) => patch(selectedMount.id, { damage: n }, true)} />
            <p className="text-center text-xs text-mist">
              Plusieurs catégories peuvent être actives ensemble. L'obus choisi décide du dessin du tir. L'avant est la direction des tubes.
            </p>
          </div>
        ) : (
          <p className="mb-3 text-center text-xs text-mist">Choisis une pièce sur la coque pour régler sa taille, son avant et son tir. La catégorie ne change qu'elle.</p>
        )}
        {mounts.length ? (
          <div className="mb-3 flex flex-col gap-2">
            {mounts.map((m, i) => (
              <div key={m.id} className="flex gap-2">
                <button
                  type="button"
                  className={m.id === selected ? "min-h-11 flex-1 rounded-xl bg-brass px-3 text-left text-sm text-abyss" : "min-h-11 flex-1 rounded-xl border border-foam/15 px-3 text-left text-sm"}
                  onClick={() => setSelected(m.id)}
                >
                  {rolesOf(m).map((id) => KINDS.find((c) => c.id === id)?.label).filter(Boolean).join(" + ")} {i + 1} · {m.tubes}×{m.caliber} · {Math.round(m.scale * 100)}%
                </button>
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-xl border border-foam/15 px-3 text-sm"
                  onClick={() => {
                    setMounts((list) => list.filter((item) => item.id !== m.id));
                    if (selected === m.id) setSelected(null);
                  }}
                >
                  Retirer
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <button type="button" className="min-h-12 w-full rounded-xl bg-brass text-abyss disabled:opacity-40" disabled={!mounts.length} onClick={saveShip}>
          Enregistrer le navire
        </button>
        <button type="button" className="mt-2 min-h-12 w-full rounded-xl border border-brass text-brass disabled:opacity-40" disabled={!mounts.length} onClick={playShip}>
          Rendre ce navire jouable
        </button>
        <div className="mt-2 flex gap-2">
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-foam/20 text-sm" onClick={downloadFleet}>
            Télécharger
          </button>
          <button type="button" className="min-h-11 flex-1 rounded-xl border border-foam/20 text-sm" onClick={() => importRef.current?.click()}>
            Importer
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importFleet(file);
              e.target.value = "";
            }}
          />
        </div>
        <p className="mt-2 text-center text-xs text-mist">
          {kept || "Les réglages sont écrits dans le projet. S'il se ferme, ils restent."} Sur PC, Télécharger donne un fichier à m'envoyer.
        </p>
      </div>
    </div>
  );
}

function drawMount(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  m: Mount,
  px: number,
  py: number,
  ang: number,
  left: number,
  top: number,
  scale: number,
  flash: number,
  selected: boolean,
  cover: HTMLCanvasElement | null,
  imgW: number,
  imgH: number,
  tips: { x: number; y: number }[],
) {
  const dw = m.w * m.scale * scale;
  const dh = m.h * m.scale * scale;
  const paint = (g: CanvasRenderingContext2D) => {
    const ox = (m.pivotX ?? 0) * m.scale * scale;
    const oy = (m.pivotY ?? 0) * m.scale * scale;
    g.save();
    g.rotate(ang - m.artRest);
    g.drawImage(img, -dw / 2 - ox, -dh / 2 - oy, dw, dh);
    if (flash > 0 && m.kind !== "catapult" && tips.length) {
      const a = Math.min(1, flash / 0.16);
      const puff = 1 + (1 - Math.min(1, flash / 0.22)) * 10;
      for (const tip of tips) {
        const mx = tip.x * m.scale * scale - ox;
        const my = tip.y * m.scale * scale - oy;
        const len = Math.hypot(tip.x, tip.y) || 1;
        const ux = (tip.x / len) * m.scale * scale;
        const uy = (tip.y / len) * m.scale * scale;
        g.strokeStyle = `rgba(255, 186, 90, ${0.55 * a})`;
        g.lineWidth = m.kind === "aa" ? 1.5 : 2.5;
        g.beginPath();
        g.moveTo(mx, my);
        g.lineTo(mx + ux * (8 + puff), my + uy * (8 + puff));
        g.stroke();
        g.fillStyle = `rgba(255, 120, 40, ${0.28 * a})`;
        g.beginPath();
        g.arc(mx + ux * 2, my + uy * 2, (m.kind === "aa" ? 4 : 7) + puff * 0.35, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = `rgba(255, 236, 200, ${0.9 * a})`;
        g.beginPath();
        g.arc(mx, my, m.kind === "aa" ? 2 : 3.2, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  };
  const sx = left + px * scale;
  const sy = top + py * scale;
  if (m.underDeck && cover) {
    const board = scratchCanvas();
    const ox = (m.pivotX ?? 0) * m.scale * scale;
    const oy = (m.pivotY ?? 0) * m.scale * scale;
    const reach = Math.max(Math.abs(-dw / 2 - ox), Math.abs(dw / 2 - ox), Math.abs(-dh / 2 - oy), Math.abs(dh / 2 - oy));
    const side = Math.ceil(reach * 2) + 8;
    if (board.width !== side) board.width = side;
    if (board.height !== side) board.height = side;
    const g = board.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, side, side);
    g.save();
    g.translate(side / 2, side / 2);
    paint(g);
    g.restore();
    g.globalCompositeOperation = "destination-out";
    g.drawImage(cover, left - (sx - side / 2), top - (sy - side / 2), imgW * scale, imgH * scale);
    g.globalCompositeOperation = "source-over";
    ctx.drawImage(board, sx - side / 2, sy - side / 2);
  } else {
    ctx.save();
    ctx.translate(sx, sy);
    paint(ctx);
    ctx.restore();
  }
  if (selected) {
    const ox = (m.pivotX ?? 0) * m.scale * scale;
    const oy = (m.pivotY ?? 0) * m.scale * scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang - m.artRest);
    ctx.strokeStyle = "rgba(224,164,90,0.9)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-dw / 2 - ox, -dh / 2 - oy, dw, dh);
    ctx.restore();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = "rgba(255, 236, 200, 0.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.restore();
  }
}

let clipCanvas: HTMLCanvasElement | null = null;
function scratchCanvas() {
  if (!clipCanvas) clipCanvas = document.createElement("canvas");
  return clipCanvas;
}

function drawArc(ctx: CanvasRenderingContext2D, m: Mount, px: number, py: number, left: number, top: number, scale: number) {
  const cx = left + px * scale;
  const cy = top + py * scale;
  const rad = Math.max(28, m.h * m.scale * scale * 0.7);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "rgba(224,164,90,0.95)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.sin(m.rest) * rad, -Math.cos(m.rest) * rad);
  ctx.stroke();
  const half = m.sweep >= 359 ? Math.PI : radOf(m.sweep) / 2;
  ctx.strokeStyle = "rgba(186,214,224,0.8)";
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.82, m.sector - half - Math.PI / 2, m.sector + half - Math.PI / 2);
  ctx.stroke();
  ctx.restore();
}

function Slider({
  label,
  min,
  max,
  step,
  value,
  suffix,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  suffix: string;
  onChange: (n: number) => void;
}) {
  const shown = Number.isInteger(step) ? String(Math.round(value)) : value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
      <span className="w-24 shrink-0">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        aria-label={label}
        className="h-11 min-w-0 flex-1 accent-brass"
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="w-16 shrink-0 text-right text-foam">
        {shown}
        {suffix}
      </span>
    </label>
  );
}

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={on ? "min-h-11 rounded-full bg-brass px-3 text-sm text-abyss" : "min-h-11 rounded-full border border-foam/20 px-3 text-sm"}
      onClick={onClick}
    >
      {label}
    </button>
  );
}
