import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CLASS_LENGTH, shipSpec } from "@/game/hulls";
import { SHIPS, type ShipDef } from "@/game/ships";
import { hullOutline } from "@/game/sim";
import { SheetYard } from "@/game/sheet-yard";
import type { CustomShip } from "@/game/custom-ships";
import {
  defaultCaliber,
  defaultCooldown,
  defaultHalf,
  defaultTubes,
  extractCut,
  fillDeck,
  hitMark,
  loadMarks,
  markCaliber,
  markCooldown,
  markInk,
  markTubes,
  rasterizeStroke,
  saveMarks,
  snapMask,
  splitMask,
  turnRate,
  type MarkKind,
  type YardMark,
} from "@/game/yard-paint";

const HULL_LABEL: Record<ShipDef["hull"], string> = {
  DD: "Destroyer",
  CL: "Croiseur léger",
  CA: "Croiseur lourd",
  BB: "Cuirassé",
  CV: "Porte-avions",
};

function battery(b: { mounts: number; barrels: number; caliber: number }) {
  const roman = ["", "I", "II", "III", "IV"][b.barrels] ?? String(b.barrels);
  return `${b.mounts}×${roman} ${b.caliber}`;
}

function spriteBox(img: HTMLImageElement | null, length: number) {
  const dh = length;
  const dw = img ? dh * (img.naturalWidth / img.naturalHeight) : length * 0.18;
  return { dw, dh };
}

const silhouettes = new Map<string, { x: number; y: number }[]>();

function silhouette(img: HTMLImageElement, dw: number, dh: number) {
  const key = `${img.src}:${img.naturalWidth}`;
  const cached = silhouettes.get(key);
  if (cached) return cached;
  const w = 110;
  const h = Math.max(8, Math.round(w * (img.naturalHeight / img.naturalWidth)));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return [];
  g.drawImage(img, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  const rows = 48;
  const right: { x: number; y: number }[] = [];
  const left: { x: number; y: number }[] = [];
  for (let i = 0; i < rows; i++) {
    const py = Math.min(h - 1, Math.floor(((i + 0.5) / rows) * h));
    let minX = -1;
    let maxX = -1;
    for (let x = 0; x < w; x++) {
      if (data[(py * w + x) * 4 + 3] > 36) {
        if (minX < 0) minX = x;
        maxX = x;
      }
    }
    if (minX < 0) continue;
    const y = -dh / 2 + ((py + 0.5) / h) * dh;
    right.push({ x: -dw / 2 + ((maxX + 0.5) / w) * dw, y });
    left.push({ x: -dw / 2 + ((minX + 0.5) / w) * dw, y });
  }
  const pts = right.concat(left.reverse());
  silhouettes.set(key, pts);
  return pts;
}

function strokeLoop(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

interface YardCut {
  src: string;
  ox: number;
  oy: number;
  w: number;
  h: number;
}

interface YardGun {
  lx: number;
  ly: number;
  barrels: number;
  len: number;
  rest: number;
  arc: number;
  half: number;
  turn: number;
  main: boolean;
  aa?: boolean;
  cut?: YardCut;
}

const YARD_GUNS: Record<string, readonly YardGun[]> = {};

interface YardShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  main: boolean;
  aa?: boolean;
  kind?: MarkKind;
  scale?: number;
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

function trainGun(current: number, desired: number, arc: number, half: number, turn: number, dt: number) {
  const target = clampAim(desired, arc, half);
  let delta = wrapAng(target - current);
  const max = turn * dt;
  if (Math.abs(delta) > max) delta = Math.sign(delta) * max;
  return wrapAng(current + delta);
}

function readyImage(cache: Map<string, HTMLImageElement>, src: string) {
  let el = cache.get(src);
  if (!el) {
    el = new Image();
    el.src = src;
    cache.set(src, el);
  }
  return el.complete && el.naturalWidth > 0 ? el : null;
}

function paintUser(
  ctx: CanvasRenderingContext2D,
  m: YardMark,
  ang: number,
  flash: number,
  img: HTMLImageElement,
  deck: HTMLImageElement | null,
  s: number,
  sw: number,
  sh: number,
) {
  const lx = (m.px - sw / 2) * s;
  const ly = (m.py - sh / 2) * s;
  ctx.save();
  ctx.translate(lx, ly);
  if (deck) ctx.drawImage(deck, -m.ox * s, -m.oy * s, m.w * s, m.h * s);
  else {
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(img, -m.ox * s, -m.oy * s, m.w * s, m.h * s);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(lx, ly);
  ctx.rotate(ang - m.rest);
  ctx.drawImage(img, -m.ox * s, -m.oy * s, m.w * s, m.h * s);
  if (flash > 0 && m.kind !== "catapult") {
    const a = Math.min(1, flash / 0.08);
    const tubes = markTubes(m);
    const fx = Math.sin(m.rest);
    const fy = -Math.cos(m.rest);
    const px = Math.cos(m.rest);
    const py = Math.sin(m.rest);
    const rad = (m.kind === "main" ? 8 : m.kind === "aa" ? 2.4 : m.kind === "torpedo" ? 3.2 : 5) * (0.85 + markCaliber(m) / 900);
    const gap = (m.kind === "torpedo" ? 11 : 4.2) * s;
    for (let k = 0; k < tubes; k++) {
      const off = (k - (tubes - 1) / 2) * gap;
      const mx = fx * m.reach * s + px * off;
      const my = fy * m.reach * s + py * off;
      const grd = ctx.createRadialGradient(mx, my, 0.4, mx, my, rad);
      grd.addColorStop(0, `rgba(255, 246, 214, ${0.95 * a})`);
      grd.addColorStop(0.45, m.kind === "torpedo" ? `rgba(150, 220, 230, ${0.55 * a})` : `rgba(255, 168, 64, ${0.55 * a})`);
      grd.addColorStop(1, "rgba(255, 120, 40, 0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(mx, my, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

const MARK_CHOICES: { id: MarkKind; label: string }[] = [
  { id: "main", label: "Principale" },
  { id: "secondary", label: "Secondaire" },
  { id: "casemate", label: "Casemate" },
  { id: "aa", label: "DCA" },
  { id: "torpedo", label: "Tube" },
  { id: "catapult", label: "Catapulte" },
];

function degOf(rad: number) {
  return ((Math.round((rad * 180) / Math.PI) % 360) + 360) % 360;
}

function facingWord(deg: number) {
  const d = ((deg % 360) + 360) % 360;
  if (d <= 20 || d >= 340) return "proue";
  if (d < 70) return "avant tribord";
  if (d <= 110) return "tribord";
  if (d < 160) return "arrière tribord";
  if (d <= 200) return "poupe";
  if (d < 250) return "arrière bâbord";
  if (d <= 290) return "bâbord";
  return "avant bâbord";
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  const flick = 0.62 + 0.38 * Math.sin(t * 17 + x);
  const flick2 = 0.7 + 0.3 * Math.sin(t * 23 + y);
  const lean = Math.sin(t * 5 + x) * s * 0.25;
  ctx.fillStyle = "rgba(168, 36, 14, 0.92)";
  ctx.beginPath();
  ctx.moveTo(x - s * 0.62, y + s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.2 + lean, y - s * 1.35 * flick, x + lean * 0.4, y - s * 2.35 * flick);
  ctx.quadraticCurveTo(x + s * 0.25 + lean, y - s * 1.2 * flick2, x + s * 0.62, y + s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255, 168, 48, 0.95)";
  ctx.beginPath();
  ctx.moveTo(x - s * 0.28, y + s * 0.28);
  ctx.quadraticCurveTo(x, y - s * 1.15 * flick2, x + s * 0.28, y + s * 0.28);
  ctx.closePath();
  ctx.fill();
}

function CatalogYard({ onClose, onSheet }: { onClose: () => void; onSheet: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(() => Math.max(0, SHIPS.findIndex((s) => s.id === "richelieu")));
  const [showHit, setShowHit] = useState(true);
  const [showEdge, setShowEdge] = useState(true);
  const [spin, setSpin] = useState(false);
  const [fire, setFire] = useState(false);
  const [flood, setFlood] = useState(false);
  const [guns, setGuns] = useState(true);
  const [auto, setAuto] = useState(false);
  const [marking, setMarking] = useState(false);
  const [kind, setKind] = useState<MarkKind>("main");
  const [brush, setBrush] = useState(4);
  const [tool, setTool] = useState<"brush" | "eraser" | "angle" | "pan">("brush");
  const [library, setLibrary] = useState(loadMarks);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoomUi, setZoomUi] = useState(1);
  const [draftOn, setDraftOn] = useState(false);
  const [note, setNote] = useState("");
  const flags = useRef({ index, showHit, showEdge, spin, fire, flood, guns, auto, paint: marking });
  flags.current = { index, showHit, showEdge, spin, fire, flood, guns, auto, paint: marking };
  const images = useRef(new Map<string, HTMLImageElement>());
  const pointer = useRef({ x: 0, y: 0, on: false, held: false });
  const rig = useRef({ id: "", ang: [] as number[], cd: [] as number[], flash: [] as number[], shots: [] as YardShot[] });
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const kindRef = useRef(kind);
  kindRef.current = kind;
  const brushRef = useRef(brush);
  brushRef.current = brush;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const markRig = useRef({
    ship: "",
    ang: {} as Record<string, number>,
    cd: {} as Record<string, number>,
    flash: {} as Record<string, number>,
  });
  const cam = useRef({ zoom: 1, x: 0, y: 0 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number; cx: number; cy: number; camX: number; camY: number } | null>(null);
  const pinching = useRef(false);
  const view = useRef({
    ox: 0,
    oy: 0,
    scale: 1,
    base: 1,
    cx: 0,
    cy: 0,
    R: 0,
    bob: 0,
    sink: 0,
    dw: 1,
    dh: 1,
    imgW: 0,
    imgH: 0,
  });
  const paint = useRef({ stroke: [] as { x: number; y: number }[], moved: 0, dragging: false, lx: 0, ly: 0 });
  const draft = useRef<{ w: number; h: number; mask: Uint8Array; radius: number } | null>(null);
  const draftCanvas = useRef<HTMLCanvasElement | null>(null);
  const panDrag = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);
  const anglePreview = useRef<{ id: string; rest: number } | null>(null);
  const pixelsCache = useRef(new Map<string, ImageData>());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let last = performance.now();
    let yaw = 0;
    let t = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const f = flags.current;
      if (f.spin && !f.paint) yaw += dt * 0.35;
      const ship = SHIPS[f.index] ?? SHIPS[0];
      const src = ship.sprite;
      let img: HTMLImageElement | null = null;
      if (src) {
        let el = images.current.get(src);
        if (!el) {
          el = new Image();
          el.src = src;
          images.current.set(src, el);
        }
        if (el.complete && el.naturalWidth > 0) img = el;
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.max(1, Math.floor(rect.width * dpr));
      const ph = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx || rect.width < 2) {
        raf = requestAnimationFrame(loop);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      const grd = ctx.createLinearGradient(0, 0, 0, rect.height);
      grd.addColorStop(0, "#0a3140");
      grd.addColorStop(1, "#071920");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, rect.width, rect.height);

      const spec = shipSpec(ship.hull, ship.id);
      const mounts = f.guns ? (YARD_GUNS[ship.id] ?? []) : [];
      const base = img;
      const { dw, dh } = spriteBox(base, spec.length);
      const baseScale = (Math.min(rect.width, rect.height) * 0.86) / (CLASS_LENGTH.BB * 1.08);
      let zoom = cam.current.zoom;
      if (zoom < 1) zoom = 1;
      if (zoom > 8) zoom = 8;
      const scale = baseScale * zoom;
      const shipPx = dh * scale;
      const maxX = Math.max(24, (dw * scale - rect.width) / 2 + rect.width * 0.4);
      const maxY = Math.max(24, (shipPx - rect.height) / 2 + rect.height * 0.4);
      cam.current.zoom = zoom;
      cam.current.x = zoom <= 1 ? 0 : Math.max(-maxX, Math.min(maxX, cam.current.x));
      cam.current.y = zoom <= 1 ? 0 : Math.max(-maxY, Math.min(maxY, cam.current.y));
      const cx = rect.width / 2;
      const cy = rect.height / 2 + 8;
      const ox = cx + cam.current.x;
      const oy = cy + cam.current.y;
      const floodLv = f.flood && !f.paint ? 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.7)) : 0;
      const fireLv = f.fire && !f.paint ? 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.4)) : 0;
      const sink = floodLv * (0.35 + floodLv * 0.65);
      const bob = f.paint ? 0 : Math.sin(t * 1.2) * 0.8;
      const heel = f.paint ? 0 : Math.sin(t * 1.6) * floodLv * 0.08;

      const gun = rig.current;
      if (gun.id !== ship.id || gun.ang.length !== mounts.length) {
        gun.id = ship.id;
        gun.ang = mounts.map((m) => m.rest);
        gun.cd = mounts.map(() => 0);
        gun.flash = mounts.map(() => 0);
        gun.shots = [];
      }
      const ptr = pointer.current;
      const painting = !!f.paint;
      const R = painting ? 0 : -yaw + heel;
      const userMarks = f.guns || painting ? (libraryRef.current[ship.id] ?? []) : [];
      view.current = {
        ox,
        oy,
        scale,
        base: baseScale,
        cx,
        cy,
        R,
        bob,
        sink,
        dw,
        dh,
        imgW: img?.naturalWidth ?? 0,
        imgH: img?.naturalHeight ?? 0,
      };
      let aimLx = 0;
      let aimLy = -dh * 0.72;
      let aiming = false;
      if (ptr.on && !painting && toolRef.current !== "pan" && (mounts.length > 0 || userMarks.length > 0)) {
        let x = (ptr.x - ox) / scale;
        let y = (ptr.y - oy) / scale - (bob + sink * 52);
        const c = Math.cos(-R);
        const s = Math.sin(-R);
        aimLx = x * c - y * s;
        aimLy = x * s + y * c;
        const sx = sink > 0 ? 1 - sink * 0.05 : 1;
        const sy = sink > 0 ? 1 - sink * 0.14 : 1;
        aimLx /= sx;
        aimLy /= sy;
        aiming = true;
      }
      const firing = !painting && toolRef.current !== "pan" && mounts.length > 0 && (f.auto || ptr.held);
      for (let i = 0; i < mounts.length; i++) {
        const m = mounts[i];
        gun.flash[i] = Math.max(0, gun.flash[i] - dt);
        gun.cd[i] = Math.max(0, gun.cd[i] - dt);
        const desired = aiming ? Math.atan2(aimLx - m.lx, -(aimLy - m.ly)) : m.rest;
        const clamped = aiming ? clampAim(desired, m.arc, m.half) : m.rest;
        const canBear = !aiming || Math.abs(wrapAng(desired - clamped)) < 0.22;
        gun.ang[i] = trainGun(gun.ang[i], desired, m.arc, m.half, m.turn, dt);
        const aligned = Math.abs(wrapAng(clamped - gun.ang[i])) < 0.16;
        if (firing && canBear && aligned && gun.cd[i] <= 0) {
          gun.cd[i] = m.main ? 0.42 : m.aa ? 0.12 : 0.28;
          gun.flash[i] = 0.12;
          const dirx = Math.sin(gun.ang[i]);
          const diry = -Math.cos(gun.ang[i]);
          let mx = m.lx + dirx * m.len;
          let my = m.ly + diry * m.len;
          if (sink > 0) {
            mx *= 1 - sink * 0.05;
            my *= 1 - sink * 0.14;
          }
          const rc = Math.cos(R);
          const rs = Math.sin(R);
          const wx = mx * rc - my * rs;
          const wy = mx * rs + my * rc;
          const speed = m.main ? 260 : m.aa ? 200 : 210;
          gun.shots.push({
            x: wx,
            y: wy + bob + sink * 52,
            vx: (dirx * rc - diry * rs) * speed,
            vy: (dirx * rs + diry * rc) * speed,
            life: m.main ? 0.9 : m.aa ? 0.38 : 0.75,
            main: m.main,
            aa: m.aa,
          });
        }
      }
      const sw = img?.naturalWidth ?? 0;
      const sh = img?.naturalHeight ?? 0;
      const ps = sh > 0 ? dh / sh : 0;
      const mr = markRig.current;
      if (mr.ship !== ship.id) {
        mr.ship = ship.id;
        mr.ang = {};
        mr.cd = {};
        mr.flash = {};
      }
      const preview = anglePreview.current;
      const firingUser = !painting && toolRef.current !== "pan" && userMarks.length > 0 && (f.auto || ptr.held);
      for (const m of userMarks) {
        if (mr.ang[m.id] === undefined) mr.ang[m.id] = m.rest;
        mr.flash[m.id] = Math.max(0, (mr.flash[m.id] ?? 0) - dt);
        mr.cd[m.id] = Math.max(0, (mr.cd[m.id] ?? 0) - dt);
        const restNow = preview && preview.id === m.id ? preview.rest : m.rest;
        const lx = sw ? (m.px - sw / 2) * ps : 0;
        const ly = sh ? (m.py - sh / 2) * ps : 0;
        const desired = aiming ? Math.atan2(aimLx - lx, -(aimLy - ly)) : restNow;
        const clamped = aiming ? clampAim(desired, restNow, m.half) : restNow;
        const canBear = !aiming || Math.abs(wrapAng(desired - clamped)) < 0.22;
        if (painting) mr.ang[m.id] = m.rest;
        else mr.ang[m.id] = trainGun(mr.ang[m.id], desired, restNow, m.half, turnRate(m.kind), dt);
        const aligned = Math.abs(wrapAng(clamped - mr.ang[m.id])) < 0.16;
        if (firingUser && canBear && aligned && mr.cd[m.id] <= 0) {
          mr.cd[m.id] = markCooldown(m);
          mr.flash[m.id] = m.kind === "catapult" ? 0 : 0.12;
          const dirx = Math.sin(mr.ang[m.id]);
          const diry = -Math.cos(mr.ang[m.id]);
          const perpX = Math.cos(mr.ang[m.id]);
          const perpY = Math.sin(mr.ang[m.id]);
          const reach = m.reach * ps;
          const tubes = markTubes(m);
          const gap = (m.kind === "torpedo" ? 11 : 4.2) * ps;
          const rc = Math.cos(R);
          const rs = Math.sin(R);
          const speed = m.kind === "main" ? 260 : m.kind === "torpedo" ? 150 : m.kind === "catapult" ? 78 : m.kind === "aa" ? 200 : 210;
          const life = m.kind === "main" ? 0.9 : m.kind === "torpedo" ? 2.4 : m.kind === "catapult" ? 1.8 : m.kind === "aa" ? 0.38 : 0.75;
          const shell =
            m.kind === "catapult"
              ? 1
              : m.kind === "torpedo"
                ? Math.max(0.8, Math.min(1.35, markCaliber(m) / 550))
                : Math.max(0.45, Math.min(1.8, markCaliber(m) / 152));
          for (let k = 0; k < tubes; k++) {
            const off = (k - (tubes - 1) / 2) * gap;
            const fan = m.kind === "torpedo" ? (k - (tubes - 1) / 2) * 0.05 : 0;
            const ca = Math.cos(fan);
            const sa = Math.sin(fan);
            const vx = dirx * ca - diry * sa;
            const vy = dirx * sa + diry * ca;
            let mx = lx + dirx * reach + perpX * off;
            let my = ly + diry * reach + perpY * off;
            if (sink > 0) {
              mx *= 1 - sink * 0.05;
              my *= 1 - sink * 0.14;
            }
            gun.shots.push({
              x: mx * rc - my * rs,
              y: mx * rs + my * rc + bob + sink * 52,
              vx: (vx * rc - vy * rs) * speed,
              vy: (vx * rs + vy * rc) * speed,
              life,
              main: m.kind === "main",
              aa: m.kind === "aa",
              kind: m.kind,
              scale: shell,
            });
          }
        }
      }
      for (let i = gun.shots.length - 1; i >= 0; i--) {
        const s = gun.shots[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) gun.shots.splice(i, 1);
      }

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.translate(0, bob + sink * 52);
      ctx.rotate(R);
      if (sink > 0) ctx.scale(1 - sink * 0.05, 1 - sink * 0.14);

      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(4, 8, dw * 0.42, dh * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.imageSmoothingEnabled = false;
      const sheet = painting && img ? img : base;
      if (sheet) ctx.drawImage(sheet, -dw / 2, -dh / 2, dw, dh);
      else {
        const hull = hullOutline(40, spec);
        strokeLoop(ctx, hull);
        ctx.fillStyle = "rgba(142, 153, 161, 0.35)";
        ctx.fill();
        ctx.fillStyle = "#e7eef2";
        ctx.font = `${Math.max(10, dh * 0.06)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("dessin manquant", 0, 4);
      }

      if (f.showEdge && img) {
        strokeLoop(ctx, silhouette(img, dw, dh));
        ctx.strokeStyle = "rgba(126, 184, 201, 0.95)";
        ctx.lineWidth = 1.4 / scale;
        ctx.stroke();
      }
      if (f.showHit) {
        const hull = hullOutline(48, spec);
        strokeLoop(ctx, hull);
        ctx.fillStyle = "rgba(224, 164, 90, 0.13)";
        ctx.fill();
        ctx.strokeStyle = "rgba(224, 164, 90, 0.95)";
        ctx.lineWidth = 1.7 / scale;
        ctx.setLineDash([7 / scale, 5 / scale]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (floodLv > 0.04) {
        ctx.globalAlpha = Math.min(0.7, 0.18 + floodLv * 0.5);
        ctx.fillStyle = "#0e4a5c";
        ctx.beginPath();
        ctx.ellipse(0, 8 + sink * 18, dw * 0.28 + floodLv * 6, dh * (0.28 + floodLv * 0.2), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(0.85, 0.3 + floodLv * 0.45);
        ctx.fillStyle = "#d7f3f6";
        const bubbles = 4 + Math.ceil(floodLv * 8);
        for (let i = 0; i < bubbles; i++) {
          const y = dh * 0.42 - ((t * 0.35 + i * 0.17) % 1) * dh * (0.5 + floodLv * 0.3);
          ctx.beginPath();
          ctx.arc(Math.sin(t * 2.2 + i) * (3 + floodLv * 4), y, 1.1 + (i % 3) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (fireLv > 0.12) {
        const spots: [number, number, number][] = [
          [0, -dh * 0.22, dh * 0.032],
          [dh * 0.014, -dh * 0.02, dh * 0.036],
          [-dh * 0.018, dh * 0.16, dh * 0.03],
          [dh * 0.01, dh * 0.34, dh * 0.025],
        ];
        const n = Math.min(spots.length, 1 + Math.ceil(fireLv * 1.4));
        for (let i = 0; i < n; i++) {
          const s = spots[i];
          flame(ctx, s[0], s[1], s[2] * (0.75 + fireLv * 0.3), t + i);
        }
      }

      if (ps > 0 && sw > 0) {
        const markImgs = userMarks.map((m) => readyImage(images.current, m.src));
        for (let i = 0; i < userMarks.length; i++) {
          const im = markImgs[i];
          if (!im) continue;
          const mark = userMarks[i];
          const shown = painting ? mark.rest : mr.ang[mark.id] ?? mark.rest;
          paintUser(ctx, mark, shown, painting ? 0 : mr.flash[mark.id] ?? 0, im, mark.deck ? readyImage(images.current, mark.deck) : null, ps, sw, sh);
        }
        if (painting) {
          for (const m of userMarks) {
            const rest = preview && preview.id === m.id ? preview.rest : m.rest;
            const lx = (m.px - sw / 2) * ps;
            const ly = (m.py - sh / 2) * ps;
            const sel = m.id === selectedRef.current;
            ctx.save();
            ctx.translate(lx, ly);
            ctx.rotate(rest);
            ctx.strokeStyle = markInk(m.kind, sel ? 0.95 : 0.45);
            ctx.fillStyle = markInk(m.kind, sel ? 0.95 : 0.45);
            ctx.lineWidth = (sel ? 1.7 : 1.1) / scale;
            const len = Math.max(10, m.reach * ps);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -len);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -len - 1.5);
            ctx.lineTo(-2.4, -len + 3.2);
            ctx.lineTo(2.4, -len + 3.2);
            ctx.closePath();
            ctx.fill();
            if (sel) {
              ctx.beginPath();
              ctx.arc(0, 0, Math.min(22, len * 0.55), -Math.PI / 2 - m.half, -Math.PI / 2 + m.half);
              ctx.stroke();
            }
            ctx.restore();
          }
          ctx.fillStyle = toolRef.current === "eraser" ? "rgba(255,255,255,0.35)" : markInk(kindRef.current, 0.38);
          const br = brushRef.current / scale;
          for (const p of paint.current.stroke) {
            ctx.beginPath();
            ctx.arc((p.x - sw / 2) * ps, (p.y - sh / 2) * ps, br, 0, Math.PI * 2);
            ctx.fill();
          }
          const overlay = draftCanvas.current;
          if (overlay) {
            ctx.save();
            ctx.globalAlpha = 0.45;
            ctx.drawImage(overlay, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
          }
        }
      }

      ctx.restore();
      for (const s of gun.shots) {
        const a = Math.min(1, s.life / 0.22);
        const x = ox + s.x * scale;
        const y = oy + s.y * scale;
        if (s.kind === "catapult") {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.atan2(s.vy, s.vx));
          ctx.fillStyle = `rgba(224, 196, 150, ${a})`;
          ctx.beginPath();
          ctx.moveTo(7, 0);
          ctx.lineTo(-5, 3.2);
          ctx.lineTo(-2.2, 0);
          ctx.lineTo(-5, -3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          continue;
        }
        if (s.kind === "torpedo") {
          const sc = s.scale ?? 1;
          const ang = Math.atan2(s.vy, s.vx);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          ctx.fillStyle = `rgba(186, 214, 220, ${a})`;
          ctx.beginPath();
          ctx.ellipse(-6 * sc, 0, 11 * sc, 2.1 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(230, 246, 248, ${a})`;
          ctx.beginPath();
          ctx.ellipse(4 * sc, 0, 3.2 * sc, 1.5 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }
        const tx = x - s.vx * scale * 0.07;
        const ty = y - s.vy * scale * 0.07;
        ctx.strokeStyle = s.main ? `rgba(255, 228, 170, ${a})` : `rgba(255, 186, 96, ${a})`;
        ctx.lineWidth = (s.main ? 2.6 : s.aa ? 1.15 : 1.8) * (s.scale ?? 1);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = s.main ? `rgba(255, 244, 210, ${a})` : `rgba(255, 210, 140, ${a})`;
        ctx.beginPath();
        ctx.arc(x, y, (s.main ? 2.6 : s.aa ? 1.15 : 1.9) * (s.scale ?? 1), 0, Math.PI * 2);
        ctx.fill();
      }
      if (painting && ptr.on && (toolRef.current === "brush" || toolRef.current === "eraser")) {
        const br = brushRef.current;
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, Math.max(br, 1), 0, Math.PI * 2);
        if (br < 8) {
          ctx.moveTo(ptr.x - 10, ptr.y);
          ctx.lineTo(ptr.x + 10, ptr.y);
          ctx.moveTo(ptr.x, ptr.y - 10);
          ctx.lineTo(ptr.x, ptr.y + 10);
        }
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = toolRef.current === "eraser" ? "rgba(255, 150, 150, 0.95)" : "rgba(224, 164, 90, 0.95)";
        ctx.stroke();
      }
      if (aiming) {
        ctx.strokeStyle = "rgba(255, 220, 160, 0.9)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, 7, 0, Math.PI * 2);
        ctx.moveTo(ptr.x - 11, ptr.y);
        ctx.lineTo(ptr.x + 11, ptr.y);
        ctx.moveTo(ptr.x, ptr.y - 11);
        ctx.lineTo(ptr.x, ptr.y + 11);
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const v = view.current;
      const c = cam.current;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (!v.base) return;
      const worldX = (sx - (v.cx + c.x)) / (v.base * c.zoom);
      const worldY = (sy - (v.cy + c.y)) / (v.base * c.zoom);
      const next = Math.max(1, Math.min(8, c.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      c.zoom = next <= 1.01 ? 1 : next;
      if (c.zoom === 1) {
        c.x = 0;
        c.y = 0;
      } else {
        c.x = sx - v.cx - worldX * v.base * c.zoom;
        c.y = sy - v.cy - worldY * v.base * c.zoom;
      }
      setZoomUi(c.zoom);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, []);

  const ship = SHIPS[index] ?? SHIPS[0];
  const marks = library[ship.id] ?? [];
  const selectedMark = marks.find((m) => m.id === selected) ?? null;
  const step = (d: number) => {
    setIndex((i) => (i + d + SHIPS.length) % SHIPS.length);
    setSelected(null);
    setNote("");
    cam.current = { zoom: 1, x: 0, y: 0 };
    setZoomUi(1);
    draft.current = null;
    draftCanvas.current = null;
    setDraftOn(false);
    anglePreview.current = null;
    paint.current.stroke = [];
    paint.current.dragging = false;
  };

  function zoomBy(factor: number) {
    const v = view.current;
    const c = cam.current;
    if (factor <= 0 || !v.base) {
      c.zoom = 1;
      c.x = 0;
      c.y = 0;
      setZoomUi(1);
      return;
    }
    const worldX = -c.x / (v.base * c.zoom);
    const worldY = -c.y / (v.base * c.zoom);
    const next = Math.max(1, Math.min(8, c.zoom * factor));
    c.zoom = next <= 1.01 ? 1 : next;
    if (c.zoom === 1) {
      c.x = 0;
      c.y = 0;
    } else {
      c.x = -worldX * v.base * c.zoom;
      c.y = -worldY * v.base * c.zoom;
    }
    setZoomUi(c.zoom);
  }

  function fingerPoint(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function applyPinch() {
    const pts = [...fingers.current.values()];
    if (pts.length < 2) return;
    const dist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const mx = (pts[0].x + pts[1].x) / 2;
    const my = (pts[0].y + pts[1].y) / 2;
    const v = view.current;
    const c = cam.current;
    if (!pinch.current || !v.base) {
      pinch.current = { dist, zoom: c.zoom, cx: mx, cy: my, camX: c.x, camY: c.y };
      return;
    }
    const p = pinch.current;
    const next = Math.max(1, Math.min(8, p.zoom * (dist / p.dist)));
    const worldX = (p.cx - (v.cx + p.camX)) / (v.base * p.zoom);
    const worldY = (p.cy - (v.cy + p.camY)) / (v.base * p.zoom);
    c.zoom = next <= 1.01 ? 1 : next;
    if (c.zoom === 1) {
      c.x = 0;
      c.y = 0;
    } else {
      c.x = mx - v.cx - worldX * v.base * c.zoom;
      c.y = my - v.cy - worldY * v.base * c.zoom;
    }
    setZoomUi(c.zoom);
  }

  function locate(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const vy = e.clientY - rect.top;
    pointer.current.x = vx;
    pointer.current.y = vy;
    pointer.current.on = true;
    const v = view.current;
    if (!v.imgW || !v.scale) return null;
    let x = (vx - v.ox) / v.scale;
    let y = (vy - v.oy) / v.scale - v.bob;
    const c = Math.cos(-v.R);
    const s = Math.sin(-v.R);
    let lx = x * c - y * s;
    let ly = x * s + y * c;
    if (v.sink > 0) {
      lx /= 1 - v.sink * 0.05;
      ly /= 1 - v.sink * 0.14;
    }
    return { x: ((lx + v.dw / 2) / v.dw) * v.imgW, y: ((ly + v.dh / 2) / v.dh) * v.imgH, vx, vy };
  }

  function pixelsFor(src: string) {
    const im = images.current.get(src);
    if (!im?.complete || !im.naturalWidth) return null;
    const cached = pixelsCache.current.get(src);
    if (cached && cached.width === im.naturalWidth) return cached;
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height);
    pixelsCache.current.set(src, data);
    return data;
  }

  function writeMarks(shipId: string, fn: (list: YardMark[]) => YardMark[]) {
    setLibrary((prev) => {
      const next = { ...prev, [shipId]: fn(prev[shipId] ?? []) };
      saveMarks(next);
      return next;
    });
  }

  function patchMark(id: string, partial: Partial<YardMark>) {
    writeMarks(ship.id, (list) => list.map((m) => (m.id === id ? { ...m, ...partial } : m)));
  }

  function refreshDraft(mask: Uint8Array, w: number, h: number) {
    let c = draftCanvas.current;
    if (!c || c.width !== w || c.height !== h) {
      c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      draftCanvas.current = c;
    }
    const g = c.getContext("2d");
    if (!g) return;
    const img = g.createImageData(w, h);
    const px = img.data;
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const o = i * 4;
      px[o] = 224;
      px[o + 1] = 164;
      px[o + 2] = 90;
      px[o + 3] = 210;
    }
    g.putImageData(img, 0, 0);
  }

  function remember(src?: string) {
    if (!src || images.current.has(src)) return;
    const el = new Image();
    el.src = src;
    images.current.set(src, el);
  }

  function readMarkMask(m: YardMark, w: number, h: number) {
    const im = images.current.get(m.src);
    if (!im?.complete || !im.naturalWidth) return null;
    const c = document.createElement("canvas");
    c.width = m.w;
    c.height = m.h;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, m.w, m.h).data;
    const mask = new Uint8Array(w * h);
    const minX = Math.round(m.px - m.ox);
    const minY = Math.round(m.py - m.oy);
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        if (px[(y * m.w + x) * 4 + 3] < 16) continue;
        const sx = minX + x;
        const sy = minY + y;
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        mask[sy * w + sx] = 1;
      }
    }
    return mask;
  }

  function stampStroke(erase: boolean) {
    const stroke = paint.current.stroke;
    paint.current.stroke = [];
    paint.current.moved = 0;
    if (!stroke.length || !ship.sprite) return;
    const v = view.current;
    if (!v.imgW) return;
    const radius = Math.max(1, (brush / v.scale) * (v.imgH / v.dh));
    const painted = rasterizeStroke(v.imgW, v.imgH, stroke, radius);
    if (erase) {
      const data = pixelsFor(ship.sprite);
      const list = libraryRef.current[ship.id] ?? [];
      if (data && list.length) {
        const next: YardMark[] = [];
        let changed = false;
        let select: string | null = null;
        let pieces = 0;
        for (const m of list) {
          const mask = readMarkMask(m, data.width, data.height);
          if (!mask) {
            next.push(m);
            continue;
          }
          let hit = false;
          for (let i = 0; i < painted.length; i++) {
            if (!painted[i] || !mask[i]) continue;
            mask[i] = 0;
            hit = true;
          }
          if (!hit) {
            next.push(m);
            continue;
          }
          changed = true;
          const parts = splitMask(data.width, data.height, mask);
          pieces += parts.length;
          parts.forEach((part, idx) => {
            const cut = extractCut(data.data, data.width, data.height, part);
            if (!cut) return;
            const id = idx === 0 ? m.id : `m${Date.now().toString(36)}-${m.id}-${idx}`;
            const mark: YardMark = {
              ...m,
              ...cut,
              id,
              kind: m.kind,
              half: m.half,
              deckV: 2,
              tubes: parts.length > 1 ? 1 : m.tubes,
            };
            remember(mark.src);
            remember(mark.deck);
            markRig.current.ang[id] = mark.rest;
            next.push(mark);
            select = id;
          });
        }
        if (changed) {
          writeMarks(ship.id, () => next);
          if (select) setSelected(select);
          setNote(
            pieces > 1 ? `Tourelle séparée en ${pieces} pièces.` : pieces === 1 ? "Élément retiré de la tourelle." : "Élément dissocié.",
          );
          return;
        }
      }
    }
    let d = draft.current;
    if (!d || d.w !== v.imgW || d.h !== v.imgH) {
      d = { w: v.imgW, h: v.imgH, mask: new Uint8Array(v.imgW * v.imgH), radius };
      draft.current = d;
    }
    d.radius = Math.max(d.radius, radius);
    for (let i = 0; i < painted.length; i++) {
      if (!painted[i]) continue;
      d.mask[i] = erase ? 0 : 1;
    }
    let n = 0;
    for (let i = 0; i < d.mask.length; i++) if (d.mask[i]) n++;
    if (!n) {
      draft.current = null;
      draftCanvas.current = null;
      setDraftOn(false);
      return;
    }
    refreshDraft(d.mask, d.w, d.h);
    setDraftOn(true);
  }

  function confirmDraft() {
    const d = draft.current;
    if (!d || !ship.sprite) return;
    const data = pixelsFor(ship.sprite);
    if (!data) return;
    const blobs = splitMask(d.w, d.h, d.mask);
    const made: YardMark[] = [];
    for (const blob of blobs) {
      const mask = snapMask(d.w, d.h, data.data, blob, d.radius);
      const cut = mask ? extractCut(data.data, d.w, d.h, mask) : null;
      if (!cut) continue;
      const id = `m${Date.now().toString(36)}-${made.length}`;
      const mark: YardMark = {
        id,
        kind,
        half: defaultHalf(kind),
        tubes: defaultTubes(kind),
        caliber: defaultCaliber(kind),
        cooldown: defaultCooldown(kind),
        deckV: 2,
        ...cut,
      };
      remember(mark.src);
      remember(mark.deck);
      markRig.current.ang[id] = mark.rest;
      made.push(mark);
    }
    if (!made.length) {
      setNote("Trop peu de dessin sous le surlignage. Repasse sur la pièce.");
      return;
    }
    writeMarks(ship.id, (list) => [...list, ...made]);
    draft.current = null;
    draftCanvas.current = null;
    setDraftOn(false);
    setSelected(made[0].id);
    const deg = degOf(made[0].rest);
    setNote(
      made.length > 1
        ? `${made.length} pièces séparées. Direction de la première : ${deg}°.`
        : `Pièce confirmée. Direction lue : ${deg}° (${facingWord(deg)}).`,
    );
  }

  useEffect(() => {
    const list = library[ship.id] ?? [];
    if (!ship.sprite || !list.some((m) => m.deckV !== 2)) return;
    let stop = false;
    const run = () => {
      if (stop) return;
      const data = pixelsFor(ship.sprite!);
      if (!data) return;
      let pending = false;
      const patched: YardMark[] = [];
      for (const m of list) {
        if (m.deck && m.deckV === 2) {
          patched.push(m);
          continue;
        }
        let cut = images.current.get(m.src);
        if (!cut) {
          cut = new Image();
          cut.src = m.src;
          images.current.set(m.src, cut);
        }
        if (!cut.complete || !cut.naturalWidth) {
          cut.addEventListener("load", run, { once: true });
          pending = true;
          patched.push(m);
          continue;
        }
        const c = document.createElement("canvas");
        c.width = m.w;
        c.height = m.h;
        const g = c.getContext("2d", { willReadFrequently: true });
        if (!g) {
          patched.push(m);
          continue;
        }
        g.drawImage(cut, 0, 0);
        const px = g.getImageData(0, 0, m.w, m.h).data;
        const mask = new Uint8Array(data.width * data.height);
        const minX = Math.round(m.px - m.ox);
        const minY = Math.round(m.py - m.oy);
        for (let y = 0; y < m.h; y++) {
          for (let x = 0; x < m.w; x++) {
            if (px[(y * m.w + x) * 4 + 3] < 16) continue;
            const sx = minX + x;
            const sy = minY + y;
            if (sx < 0 || sy < 0 || sx >= data.width || sy >= data.height) continue;
            mask[sy * data.width + sx] = 1;
          }
        }
        const deckPx = fillDeck(data.data, data.width, data.height, mask, minX, minY, m.w, m.h);
        const dc = document.createElement("canvas");
        dc.width = m.w;
        dc.height = m.h;
        const dg = dc.getContext("2d");
        if (!dg) {
          patched.push(m);
          continue;
        }
        const frame = dg.createImageData(m.w, m.h);
        frame.data.set(deckPx);
        dg.putImageData(frame, 0, 0);
        const deck = dc.toDataURL("image/png");
        const el = new Image();
        el.src = deck;
        images.current.set(deck, el);
        patched.push({ ...m, deck, deckV: 2 });
      }
      if (!stop && !pending && patched.some((m, i) => m !== list[i])) writeMarks(ship.id, () => patched);
    };
    const sprite = images.current.get(ship.sprite);
    if (sprite?.complete) run();
    else {
      let el = sprite;
      if (!el) {
        el = new Image();
        el.src = ship.sprite;
        images.current.set(ship.sprite, el);
      }
      el.addEventListener("load", run, { once: true });
    }
    return () => {
      stop = true;
    };
  }, [ship.id, library, ship.sprite]);

  const zoomLabel = zoomUi <= 1.05 ? "1" : zoomUi.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

  return (
    <div className="absolute inset-0 z-[70] flex flex-col bg-abyss text-foam">
      <header className="flex items-start justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <p className="text-xs tracking-[0.18em] text-brass">
            {(ship.nation ?? "fr") === "de" ? "Allemagne" : "France"} · {ship.tier} · {HULL_LABEL[ship.hull]} · {index + 1}/{SHIPS.length}
          </p>
          <h2 className="truncate font-display text-3xl leading-none">
            {ship.name} <span className="text-xl text-mist">{ship.year}</span>
          </h2>
          {marking ? null : (
            <>
              <p className="mt-1 text-sm text-mist">
                {battery(ship.main)} mm
                {ship.secondary.map((b) => ` · ${battery(b)} mm`).join("")}
                {" · "}
                {ship.speed} nd · gabarit {CLASS_LENGTH[ship.hull]}
                {ship.sprite ? "" : " · dessin manquant"}
              </p>
              <p className="mt-1 text-xs leading-snug text-mist">
                Ceinture {ship.belt} · pont {ship.deck} · tourelles {ship.turret}
                {ship.aa.length ? ` · DCA ${ship.aa.map((b) => battery(b)).join(", ")}` : ""}
                {ship.torpedoes ? ` · ${ship.torpedoes} tubes` : ""}
                {ship.catapults ? ` · ${ship.catapults} catapultes` : ""}
                {ship.aircraft ? ` · ${ship.aircraft} avions` : ""}
              </p>
            </>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <button type="button" className="min-h-11 rounded-lg bg-brass px-3 text-sm text-abyss" onClick={onSheet}>
            Planche
          </button>
          <button type="button" className="min-h-11 shrink-0 rounded-lg bg-ink px-3 text-sm" onClick={onClose}>
            Fermer
          </button>
        </div>
      </header>

      <canvas
        ref={canvasRef}
        className="min-h-0 w-full flex-1 touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const pt = fingerPoint(e);
          fingers.current.set(e.pointerId, pt);
          if (fingers.current.size >= 2) {
            pinching.current = true;
            pinch.current = null;
            panDrag.current = null;
            paint.current.dragging = false;
            paint.current.stroke = [];
            pointer.current.held = false;
            return;
          }
          if (tool === "pan") {
            panDrag.current = { x: pt.x, y: pt.y, camX: cam.current.x, camY: cam.current.y };
            pointer.current.on = false;
            pointer.current.held = false;
            return;
          }
          if (!marking) {
            pointer.current = { x: pt.x, y: pt.y, on: true, held: true };
            return;
          }
          pointer.current.held = true;
          const p = locate(e);
          if (!p) return;
          if (tool === "angle") {
            const hit = hitMark(marks, p.x, p.y);
            if (!hit) return;
            setSelected(hit.id);
            paint.current.dragging = true;
            anglePreview.current = { id: hit.id, rest: Math.atan2(p.x - hit.px, -(p.y - hit.py)) };
            return;
          }
          paint.current.dragging = true;
          paint.current.stroke = [{ x: p.x, y: p.y }];
          paint.current.moved = 0;
          paint.current.lx = p.vx;
          paint.current.ly = p.vy;
        }}
        onPointerMove={(e) => {
          const pt = fingerPoint(e);
          if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, pt);
          if (fingers.current.size >= 2) {
            applyPinch();
            return;
          }
          if (panDrag.current && tool === "pan") {
            cam.current.x = panDrag.current.camX + (pt.x - panDrag.current.x);
            cam.current.y = panDrag.current.camY + (pt.y - panDrag.current.y);
            return;
          }
          if (!marking) {
            pointer.current.x = pt.x;
            pointer.current.y = pt.y;
            pointer.current.on = true;
            return;
          }
          const p = locate(e);
          if (!p || !paint.current.dragging) return;
          if (tool === "angle" && anglePreview.current) {
            const hit = marks.find((m) => m.id === anglePreview.current?.id);
            if (!hit) return;
            anglePreview.current = { id: hit.id, rest: Math.atan2(p.x - hit.px, -(p.y - hit.py)) };
            return;
          }
          if (tool === "brush" || tool === "eraser") {
            paint.current.moved += Math.hypot(p.vx - paint.current.lx, p.vy - paint.current.ly);
            paint.current.lx = p.vx;
            paint.current.ly = p.vy;
            const last = paint.current.stroke[paint.current.stroke.length - 1];
            if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.8) paint.current.stroke.push({ x: p.x, y: p.y });
          }
        }}
        onPointerUp={(e) => {
          fingers.current.delete(e.pointerId);
          if (pinching.current) {
            pinch.current = null;
            pointer.current.held = false;
            paint.current.dragging = false;
            paint.current.stroke = [];
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            if (fingers.current.size < 2) pinching.current = false;
            return;
          }
          if (panDrag.current) {
            panDrag.current = null;
            pointer.current.held = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            return;
          }
          pointer.current.held = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          if (!marking) return;
          const was = paint.current.dragging;
          paint.current.dragging = false;
          if (!was) return;
          if (tool === "angle" && anglePreview.current) {
            const prev = anglePreview.current;
            anglePreview.current = null;
            patchMark(prev.id, { rest: prev.rest });
            markRig.current.ang[prev.id] = prev.rest;
            setNote(`Direction : ${degOf(prev.rest)}° (${facingWord(degOf(prev.rest))}).`);
            return;
          }
          if (tool === "brush" || tool === "eraser") stampStroke(tool === "eraser");
        }}
        onPointerLeave={() => {
          if (!pointer.current.held) pointer.current.on = false;
        }}
        onPointerCancel={(e) => {
          fingers.current.delete(e.pointerId);
          pinch.current = null;
          if (fingers.current.size < 2) pinching.current = false;
          pointer.current.on = false;
          pointer.current.held = false;
          paint.current.dragging = false;
          paint.current.stroke = [];
          anglePreview.current = null;
        }}
      />

      <div className="max-h-[46vh] overflow-y-auto px-4 pb-[max(0.8rem,env(safe-area-inset-bottom))]">
        <p className="mb-2 text-center text-xs leading-snug text-mist">
          {marking
            ? note ||
              "Surligner la pièce, puis Confirmer. La gomme sur une tourelle en retire un morceau : ce qui reste séparé devient une tourelle à part."
            : marks.length
              ? "Tes tourelles pivotent et tirent. Surligner pour en ajouter. Déplacer pour bouger après le zoom."
              : "Aucune tourelle sur ce modèle. Surligner pour en découper. Déplacer pour bouger après le zoom."}
        </p>
        <div className="mb-3 flex items-center justify-center gap-2">
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-full border border-foam/20 text-lg"
            aria-label="Réduire"
            onClick={() => zoomBy(1 / 1.35)}
          >
            −
          </button>
          <button type="button" className="min-h-11 rounded-full border border-foam/20 px-3 text-sm" onClick={() => zoomBy(0)}>
            ×{zoomLabel}
          </button>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded-full border border-foam/20 text-lg"
            aria-label="Agrandir"
            onClick={() => zoomBy(1.35)}
          >
            +
          </button>
          <Chip on={tool === "pan"} label="Déplacer" onClick={() => setTool((t) => (t === "pan" ? "brush" : "pan"))} />
        </div>
        <div className="mb-3 flex flex-wrap justify-center gap-2">
          <Chip
            on={marking}
            label="Surligner"
            onClick={() => {
              setMarking((v) => !v);
              paint.current.stroke = [];
              paint.current.dragging = false;
              anglePreview.current = null;
            }}
          />
          <Chip on={showHit} label="Hitbox" onClick={() => setShowHit((v) => !v)} />
          {marking ? null : (
            <>
              <Chip on={spin} label="Tourner" onClick={() => setSpin((v) => !v)} />
              <Chip on={guns} label="Tourelles" onClick={() => setGuns((v) => !v)} />
              <Chip on={auto} label="Feu continu" onClick={() => setAuto((v) => !v)} />
              <Chip on={fire} label="Incendie" onClick={() => setFire((v) => !v)} />
              <Chip on={flood} label="Inondation" onClick={() => setFlood((v) => !v)} />
            </>
          )}
        </div>
        {marking ? (
          <div className="mb-3 flex flex-col gap-2">
            <div className="flex flex-wrap justify-center gap-2">
              {MARK_CHOICES.map((c) => (
                <Chip
                  key={c.id}
                  on={selectedMark ? selectedMark.kind === c.id : kind === c.id}
                  label={c.label}
                  onClick={() => {
                    if (!selected) {
                      setKind(c.id);
                      setNote("Cette catégorie ne vaut que pour la prochaine pièce. Aucune tourelle déjà posée n'est modifiée.");
                      return;
                    }
                    patchMark(selected, { kind: c.id });
                  }}
                />
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Chip on={tool === "brush"} label="Pinceau" onClick={() => setTool("brush")} />
              <Chip on={tool === "eraser"} label="Gomme" onClick={() => setTool("eraser")} />
              <Chip on={tool === "angle"} label="Angle" onClick={() => setTool("angle")} />
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Taille</span>
              <input
                type="range"
                min={1}
                max={48}
                value={brush}
                aria-label="Taille du pinceau"
                className="h-11 min-w-0 flex-1 accent-brass"
                onChange={(e) => setBrush(Number(e.target.value))}
              />
              <span className="w-8 text-right text-foam">{brush}</span>
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Direction</span>
              <input
                type="range"
                min={0}
                max={359}
                value={selectedMark ? degOf(selectedMark.rest) : 0}
                aria-label="Direction de la tourelle"
                disabled={!selectedMark}
                className="h-11 min-w-0 flex-1 accent-brass disabled:opacity-40"
                onChange={(e) => {
                  if (!selectedMark) return;
                  const rest = (Number(e.target.value) * Math.PI) / 180;
                  patchMark(selectedMark.id, { rest });
                  markRig.current.ang[selectedMark.id] = rest;
                }}
              />
              <span className="w-12 shrink-0 text-right text-foam">{selectedMark ? `${degOf(selectedMark.rest)}°` : "—"}</span>
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Rotation</span>
              <input
                type="range"
                min={5}
                max={180}
                value={selectedMark ? Math.round((selectedMark.half * 180) / Math.PI) : 90}
                aria-label="Amplitude de rotation"
                disabled={!selectedMark}
                className="h-11 min-w-0 flex-1 accent-brass disabled:opacity-40"
                onChange={(e) => {
                  if (!selectedMark) return;
                  patchMark(selectedMark.id, { half: (Number(e.target.value) * Math.PI) / 180 });
                }}
              />
              <span className="w-12 shrink-0 text-right text-foam">
                {selectedMark ? `±${Math.round((selectedMark.half * 180) / Math.PI)}°` : "—"}
              </span>
            </label>
            <p className="text-center text-xs text-mist">
              0° proue · 90° tribord · 180° poupe · 270° bâbord. La rotation est de chaque côté de cette direction. Le relâchement ne valide pas : Confirmer pour découper.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl bg-brass text-abyss disabled:opacity-40"
                disabled={!draftOn}
                onClick={confirmDraft}
              >
                Confirmer
              </button>
              <button
                type="button"
                className="min-h-11 flex-1 rounded-xl border border-foam/15 disabled:opacity-40"
                disabled={!draftOn}
                onClick={() => {
                  draft.current = null;
                  draftCanvas.current = null;
                  paint.current.stroke = [];
                  setDraftOn(false);
                  setNote("Surlignage effacé.");
                }}
              >
                Effacer le tracé
              </button>
            </div>
          </div>
        ) : null}
        {selectedMark ? (
          <div className="mb-3 flex flex-col gap-2">
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Tubes</span>
              <input
                type="range"
                min={1}
                max={selectedMark.kind === "torpedo" ? 12 : 8}
                step={1}
                value={markTubes(selectedMark)}
                aria-label="Nombre de tubes"
                className="h-11 min-w-0 flex-1 accent-brass"
                onChange={(e) => patchMark(selectedMark.id, { tubes: Number(e.target.value) })}
              />
              <span className="w-8 text-right text-foam">{markTubes(selectedMark)}</span>
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Calibre</span>
              <input
                type="number"
                min={0}
                max={800}
                step={1}
                value={markCaliber(selectedMark)}
                aria-label="Calibre en millimètres"
                className="h-11 min-w-0 flex-1 rounded-lg border border-foam/20 bg-ink px-3 text-foam"
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isFinite(n)) return;
                  patchMark(selectedMark.id, { caliber: Math.max(0, Math.min(800, Math.round(n))) });
                }}
              />
              <span className="w-8 text-right text-foam">mm</span>
            </label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
              <span className="w-24 shrink-0">Recharge</span>
              <input
                type="range"
                min={0.05}
                max={8}
                step={0.05}
                value={markCooldown(selectedMark)}
                aria-label="Temps de recharge"
                className="h-11 min-w-0 flex-1 accent-brass"
                onChange={(e) => patchMark(selectedMark.id, { cooldown: Number(e.target.value) })}
              />
              <span className="w-12 shrink-0 text-right text-foam">
                {markCooldown(selectedMark).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} s
              </span>
            </label>
            <p className="text-center text-xs text-mist">
              {selectedMark.kind === "torpedo"
                ? "Une torpille part de chaque tube. Le calibre est en millimètres."
                : "Un obus part de chaque tube. Le calibre est en millimètres."}
            </p>
          </div>
        ) : null}
        {marks.length ? (
          <div className="mb-3 flex flex-col gap-2">
            {marks.map((m, i) => (
              <div key={m.id} className="flex gap-2">
                <button
                  type="button"
                  className={
                    m.id === selected
                      ? "min-h-11 flex-1 rounded-xl bg-brass px-3 text-left text-sm text-abyss"
                      : "min-h-11 flex-1 rounded-xl border border-foam/15 px-3 text-left text-sm"
                  }
                  onClick={() => setSelected(m.id)}
                >
                  {MARK_CHOICES.find((c) => c.id === m.kind)?.label} {i + 1} · {markTubes(m)}×{markCaliber(m)} · {degOf(m.rest)}°
                </button>
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-xl border border-foam/15 px-3 text-sm"
                  onClick={() => {
                    writeMarks(ship.id, (list) => list.filter((x) => x.id !== m.id));
                    if (selected === m.id) setSelected(null);
                    setNote("Tourelle supprimée.");
                  }}
                >
                  Supprimer
                </button>
              </div>
            ))}
            <button
              type="button"
              className="min-h-11 rounded-xl border border-foam/15"
              onClick={() => {
                writeMarks(ship.id, () => []);
                setSelected(null);
                setNote("Tourelles supprimées pour ce navire.");
              }}
            >
              Tout supprimer
            </button>
          </div>
        ) : null}
        <div className="flex gap-2">
          <button type="button" className="min-h-12 flex-1 rounded-xl border border-foam/15" onClick={() => step(-1)}>
            Précédent
          </button>
          <button type="button" className="min-h-12 flex-1 rounded-xl bg-brass text-abyss" onClick={() => step(1)}>
            Suivant
          </button>
        </div>
      </div>
    </div>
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

export function ShipYard({ onClose, onPlayable }: { onClose: () => void; onPlayable: (ship: CustomShip) => void }) {
  const [sheet, setSheet] = useState(true);
  if (sheet) return <SheetYard onClose={onClose} onCatalog={() => setSheet(false)} onPlayable={onPlayable} />;
  return <CatalogYard onClose={onClose} onSheet={() => setSheet(true)} />;
}
