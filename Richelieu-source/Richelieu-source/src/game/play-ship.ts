import type { CustomShip, PlaneRole, ShellType } from "@/game/custom-ships";
import { CLASS_LENGTH } from "@/game/hulls";
import { armorOf } from "@/game/protection";
import type { MarkKind } from "@/game/yard-paint";

/** Canon du navire enregistré, en coordonnées du jeu (proue = −y). */
export interface PlayGun {
  kind: MarkKind;
  /** Catégories cumulées. Une pièce peut être secondaire et DCA. */
  roles: MarkKind[];
  shell: ShellType;
  lx: number;
  ly: number;
  barrels: number;
  /** Centre du secteur, relatif au cap. */
  arc: number;
  half: number;
  /** Direction des tubes au repos, relative au cap. */
  rest: number;
  turn: number;
  range: number;
  cooldown: number;
  damage: number;
  speed: number;
  /** Éventail total, radians. */
  fan: number;
  caliber: number;
  len: number;
  src: string;
  w: number;
  h: number;
  artRest: number;
  pivotX: number;
  pivotY: number;
  underDeck: boolean;
  /** Échelle sprite, pixels du dessin → monde. */
  draw: number;
  /** Bouche des tubes, en pixels du dessin, depuis le centre du sprite. */
  tips: { x: number; y: number }[];
}

export interface PlayCraft {
  roles: PlaneRole[];
  src: string;
  w: number;
  h: number;
  artRest: number;
  /** Position de la catapulte sur la coque, et cap de lancement. */
  lx?: number;
  ly?: number;
  rest?: number;
}

export interface PlayShip {
  id: string;
  name: string;
  year: number;
  hull: string;
  hullW: number;
  hullH: number;
  guns: PlayGun[];
  /** Avions présents sur le navire. Chaque entrée peut cumuler plusieurs rôles. */
  flight: PlayCraft[];
  planes: number;
  speed: number;
  turn: number;
  hp: number;
  /** Longueur visuelle, même échelle que les autres coques. */
  length: number;
  /** Blindage de coque, mm. Jamais nul. */
  plate: number;
  /** Ceinture de citadelle, mm. 0 = pas de ceinture. */
  belt: number;
  /** Cloison anti-torpille, mm. */
  tds: number;
}

export function toPlayShip(ship: CustomShip): PlayShip {
  const hullH = Math.max(1, ship.hullH);
  const known = armorOf(ship.id);
  const length = known?.len ?? CLASS_LENGTH.BB;
  const world = length / hullH;
  const guns: PlayGun[] = [];
  const flight: PlayCraft[] = [];
  for (const m of ship.mounts) {
    const roles = m.kinds?.length ? m.kinds : [m.kind];
    if (roles.includes("catapult")) {
      flight.push({
        roles: m.planes?.length ? m.planes : [m.plane || "fighter"],
        src: m.src,
        w: m.w,
        h: m.h,
        artRest: m.artRest || 0,
        lx: (m.px - ship.hullW / 2) * world,
        ly: (m.py - hullH / 2) * world,
        rest: m.rest || 0,
      });
    }
    if (roles.every((role) => role === "catapult")) continue;
    const sc = world * (m.scale || 1);
    const reach = Math.max(m.w, m.h) * 0.46 * sc;
    const shell = m.shell || (roles.includes("main") ? "ap" : roles.includes("aa") && !roles.some((role) => role === "secondary" || role === "casemate") ? "aa" : "he");
    guns.push({
      kind: m.kind,
      roles,
      shell,
      lx: (m.px - ship.hullW / 2) * world,
      ly: (m.py - hullH / 2) * world,
      barrels: Math.max(1, Math.round(m.tubes || 1)),
      arc: m.sector || 0,
      half: Math.min(Math.PI, ((m.sweep ?? 360) * Math.PI) / 360),
      rest: m.rest || 0,
      turn: Math.max(0.15, ((m.turn || 20) * Math.PI) / 180),
      range: Math.max(40, (m.range || 400) * world),
      cooldown: Math.max(0.05, m.cooldown || 1),
      damage: Math.max(0, m.damage || 0),
      speed: Math.max(40, (m.shotSpeed || 300) * world),
      fan: ((m.dispersion || 0) * Math.PI) / 180,
      caliber: m.caliber || 0,
      len: reach,
      src: m.src,
      w: m.w,
      h: m.h,
      artRest: m.artRest || 0,
      pivotX: m.pivotX || 0,
      pivotY: m.pivotY || 0,
      underDeck: !!m.underDeck,
      draw: sc,
      tips: [],
    });
  }
  return {
    id: ship.id,
    name: ship.name,
    year: ship.year,
    hull: ship.hull,
    hullW: ship.hullW,
    hullH: ship.hullH,
    guns,
    flight,
    planes: flight.length,
    speed: ship.speed || 0,
    turn: ship.turn || 0,
    hp: ship.hp || 0,
    length,
    plate: known?.plate ?? 16,
    belt: known?.belt ?? 0,
    tds: known?.tds ?? 0,
  };
}

const tipCache = new Map<string, { x: number; y: number }[]>();

/** Repère les bouches une fois le dessin chargé, pour que l'obus sorte du tube. */
export function warmMuzzles(ship: PlayShip) {
  if (typeof Image === "undefined") return;
  const pending = new Set<string>();
  for (const gun of ship.guns) {
    const key = `${gun.src}|${gun.artRest.toFixed(3)}|${gun.barrels}`;
    const known = tipCache.get(key);
    if (known) {
      gun.tips = known;
      continue;
    }
    if (pending.has(key)) continue;
    pending.add(key);
    const img = new Image();
    img.onload = () => {
      const tips = barrelTips(img, gun.artRest, gun.barrels);
      tipCache.set(key, tips);
      for (const other of ship.guns) {
        if (other.src === gun.src && other.barrels === gun.barrels && Math.abs(other.artRest - gun.artRest) < 0.02) other.tips = tips;
      }
    };
    img.src = gun.src;
  }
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
