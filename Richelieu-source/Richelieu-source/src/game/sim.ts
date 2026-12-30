import { CLASS_LENGTH, PLAYER_HULL, beamHalf, shipSpec, type HullSpec } from "@/game/hulls";
import { CATALOG, WEAPON_IDS } from "@/game/content";
import { EVOLUTIONS, evoDue, evoPriority, evoRanked, lineLabel, type EvoLine, type EvoShip } from "@/game/evolve";
import { BOSS_GATES, bossUnits, enemyTier, rollWave, spawnPace, SPAWN_GAP, xpNeed as raidXp, type RaidUnit } from "@/game/raid";
import type { PlayGun, PlayShip, PlayCraft } from "@/game/play-ship";
import { armorOf, hitPlate, tdsFactor } from "@/game/protection";
import type { HullClass } from "@/game/ships";
import type {
  Boom,
  Bullet,
  BulletKind,
  Choice,
  Enemy,
  EnemyKind,
  FloatText,
  Gem,
  InputState,
  Mode,
  Particle,
  Pickup,
  Player,
  Ring,
  SinkCause,
  Snap,
  WeaponId,
} from "@/game/types";

/** Longueur visuelle de la coque, proue vers −y. Le Richelieu jouable reste le gabarit BB. */
export const HULL_LEN = PLAYER_HULL.length;
export const HULL_HALF_L = HULL_LEN / 2;
export const HULL_HALF_B = beamHalf(PLAYER_HULL, 0);

export interface Mount {
  lx: number;
  ly: number;
  barrels: number;
  len: number;
  /** Repos, relatif au cap. 0 = proue. */
  arc: number;
  /** Demi-secteur de tir. */
  half: number;
  turn: number;
  main: boolean;
}

/** Tourelles du Richelieu, telles qu'avant les essais de découpe. */
export const MOUNTS: readonly Mount[] = [
  { lx: -1.6, ly: -53, barrels: 4, len: 16, arc: 0, half: 2.35, turn: 0.5, main: true },
  { lx: -2, ly: -26, barrels: 4, len: 15, arc: 0, half: 2.2, turn: 0.46, main: true },
  { lx: -1.2, ly: 64.5, barrels: 3, len: 12, arc: Math.PI, half: 1.15, turn: 0.78, main: false },
  { lx: -9.3, ly: 51.3, barrels: 3, len: 11, arc: 2.25, half: 1.05, turn: 0.82, main: false },
  { lx: 7.4, ly: 51.6, barrels: 3, len: 11, arc: -2.25, half: 1.05, turn: 0.82, main: false },
];

const RIC_S = HULL_LEN / 1024;
export const AA_MOUNTS = (
  [
    [45, 342, 14],
    [126, 342, 14],
    [30, 453, 16],
    [141, 453, 16],
    [33, 600, 16],
    [132, 600, 16],
    [30, 702, 16],
    [135, 702, 16],
  ] as const
).map(([cx, cy, fwd]) => ({
  lx: (cx - 85.5) * RIC_S,
  ly: (cy - 512) * RIC_S,
  len: Math.max(4, fwd * RIC_S),
}));

export interface Game {
  mode: Mode;
  player: Player;
  time: number;
  decor: number;
  level: number;
  xp: number;
  kills: number;
  tally: Record<EnemyKind, number>;
  bestTime: number;
  bestKills: number;
  newRecord: boolean;
  levels: Record<WeaponId, number>;
  choices: Choice[];
  banner: string;
  bannerT: number;
  shake: number;
  muted: boolean;
  zoom: number;
  viewW: number;
  viewH: number;
  enemies: Enemy[];
  bullets: Bullet[];
  gems: Gem[];
  pickups: Pickup[];
  particles: Particle[];
  floats: FloatText[];
  booms: Boom[];
  rings: Ring[];
  foams: Foam[];
  squad: Wing[];
  aswBird: AswBird | null;
  smokes: Smoke[];
  flares: Flare[];
  smokeCd: number;
  smokeLeft: number;
  smokeDrop: number;
  flareCd: number;
  radarSweep: number;
  sfx: string[];
  turretAng: number[];
  turretCd: number[];
  turretFlash: number[];
  aaAng: number[];
  aaCd: number[];
  aaFlash: number[];
  repairCd: number;
  repairLeft: number;
  sealed: boolean;
  breach: boolean;
  cause: SinkCause;
  hintUntil: number;
  spawnAcc: number;
  bossAt: number;
  /** Prochain boss de palier : Graf Spee, Scharnhorst, Bismarck, puis les deux. */
  raidGate: number;
  nextId: number;
  volley: number;
  laserOn: boolean;
  laserRange: number;
  laserWidth: number;
  bunker: number;
  gas: number;
  helm: number;
  asmCd: number;
  torpCd: number;
  /** Navire enregistré. Null = Richelieu d'origine. */
  play: PlayShip | null;
  gunAng: number[];
  gunCd: number[];
  gunFlash: number[];
  gunTube: number[];
  /** Rotation accumulée dans le même sens, radians. */
  turnAccum: number;
  /** Navires enregistrés, pour changer de coque en cours de partie. */
  roster: PlayShip[];
  evoTier: 1 | 2 | 3 | 4;
  line: "" | "DD" | "CL" | "BB" | "CV";
  /** Au niveau 5, le bonus est choisi avant la ligne. */
  pendingLine: boolean;
  /** Canons supplémentaires ramassés en mer. */
  extraGuns: number;
  ava: boolean;
  avb: boolean;
  /** Pourquoi l'évolution ne s'ouvre pas, affiché sur l'écran de niveau. */
  levelNote: string;
}

const KINDS: EnemyKind[] = [
  "sboot",
  "fighter",
  "stuka",
  "bomber",
  "kamikaze",
  "torpeur",
  "skipper",
  "uboot",
  "destroyer",
  "cruiser",
  "boss",
  "mystery",
];

export function fwd(yaw: number) {
  return { x: -Math.sin(yaw), y: -Math.cos(yaw) };
}

export interface Foam {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  max: number;
  len: number;
  pace: number;
  kind: "main" | "narrow" | "bow";
  id: number;
  head: boolean;
}

export interface Wing {
  key: string;
  roles: PlayCraft["roles"];
  src: string;
  w: number;
  h: number;
  artRest: number;
  alive: boolean;
  hp: number;
  maxHp: number;
  respawn: number;
  x: number;
  y: number;
  yaw: number;
  atk: number;
  job: "strike" | "home" | "deck";
  lx: number;
  ly: number;
  rest: number;
  /** Vol rectiligne juste après la catapulte. */
  out: number;
}

export interface AswBird {
  x: number;
  y: number;
  yaw: number;
  drop: number;
}

export interface Smoke {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  /** 0 = le joueur, sinon l'id de l'ennemi qui a posé le nuage. */
  owner: number;
  grow: boolean;
}

export interface Flare {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  life: number;
}

export function rgt(yaw: number) {
  const f = fwd(yaw);
  return { x: -f.y, y: f.x };
}

export function shipLocal(yaw: number, lx: number, ly: number) {
  const f = fwd(yaw);
  const r = rgt(yaw);
  return { x: r.x * lx - f.x * ly, y: r.y * lx - f.y * ly };
}

function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function rank(level: number | undefined, cap: number) {
  const n = level ?? 0;
  return clamp(Number.isFinite(n) ? n : 0, 0, cap);
}

const HARD5 = [0, 0.05, 0.1, 0.15, 0.2, 0.3];
const HARD3 = [0, 0.08, 0.16, 0.26];
const SOFT5 = [0, 0.04, 0.08, 0.12, 0.17, 0.22];
const SOFT3 = [0, 0.08, 0.15, 0.22];
const REP5 = [0, 0.12, 0.22, 0.34, 0.46, 0.58];

function curve(level: number, cap: number, table: number[]) {
  return table[rank(level, cap)] ?? 0;
}

function hardPct(level: number, cap: number) {
  return curve(level, cap, cap >= 5 ? HARD5 : HARD3);
}

function softPct(level: number, cap: number) {
  return curve(level, cap, cap >= 5 ? SOFT5 : SOFT3);
}

function pace(base: number, level: number, cut: number, floor: number) {
  return Math.max(floor, base * (1 - cut * level));
}

function blankLevels(): Record<WeaponId, number> {
  const levels = {} as Record<WeaponId, number>;
  for (const id of WEAPON_IDS) levels[id] = 0;
  return levels;
}

function blankTally(): Record<EnemyKind, number> {
  const tally = {} as Record<EnemyKind, number>;
  for (const id of KINDS) tally[id] = 0;
  return tally;
}

export function cameraZoom(w: number, _h: number, menu: boolean) {
  const phone = w < 760;
  const z = phone ? 0.48 : 0.78;
  return menu ? z * 0.92 : z;
}

export function fmtTime(t: number) {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function hullOutline(steps = 40, spec: HullSpec = PLAYER_HULL) {
  const half = spec.length / 2;
  const right: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const ly = -half + (i / steps) * spec.length;
    right.push({ x: beamHalf(spec, ly), y: ly });
  }
  return right.concat([...right].reverse().map((p) => ({ x: -p.x, y: p.y })));
}

export function hullClearance(px: number, py: number, yaw: number, x: number, y: number, spec: HullSpec = PLAYER_HULL) {
  const f = fwd(yaw);
  const r = rgt(yaw);
  const dx = x - px;
  const dy = y - py;
  const ly = -(dx * f.x + dy * f.y);
  const lx = dx * r.x + dy * r.y;
  const half = spec.length / 2;
  if (ly < -half || ly > half) {
    const end = ly < 0 ? -half : half;
    return Math.hypot(lx, ly - end) - beamHalf(spec, end);
  }
  return Math.abs(lx) - beamHalf(spec, ly);
}

function hullNormal(px: number, py: number, yaw: number, x: number, y: number, spec: HullSpec = PLAYER_HULL) {
  const f = fwd(yaw);
  const r = rgt(yaw);
  const dx = x - px;
  const dy = y - py;
  const ly = -(dx * f.x + dy * f.y);
  const lx = dx * r.x + dy * r.y;
  const half = spec.length / 2;
  let nlx: number;
  let nly: number;
  if (ly <= -half || ly >= half) {
    nlx = 0;
    nly = ly < 0 ? -1 : 1;
  } else {
    const eps = 3;
    const dw = (beamHalf(spec, ly + eps) - beamHalf(spec, ly - eps)) / (2 * eps);
    const side = lx < 0 ? -1 : 1;
    nlx = side;
    nly = -dw;
    const m = Math.hypot(nlx, nly) || 1;
    nlx /= m;
    nly /= m;
  }
  return { x: r.x * nlx - f.x * nly, y: r.y * nlx - f.y * nly };
}

function freshPlayer(): Player {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    yaw: 0,
    speed: 0,
    throttle: 0,
    hp: 140,
    maxHp: 140,
    iframe: 0,
    fires: 0,
    flood: 0,
    bow: 1,
    citadel: 1,
    stern: 1,
    fireBow: 0,
    fireCit: 0,
    fireStern: 0,
    floodBow: 0,
    floodCit: 0,
    floodStern: 0,
    breachBow: false,
    breachCit: false,
    breachStern: false,
  };
}

export function createGame(): Game {
  return {
    mode: "menu",
    player: freshPlayer(),
    time: 0,
    decor: 0,
    level: 0,
    xp: 0,
    kills: 0,
    tally: blankTally(),
    bestTime: 0,
    bestKills: 0,
    newRecord: false,
    levels: blankLevels(),
    choices: [],
    banner: "",
    bannerT: 0,
    shake: 0,
    muted: false,
    zoom: 1,
    viewW: 800,
    viewH: 600,
    enemies: [],
    bullets: [],
    gems: [],
    pickups: [],
    particles: [],
    floats: [],
    booms: [],
    rings: [],
    foams: [],
    squad: [],
    aswBird: null,
    smokes: [],
    flares: [],
    smokeCd: 4,
    smokeLeft: 0,
    smokeDrop: 0,
    flareCd: 1.2,
    radarSweep: 0,
    sfx: [],
    turretAng: MOUNTS.map((m) => m.arc),
    turretCd: MOUNTS.map((_, i) => i * 0.15),
    turretFlash: MOUNTS.map(() => 0),
    aaAng: AA_MOUNTS.map(() => 0),
    aaCd: AA_MOUNTS.map((_, i) => i * 0.07),
    aaFlash: AA_MOUNTS.map(() => 0),
    repairCd: 0,
    repairLeft: 0,
    sealed: false,
    breach: false,
    cause: "",
    hintUntil: 0,
    spawnAcc: 2,
    bossAt: 225,
    raidGate: 0,
    nextId: 1,
    volley: 1,
    laserOn: false,
    laserRange: 0,
    laserWidth: 0,
    bunker: 0,
    gas: 0,
    helm: 0,
    asmCd: 1.2,
    torpCd: 2,
    play: null,
    gunAng: [],
    gunCd: [],
    gunFlash: [],
    gunTube: [],
    turnAccum: 0,
    roster: [],
    evoTier: 1,
    line: "",
    pendingLine: false,
    extraGuns: 0,
    ava: false,
    avb: false,
    levelNote: "",
  };
}

function xpNeed(level: number) {
  return raidXp(level);
}

function maxHpOf(g: Game) {
  const base = g.play && g.play.hp > 0 ? g.play.hp : 140;
  return base * (1 + hardPct(g.levels.hull, 5));
}

export function applyTestLoadout(g: Game, patch: { level?: number; bonuses?: Partial<Record<WeaponId, number>> }) {
  if (patch.level != null) g.level = clamp(Math.round(patch.level), 0, 60);
  if (patch.bonuses) {
    for (const id of WEAPON_IDS) {
      const n = patch.bonuses[id];
      if (n == null) continue;
      g.levels[id] = clamp(Math.round(n), 0, CATALOG[id].max);
    }
  }
  const hp = maxHpOf(g);
  g.player.maxHp = hp;
  g.player.hp = Math.min(hp, Math.max(g.player.hp, hp));
  if (g.mode === "menu") g.player.hp = hp;
}

export function startRun(g: Game) {
  const bestTime = g.bestTime;
  const bestKills = g.bestKills;
  const muted = g.muted;
  const roster = g.roster;
  const play = g.play;
  const fresh = createGame();
  Object.assign(g, fresh);
  g.mode = "play";
  g.bestTime = bestTime;
  g.bestKills = bestKills;
  g.muted = muted;
  g.roster = roster;
  const jurien = roster.find((ship) => ship.id === "jurien-de-la-graviere" || /jurien/i.test(ship.name));
  g.play = jurien ?? play;
  g.evoTier = 1;
  g.line = "";
  if (g.play) {
    g.gunAng = g.play.guns.map((m) => m.rest);
    g.gunCd = g.play.guns.map((_, i) => i * 0.05);
    g.gunFlash = g.play.guns.map(() => 0);
    g.gunTube = g.play.guns.map(() => 0);
  }
  g.player.maxHp = maxHpOf(g);
  g.player.hp = g.player.maxHp;
  g.hintUntil = 7;
  g.banner = shipName(g);
  g.bannerT = 2.2;
}

function shipName(g: Game) {
  if (g.play) return g.play.name;
  return "Aucun navire";
}

function sfx(g: Game, name: string) {
  if (g.sfx.length < 8) g.sfx.push(name);
}

function boom(g: Game, x: number, y: number, scale: number, style: Boom["style"], art?: Boom["art"], caliber = 0) {
  const dur = art === "mag" ? 1.75 : art === "torp" || art === "bomb" || art === "skip" || art === "asw" ? 0.92 : art ? 0.68 : 0.55;
  g.booms.push({ x, y, life: dur, max: dur, scale, style, art, caliber });
  if (g.booms.length > 48) g.booms.shift();
}

function floatText(g: Game, x: number, y: number, text: string, tint: string) {
  g.floats.push({ x, y, vy: -18, life: 0.7, max: 0.7, text, tint });
  if (g.floats.length > 24) g.floats.shift();
}

function spark(g: Game, x: number, y: number, vx: number, vy: number, tint: string) {
  g.particles.push({
    alive: true,
    x,
    y,
    vx,
    vy,
    life: 0.35,
    max: 0.35,
    size: 3,
    kind: "spark",
    tint,
  });
}

export function sonarRange(g: Game) {
  const asm = rank(g.levels.asm, 3);
  if (asm >= 2) return 4000;
  if (asm >= 1) return 2000;
  return 650;
}

export function subVisible(g: Game, e: { x: number; y: number }) {
  if (Math.hypot(e.x - g.player.x, e.y - g.player.y) <= sonarRange(g)) return true;
  if (rank(g.levels.asm, 3) < 3) return false;
  for (const wing of g.squad) {
    if (wing.alive && Math.hypot(e.x - wing.x, e.y - wing.y) <= 1000) return true;
  }
  const bird = g.aswBird;
  return !!bird && Math.hypot(e.x - bird.x, e.y - bird.y) <= 1000;
}

export function radarRange(g: Game) {
  const lv = rank(g.levels.aim, 3);
  if (lv >= 3) return 12000;
  if (lv >= 2) return 8000;
  if (lv >= 1) return 4000;
  return 0;
}

export function radarSeen(g: Game, e: { radarTil: number }) {
  return e.radarTil > g.time;
}

export function smokeRadius(s: Smoke) {
  const age = 1 - Math.max(0, s.life) / Math.max(0.01, s.max);
  return s.grow ? s.r * (1 + 0.5 * age) : s.r;
}

function blockingSmoke(g: Game, owner: number, sub: boolean, x: number, y: number, tx: number, ty: number) {
  if (sub) return null;
  const dx = tx - x;
  const dy = ty - y;
  const len2 = dx * dx + dy * dy || 1;
  let best: Smoke | null = null;
  let bestD = 1e12;
  for (const s of g.smokes) {
    if (s.owner === owner || s.life <= 0) continue;
    const rad = smokeRadius(s);
    const inside = Math.hypot(tx - s.x, ty - s.y) <= rad;
    const t = Math.max(0, Math.min(1, ((s.x - x) * dx + (s.y - y) * dy) / len2));
    const px = x + dx * t;
    const py = y + dy * t;
    const between = t > 0.04 && t < 0.98 && Math.hypot(s.x - px, s.y - py) <= rad;
    if (!inside && !between) continue;
    const score = Math.hypot(s.x - tx, s.y - ty);
    if (score < bestD) {
      bestD = score;
      best = s;
    }
  }
  return best;
}

function smokePoint(g: Game, owner: number, sub: boolean, x: number, y: number, tx: number, ty: number, salt: number) {
  const cloud = blockingSmoke(g, owner, sub, x, y, tx, ty);
  if (!cloud) return null;
  const rad = smokeRadius(cloud);
  const slot = Math.floor(g.time / 0.85);
  const u = Math.abs(Math.sin(cloud.x * 0.013 + cloud.y * 0.017 + salt * 1.7 + slot * 12.9898));
  const v = Math.abs(Math.sin(cloud.x * 0.021 + salt * 4.1 + slot * 78.233));
  const ang = v * Math.PI * 2;
  const rr = Math.sqrt(Math.min(1, u)) * rad;
  return { x: cloud.x + Math.cos(ang) * rr, y: cloud.y + Math.sin(ang) * rr };
}

export function concealedFromPlayer(g: Game, e: Enemy) {
  if (e.air || radarSeen(g, e)) return false;
  return !!blockingSmoke(g, 0, false, g.player.x, g.player.y, e.x, e.y);
}

export function planeCount(g: Game) {
  return g.squad.filter((wing) => wing.alive).length;
}

export function planePose(g: Game, i: number, _n: number, _t: number) {
  const wing = g.squad.filter((item) => item.alive)[i];
  if (wing) return { x: wing.x, y: wing.y, yaw: wing.yaw };
  const orbit = 150;
  const a = g.time * 0.7 + i;
  return { x: g.player.x + Math.cos(a) * orbit, y: g.player.y + Math.sin(a) * orbit * 0.72, yaw: a + Math.PI / 2 };
}

function spawnBullet(
  g: Game,
  o: Partial<Bullet> & { x: number; y: number; vx: number; vy: number; dmg: number; kind: BulletKind },
) {
  const b: Bullet = {
    alive: true,
    x: o.x,
    y: o.y,
    vx: o.vx,
    vy: o.vy,
    r: o.r ?? 3,
    dmg: o.dmg,
    life: o.life ?? 2.4,
    pierce: o.pierce ?? 0,
    splash: o.splash ?? 0,
    asw: o.asw ?? false,
    homing: o.homing ?? 0,
    friendly: o.friendly ?? true,
    main: o.main ?? false,
    aa: o.aa ?? false,
    shell: o.shell,
    caliber: o.caliber ?? 0,
    bounces: o.bounces ?? 0,
    grace: 0,
    flown: 0,
    volley: o.volley ?? 0,
    kind: o.kind,
    h0: o.h0 ?? 0,
    h1: o.h1 ?? (o.kind === "row" ? (o.life ?? 2.4) : 0),
    h2: o.h2 ?? 0,
  };
  g.bullets.push(b);
  if (g.bullets.length > 280) {
    const i = g.bullets.findIndex((x) => !x.alive);
    if (i >= 0) g.bullets.splice(i, 1);
  }
}

function spawnRaid(g: Game, unit: RaidUnit, ang: number, slot: number, waveTier?: number) {
  const ship = unit.air || unit.sub ? null : g.roster.find((item) => item.id === unit.id);
  if (!unit.air && !unit.sub && !ship) return 0;
  const hx = Math.max(240, g.viewW / 2);
  const hy = Math.max(180, g.viewH / 2);
  const c = Math.abs(Math.cos(ang)) || 0.001;
  const s = Math.abs(Math.sin(ang)) || 0.001;
  const edge = Math.min(hx / c, hy / s);
  const gap = unit.tier === 1 ? SPAWN_GAP * 0.35 : SPAWN_GAP;
  const dist = edge + gap;
  const spread = (slot - 1) * 90;
  const px = Math.cos(ang) * dist + Math.cos(ang + Math.PI / 2) * spread;
  const py = Math.sin(ang) * dist + Math.sin(ang + Math.PI / 2) * spread;
  const hp = ship && ship.hp > 0 ? ship.hp : unit.hp;
  const knots = ship && ship.speed > 0 ? ship.speed : unit.speed;
  const speed = unit.air ? unit.speed : knots * (86 / 32);
  const yawRate = unit.air ? (unit.kind === "fighter" ? 2.5 : 1.45) : shipTurn(ship?.turn ?? 0, unit.role);
  const known = armorOf(unit.id);
  const length = known?.len ?? unit.length;
  const fit = ship && ship.length > 0 ? length / ship.length : 1;
  const guns = ship ? ship.guns.map((gun) => ({ ...gun, lx: gun.lx * fit, ly: gun.ly * fit, range: gun.range * fit, draw: gun.draw * fit })) : [];
  const yaw = waveTier === 1 ? Math.atan2(px, py) : Math.atan2(-px, -py);
  const e: Enemy = {
    alive: true,
    id: g.nextId++,
    kind: unit.mark === "boss" ? "boss" : unit.kind,
    x: g.player.x + px,
    y: g.player.y + py,
    vx: 0,
    vy: 0,
    yaw,
    hp,
    maxHp: hp,
    r: unit.air ? 16 : unit.sub ? 14 : length * 0.22,
    speed,
    yawRate,
    dmg: unit.role === "BB" ? 28 : unit.role === "CA" ? 16 : 10,
    xp: unit.xp,
    cd: 0.8 + Math.random() * 0.6,
    age: 0,
    phase: 0,
    seed: Math.random() * 10,
    flash: 0,
    elite: false,
    air: unit.air,
    sub: unit.sub,
    dir: Math.random() < 0.5 ? -1 : 1,
    mainKill: false,
    ringAt: 0,
    fires: 0,
    leak: 0,
    struck: 0,
    raid: unit.id,
    title: unit.name,
    hold: unit.hold,
    tier: unit.air ? (waveTier ?? unit.tier) : unit.tier,
    belt: known?.belt ?? unit.belt,
    plate: known?.plate ?? 16,
    tds: known?.tds ?? 0,
    bossMark: unit.mark === "boss",
    mark: unit.mark,
    sprite: unit.sprite,
    length,
    fit,
    guns,
    gunAng: guns.map((gun) => yaw + gun.rest),
    gunCd: guns.map(() => Math.random() * 0.8),
    gunFlash: guns.map(() => 0),
    smokeCd: 3 + Math.random() * 8,
    smokeLeft: 0,
    smokeDrop: 0,
    radarTil: 0,
  };
  g.enemies.push(e);
  return e.id;
}

function spawnWave(g: Game, units: RaidUnit[], waveTier?: number) {
  if (!units.length) return [];
  const ang = waveTier === 1 ? -Math.PI / 2 + (Math.random() - 0.5) * 0.4 : Math.random() * Math.PI * 2;
  return units.map((unit, index) => spawnRaid(g, unit, ang, index, waveTier)).filter((id) => id > 0);
}

function movePlayer(g: Game, dt: number, input: InputState) {
  const p = g.player;
  g.gas = clamp(-input.my, -1, 1);
  g.helm = clamp(input.mx, -1, 1);
  const helm = softPct(g.levels.helm, 3);
  const spd = softPct(g.levels.speed, 5);
  const sea = HELM[playerClass(g)];
  const yaw = g.play && g.play.turn > 0 ? (g.play.turn * Math.PI) / 180 : sea.yaw;
  const way = 0.28 + 0.72 * Math.min(1, Math.abs(p.speed) / 70);
  const turn = yaw * way * (1 + helm);
  const yaw0 = p.yaw;
  p.yaw -= g.helm * turn * dt;
  const spun = angDiff(p.yaw, yaw0);
  const rudder = Math.abs(g.helm) * 35;
  const hard = rudder > 20;
  if (!hard) {
    const back = Math.min(Math.abs(g.turnAccum), dt * 0.45);
    g.turnAccum -= Math.sign(g.turnAccum || 1) * back;
  } else g.turnAccum = clamp(g.turnAccum + spun, -Math.PI, Math.PI);
  const bend = Math.min(1, Math.abs(g.turnAccum) / (Math.PI / 2));
  const loss = hard ? bend * sea.loss : 0;
  const cruiseBase = g.play && g.play.speed > 0 ? g.play.speed * (86 / 32) : 86;
  const cruise = (g.gas >= 0 ? cruiseBase : cruiseBase * 0.42) * (1 + spd);
  const top = g.gas * cruise * (1 - (g.gas >= 0 ? loss : loss * 0.45));
  const accel = (cruise / (sea.accel * (hard ? 2.4 : 1))) * (1 + spd);
  if (p.speed < top) p.speed = Math.min(top, p.speed + accel * dt);
  else p.speed = Math.max(top, p.speed - accel * 1.35 * dt);
  p.throttle = g.gas;
  const f = fwd(p.yaw);
  p.vx = f.x * p.speed;
  p.vy = f.y * p.speed;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (p.iframe > 0) p.iframe -= dt;
  if (Math.abs(g.gas) > 0.2 || Math.abs(g.helm) > 0.2) g.hintUntil = 0;
}

const HELM: Record<HullClass, { loss: number; accel: number; yaw: number }> = {
  BB: { loss: 0.5, accel: 15, yaw: 0.1 },
  CV: { loss: 0.5, accel: 15, yaw: 0.1 },
  CA: { loss: 0.35, accel: 10, yaw: 0.16 },
  CL: { loss: 0.25, accel: 7, yaw: 0.26 },
  DD: { loss: 0.15, accel: 5, yaw: 0.4 },
};

function shipTurn(deg: number, role: string) {
  if (deg > 0) return (deg * Math.PI) / 180;
  const hull: HullClass = role === "DD" || role === "SS" ? "DD" : role === "CL" ? "CL" : role === "CA" ? "CA" : role === "CV" ? "CV" : "BB";
  return HELM[hull].yaw;
}

function playerClass(g: Game): HullClass {
  return armorOf(g.play?.id ?? "")?.hull ?? "BB";
}

function playLen(g: Game) {
  return g.play?.length || HULL_LEN;
}

function playerSpec(g: Game): HullSpec {
  const id = g.play?.id ?? "richelieu";
  const known = armorOf(id);
  const base = shipSpec(known?.hull ?? "BB", id);
  return { ...base, length: playLen(g) };
}

type ZoneName = "bow" | "citadel" | "stern";

const ZONE_SHARE: Record<ZoneName, number> = { bow: 0.3, citadel: 0.4, stern: 0.3 };

function zoneOf(ly: number, len = HULL_LEN): ZoneName {
  const edge = len * 0.18;
  if (ly < -edge) return "bow";
  if (ly > edge) return "stern";
  return "citadel";
}

function zoneFire(p: Player, zone: ZoneName) {
  return zone === "bow" ? p.fireBow : zone === "citadel" ? p.fireCit : p.fireStern;
}

function setZoneFire(p: Player, zone: ZoneName, value: number) {
  if (zone === "bow") p.fireBow = value;
  else if (zone === "citadel") p.fireCit = value;
  else p.fireStern = value;
}

function zoneFlood(p: Player, zone: ZoneName) {
  return zone === "bow" ? p.floodBow : zone === "citadel" ? p.floodCit : p.floodStern;
}

function setZoneFlood(p: Player, zone: ZoneName, value: number) {
  if (zone === "bow") p.floodBow = value;
  else if (zone === "citadel") p.floodCit = value;
  else p.floodStern = value;
}

function zoneBreach(p: Player, zone: ZoneName) {
  return zone === "bow" ? p.breachBow : zone === "citadel" ? p.breachCit : p.breachStern;
}

function setZoneBreach(p: Player, zone: ZoneName, value: boolean) {
  if (zone === "bow") p.breachBow = value;
  else if (zone === "citadel") p.breachCit = value;
  else p.breachStern = value;
}

function syncAvaries(p: Player) {
  p.fires = (p.fireBow > 0 ? 1 : 0) + (p.fireCit > 0 ? 1 : 0) + (p.fireStern > 0 ? 1 : 0);
  p.flood = p.floodBow * ZONE_SHARE.bow + p.floodCit * ZONE_SHARE.citadel + p.floodStern * ZONE_SHARE.stern;
}

function hpCap(p: Player) {
  return p.maxHp * (1 - p.flood);
}

function addFlood(g: Game, zone: ZoneName, delta: number) {
  if (g.mode !== "play" || delta === 0) return;
  const p = g.player;
  const prev = zoneFlood(p, zone);
  const next = clamp(prev + delta, 0, 1);
  if (next === prev) return;
  setZoneFlood(p, zone, next);
  p.hp = Math.min(p.maxHp, p.hp - (next - prev) * ZONE_SHARE[zone] * p.maxHp);
  syncAvaries(p);
  if (p.floodBow >= 0.9 && p.floodCit >= 0.9 && p.floodStern >= 0.9) {
    g.cause = "flood";
    sink(g);
    return;
  }
  if (p.hp <= 0) {
    g.cause = "flood";
    sink(g);
  }
}

function tryIgnite(g: Game, zone: ZoneName) {
  const proof = hardPct(g.levels.fireproof, 3);
  if (Math.random() <= 0.05 + proof) return;
  if (zoneFire(g.player, zone) > 0) return;
  setZoneFire(g.player, zone, Math.max(8, 30 * (1 - proof)));
  syncAvaries(g.player);
}

function hurtPlayer(g: Game, dmg: number, cause: SinkCause, opt?: { fire?: boolean; flood?: boolean | number; ly?: number }) {
  if (g.mode !== "play" || dmg <= 0) return;
  const p = g.player;
  const unsink = hardPct(g.levels.unsink, 3);
  let hit = dmg;
  if (enemyTier(g.time) <= 1) hit /= 3;
  if (opt?.flood) hit *= 1 - (0.05 + unsink);
  const zone = zoneOf(opt?.ly ?? 0, playLen(g));
  const before = p[zone];
  const pool = Math.max(1, ZONE_SHARE[zone] * p.maxHp);
  p[zone] = Math.max(0, before - hit / pool);
  p.hp -= hit * (0.1 + 0.9 * before);
  p.iframe = 0.18;
  g.shake = Math.min(1, g.shake + 0.35);
  sfx(g, "hurt");
  if (opt?.fire) tryIgnite(g, zone);
  if (p.hp <= 0) {
    g.cause = cause === "flood" ? "flood" : "hull";
    sink(g);
    return;
  }
  if (opt?.flood) {
    setZoneBreach(p, zone, true);
    const add = (typeof opt.flood === "number" ? opt.flood : 0.3) * (1 - (0.05 + unsink));
    addFlood(g, zone, add);
  }
}

function sink(g: Game) {
  if (g.mode === "dead") return;
  g.mode = "dead";
  g.player.hp = 0;
  sfx(g, "die");
  if (g.cause === "flood") boom(g, g.player.x, g.player.y, 1.15, "water", "torp");
  else boom(g, g.player.x, g.player.y, 1, "ship", "mag");
  g.newRecord = g.time > g.bestTime || g.kills > g.bestKills;
}

export function damageControl(g: Game) {
  if (g.mode !== "play" || g.repairCd > 0) return;
  const p = g.player;
  const rep = hardPct(g.levels.repair, 3);
  g.repairCd = 30 * (1 - rep);
  g.repairLeft = 1.4;
  const heal = p.maxHp * (0.08 * (1 + rep));
  for (const zone of ["bow", "citadel", "stern"] as const) {
    setZoneFire(p, zone, 0);
    setZoneBreach(p, zone, false);
    addFlood(g, zone, -zoneFlood(p, zone) * 0.5);
    if (g.mode !== "play") return;
    const pool = Math.max(1, ZONE_SHARE[zone] * p.maxHp);
    p[zone] = Math.min(1, p[zone] + (heal * 2) / pool);
  }
  syncAvaries(p);
  p.hp = Math.min(hpCap(p), p.hp + heal);
  g.sealed = true;
  g.breach = p.bow < 0.2 || p.citadel < 0.2 || p.stern < 0.2;
  sfx(g, "pickup");
}

function tickAvaries(g: Game, dt: number) {
  if (g.mode !== "play") return;
  const p = g.player;
  const unsink = hardPct(g.levels.unsink, 3);
  const regen = hardPct(g.levels.regen, 3);
  const wet = 1 - (0.05 + unsink);
  let burning = 0;
  for (const zone of ["bow", "citadel", "stern"] as const) {
    const left = zoneFire(p, zone);
    if (left <= 0) continue;
    burning += 1;
    setZoneFire(p, zone, Math.max(0, left - dt));
    p.hp -= p.maxHp * 0.005 * dt;
    const pool = Math.max(1, ZONE_SHARE[zone] * p.maxHp);
    p[zone] = Math.max(0, p[zone] - (p.maxHp * 0.02 * dt) / pool);
    if (Math.random() < dt * 0.7) sfx(g, "alarm");
  }
  if (p.hp <= 0) {
    g.cause = "hull";
    sink(g);
    return;
  }
  const zoneRegen = 0.02 * (1 + regen) * dt;
  for (const zone of ["bow", "citadel", "stern"] as const) {
    if (zoneFire(p, zone) > 0) continue;
    p[zone] = Math.min(1, p[zone] + zoneRegen);
  }
  syncAvaries(p);
  if (burning <= 0 && p.hp > 0) p.hp = Math.min(hpCap(p), p.hp + p.maxHp * 0.02 * (1 + regen) * dt);
  for (const zone of ["bow", "citadel", "stern"] as const) {
    const open = zoneBreach(p, zone) || p[zone] < 0.2;
    if (open) addFlood(g, zone, 0.013 * wet * dt);
    else if (zoneFlood(p, zone) > 0) addFlood(g, zone, -0.01 * (1 + unsink) * dt);
    if (g.mode !== "play") return;
  }
  syncAvaries(p);
  g.breach = p.breachBow || p.breachCit || p.breachStern || p.bow < 0.2 || p.citadel < 0.2 || p.stern < 0.2;
  g.sealed = !(p.breachBow || p.breachCit || p.breachStern);
  if (g.repairLeft > 0) g.repairLeft -= dt;
  if (g.repairCd > 0) g.repairCd -= dt;
}

function beltOf(e: Enemy) {
  if (e.air) return 6;
  if (e.sub) return 0;
  return e.belt;
}

function shellOf(b: Bullet): "ap" | "he" | "aa" | "" {
  if (b.shell) return b.shell;
  if (b.aa || b.kind === "pellet") return "aa";
  if (b.kind === "flak" || b.kind === "enemy") return "he";
  if (b.kind === "shell") return "ap";
  return "";
}

/** Angle sur la plaque : 90° de face, 0° en rasance. */
function impactDeg(b: Bullet, nx: number, ny: number) {
  const speed = Math.hypot(b.vx, b.vy) || 1;
  const dot = Math.abs((b.vx * nx + b.vy * ny) / speed);
  return (Math.asin(clamp(dot, 0, 1)) * 180) / Math.PI;
}

/** Millimètres encore percés. L'AP vaut son calibre de face, l'HE ~32 %, la DCA ~8 %. */
function penLeft(g: Game, b: Bullet, angleDeg: number) {
  const kind = shellOf(b);
  const type = kind === "he" ? 0.32 : kind === "aa" ? 0.08 : 1;
  const skill = b.friendly ? 1 + hardPct(g.levels.pen, 3) : 1;
  const range = Math.max(0.82, Math.exp(-b.flown / 2000));
  const face = Math.sin((clamp(angleDeg, 0, 90) * Math.PI) / 180);
  return b.caliber * type * skill * range * face * face;
}

function armorOutcome(g: Game, b: Bullet, _e: Enemy, nx: number, ny: number, plate?: number) {
  if (_e.air || b.caliber <= 0 || b.kind === "bomb" || b.kind === "torp" || b.kind === "etorp" || b.asw) return "pen" as const;
  const belt = plate ?? beltOf(_e);
  if (belt <= 0) return "pen" as const;
  const angle = impactDeg(b, nx, ny);
  const ratio = belt / Math.max(20, b.caliber);
  const graze = 10 + 16 * Math.min(1.4, ratio);
  if (angle < graze) return "bounce" as const;
  if (penLeft(g, b, angle) >= belt) return "pen" as const;
  return "burst" as const;
}

/** AP : tout ou rien. HE : proche de l'AP s'il perce, sinon dégâts réduits et incendie. */
function shellPay(b: Bullet, outcome: "pen" | "bounce" | "burst") {
  const kind = shellOf(b) || "ap";
  if (outcome === "bounce") return { dmg: 0, fire: false };
  if (outcome === "pen") {
    if (kind === "he") return { dmg: b.dmg * 0.9, fire: true };
    if (kind === "aa") return { dmg: b.dmg * 0.35, fire: false };
    return { dmg: b.dmg, fire: false };
  }
  if (kind === "he") return { dmg: b.dmg * 0.3, fire: true };
  if (kind === "aa") return { dmg: b.dmg * 0.12, fire: false };
  return { dmg: 0, fire: false };
}

function aswReach(b: Bullet) {
  return Math.max(64, b.splash || 0);
}

function burstAsw(g: Game, b: Bullet) {
  const rad = aswReach(b);
  boom(g, b.x, b.y, 1.55, "water", "asw");
  for (const e of g.enemies) {
    if (!e.alive || !e.sub) continue;
    const reach = rad + e.length * 0.32;
    const d = Math.hypot(e.x - b.x, e.y - b.y);
    if (d > reach) continue;
    const fall = 1 - d / reach;
    e.hp -= b.dmg * (0.9 + 0.1 * fall);
    e.flash = 0.1;
    if (e.hp <= 0) killEnemy(g, e);
  }
  b.alive = false;
}

function aaRadius(b: Bullet) {
  if (b.splash > 0) return b.splash;
  return b.caliber >= 60 ? 40 : 22;
}

function aaNear(g: Game, b: Bullet) {
  const rad = aaRadius(b);
  if (b.friendly) {
    for (const e of g.enemies) {
      if (!e.alive || !e.air) continue;
      if (Math.hypot(e.x - b.x, e.y - b.y) <= rad + 8) return true;
    }
    return false;
  }
  for (const wing of g.squad) {
    if (wing.alive && Math.hypot(wing.x - b.x, wing.y - b.y) <= rad + 8) return true;
  }
  return false;
}

/** La DCA éclate en zone : plein dégâts sur les avions, presque rien sur les coques. */
function burstAa(g: Game, b: Bullet) {
  const rad = aaRadius(b);
  const heavy = b.caliber >= 60;
  boom(g, b.x, b.y, heavy ? 0.95 : 0.4, "flak", "aa", b.caliber);
  if (b.friendly) {
    for (const e of g.enemies) {
      if (!e.alive || e.sub) continue;
      const reach = rad + (e.air ? 8 : 0);
      const d = Math.hypot(e.x - b.x, e.y - b.y);
      if (d > reach) continue;
      const fall = 1 - d / reach;
      const hit = e.air ? b.dmg * (0.65 + 0.35 * fall) : b.dmg * 0.08 * fall;
      e.hp -= hit;
      e.flash = 0.06;
      if (e.hp <= 0) killEnemy(g, e);
    }
  } else {
    for (const wing of g.squad) {
      if (!wing.alive) continue;
      const d = Math.hypot(wing.x - b.x, wing.y - b.y);
      if (d > rad) continue;
      hurtWing(g, wing, b.dmg * (0.65 + 0.35 * (1 - d / rad)));
    }
  }
  b.alive = false;
}

function killEnemy(g: Game, e: Enemy) {
  if (!e.alive) return;
  e.alive = false;
  g.kills += 1;
  g.tally[e.kind] += 1;
  g.xp += e.xp;
  if (e.air) boom(g, e.x, e.y, 0.45, "air");
  else boom(g, e.x, e.y, Math.max(72, e.length || 150) / 220, "ship", "mag");
  sfx(g, "exp");
  floatText(g, e.x, e.y - 16, `+${e.xp}`, "#f2d39a");
  if (!e.air && (e.kind === "destroyer" || e.kind === "cruiser" || e.kind === "boss" || e.kind === "mystery") && Math.random() < 0.22) {
    g.extraGuns += 1;
    floatText(g, e.x, e.y - 16, `Canon ${g.extraGuns}`, "#f2d39a");
    sfx(g, "pickup");
  }
  if (g.xp >= xpNeed(g.level)) {
    g.xp -= xpNeed(g.level);
    g.level += 1;
    if (!g.line && g.evoTier === 1 && g.level >= 5) {
      g.pendingLine = true;
      g.choices = rollChoices(g);
      g.mode = "level";
    } else if (g.line && evoDue(g) && g.evoTier > 1) {
      const next = pickEvo(g);
      if (next) applyEvolution(g, next);
      else g.evoTier = Math.min(4, g.evoTier + 1) as 1 | 2 | 3 | 4;
    } else {
      g.choices = rollChoices(g);
      g.mode = "level";
    }
    sfx(g, "level");
  }
}

function normName(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function rosterShip(g: Game, ship: EvoShip) {
  const want = normName(ship.name);
  return g.roster.find((item) => item.id === ship.id || normName(item.name) === want || normName(item.id) === normName(ship.id));
}

function pickEvo(g: Game, line: EvoLine = g.line as EvoLine): EvoShip | null {
  if (!line) return null;
  const forced = evoPriority(g, line);
  if (forced && rosterShip(g, forced)) return forced;
  for (const ship of evoRanked(g, line)) {
    if (rosterShip(g, ship)) return ship;
  }
  return null;
}

function lineChoices(g: Game): Choice[] {
  const lines: EvoLine[] = ["DD", "CL", "BB"];
  return lines.map((line) => {
    const ship = pickEvo(g, line);
    const play = ship ? rosterShip(g, ship) : undefined;
    const choice: Choice = {
      id: "heal",
      evolve: play?.id ?? ship?.id ?? "",
      name: lineLabel(line),
      blurb: ship?.name ?? "Aucun navire",
      tag: "Ligne",
    };
    return choice;
  });
}

function applyEvolution(g: Game, def: EvoShip) {
  if (def.tier < g.evoTier) return;
  if (def.tier === g.evoTier && g.play && !/jurien/i.test(g.play.id) && !/jurien/i.test(g.play.name)) return;
  const play = rosterShip(g, def);
  if (!play) return;
  mountShip(g, play);
  g.evoTier = def.tier;
  g.line = def.line;
  g.banner = play.name;
  g.bannerT = 2.6;
}

function rollChoices(g: Game): Choice[] {
  g.levelNote = "";
  const cv = playerClass(g) === "CV";
  const torpOk = g.evoTier <= 1 || !!g.play?.guns.some((m) => gunRoles(m).includes("torpedo"));
  const cvOnly = new Set<WeaponId>(["powFight", "powBomb", "powSkip", "powTPlane", "planeRep"]);
  const torpOnly = new Set<WeaponId>(["tguide", "tfast", "theavy"]);
  const allowed = WEAPON_IDS.filter((id) => {
    if (cvOnly.has(id) && !cv) return false;
    if (torpOnly.has(id) && !torpOk) return false;
    if (id === "smoke" && playerClass(g) !== "DD") return false;
    return true;
  });
  const open = allowed.filter((id) => g.levels[id] < CATALOG[id].max);
  const pool = open.length ? open : allowed;
  const picks: WeaponId[] = [];
  const bag = [...pool];
  while (picks.length < 3 && bag.length) {
    const i = Math.floor(Math.random() * bag.length);
    picks.push(bag.splice(i, 1)[0]);
  }
  const choices: Choice[] = picks.map((id) => {
    const next = Math.min(CATALOG[id].max, g.levels[id] + 1);
    return {
      id,
      name: CATALOG[id].name,
      blurb: CATALOG[id].line(next),
      tag: `+${next}/${CATALOG[id].max}`,
    };
  });
  if (cv && g.levels.wings > 0 && choices.length) {
    const air: Choice[] = [];
    if (!g.avb) {
      air.push({
        id: "avb",
        name: "Bombardiers et torpilleurs",
        blurb: "Les avions de bombardement et les torpilleurs frappent plus fort. Ouvre le Joffre.",
        tag: "AVB",
      });
    }
    if (!g.ava) {
      air.push({
        id: "ava",
        name: "Chasseurs et ricochets",
        blurb: "Les chasseurs et les bombardiers à ricochet frappent plus fort. Ouvre le Painlevé.",
        tag: "AVA",
      });
    }
    if (air.length && Math.random() < 0.55) choices[choices.length - 1] = air[Math.floor(Math.random() * air.length)];
  }
  return choices;
}

function mountShip(g: Game, play: PlayShip) {
  const ratio = g.player.maxHp > 0 ? g.player.hp / g.player.maxHp : 1;
  g.play = play;
  g.gunAng = play.guns.map((m) => m.rest);
  g.gunCd = play.guns.map(() => 0.2);
  g.gunFlash = play.guns.map(() => 0);
  g.gunTube = play.guns.map(() => 0);
  g.player.maxHp = maxHpOf(g);
  g.player.hp = Math.max(1, Math.min(g.player.maxHp, g.player.maxHp * ratio));
  g.squad = [];
}

export function choose(g: Game, index: number) {
  const c = g.choices[index];
  if (!c || g.mode !== "level") return;
  const follow = !c.evolve && g.pendingLine;
  if (c.evolve) {
    const def = EVOLUTIONS.find((ship) => ship.id === c.evolve || rosterShip(g, ship)?.id === c.evolve);
    if (def) applyEvolution(g, def);
  } else if (c.id === "ava") {
    g.ava = true;
    g.banner = "Chasseurs";
    g.bannerT = 1.6;
  } else if (c.id === "avb") {
    g.avb = true;
    g.banner = "Bombardiers";
    g.bannerT = 1.6;
  } else if (c.id !== "heal") {
    const id = c.id;
    g.levels[id] = Math.min(CATALOG[id].max, g.levels[id] + 1);
  } else {
    g.player.hp = Math.min(hpCap(g.player), g.player.hp + 40);
  }
  g.player.maxHp = maxHpOf(g);
  if (follow) {
    g.pendingLine = false;
    g.choices = lineChoices(g);
    g.mode = "level";
    return;
  }
  g.choices = [];
  g.mode = "play";
  if (!c.evolve && c.id !== "ava" && c.id !== "avb") {
    g.banner = shipName(g);
    g.bannerT = 1.6;
  }
}

/** Vitesse du tube plus inertie du lanceur. Vers l'arrière, la vitesse ne descend pas sous celle du tube. */
function carriedShot(ux: number, uy: number, muzzle: number, svx: number, svy: number) {
  const shot = Math.max(1, muzzle);
  let vx = ux * shot + svx;
  let vy = uy * shot + svy;
  const along = ux * vx + uy * vy;
  if (along < shot) {
    vx += ux * (shot - along);
    vy += uy * (shot - along);
  }
  return { x: vx, y: vy };
}

/** Direction du tube pour que la trajectoire réelle, inertie comprise, vise ce point. */
function barrelToward(dx: number, dy: number, muzzle: number, svx: number, svy: number) {
  const dist = Math.hypot(dx, dy) || 1;
  const gx = dx / dist;
  const gy = dy / dist;
  const shot = Math.max(1, muzzle);
  let ux = gx;
  let uy = gy;
  for (let i = 0; i < 6; i++) {
    const v = carriedShot(ux, uy, shot, svx, svy);
    const sp = Math.hypot(v.x, v.y) || shot;
    const mx = gx * sp - svx;
    const my = gy * sp - svy;
    const mag = Math.hypot(mx, my) || 1;
    ux = mx / mag;
    uy = my / mag;
    if (ux * svx + uy * svy < 0) {
      const again = carriedShot(ux, uy, shot, svx, svy);
      const vl = Math.hypot(again.x, again.y) || 1;
      ux += (gx - again.x / vl) * 0.8;
      uy += (gy - again.y / vl) * 0.8;
      const norm = Math.hypot(ux, uy) || 1;
      ux /= norm;
      uy /= norm;
    }
  }
  return { x: ux, y: uy };
}

function aimBearing(dx: number, dy: number, shot: number, svx: number, svy: number) {
  const barrel = barrelToward(dx, dy, shot, svx, svy);
  return Math.atan2(-barrel.x, -barrel.y);
}

function leadPoint(e: { x: number; y: number; vx: number; vy: number }, x: number, y: number, shot: number, svx = 0, svy = 0) {
  const muzzle = Math.max(40, shot);
  let t = Math.hypot(e.x - x, e.y - y) / muzzle;
  for (let i = 0; i < 6; i++) {
    const px = e.x + e.vx * t;
    const py = e.y + e.vy * t;
    const dx = px - x;
    const dy = py - y;
    const dist = Math.hypot(dx, dy) || 1;
    const barrel = barrelToward(dx, dy, muzzle, svx, svy);
    const v = carriedShot(barrel.x, barrel.y, muzzle, svx, svy);
    const closing = (v.x * dx + v.y * dy) / dist;
    t = dist / Math.max(20, closing);
  }
  if (!(t > 0) || t > 14) t = Math.hypot(e.x - x, e.y - y) / muzzle;
  return { x: e.x + e.vx * t, y: e.y + e.vy * t };
}

function aimRoll(gun: number, time: number) {
  const slot = Math.floor(time / 0.9);
  const u = Math.sin(gun * 12.9898 + slot * 78.233) * 43758.5453;
  const v = Math.sin(gun * 4.317 + slot * 39.425 + 2.1) * 24634.634;
  return { along: (u - Math.floor(u)) * 2 - 1, side: (v - Math.floor(v)) * 2 - 1 };
}

/** Visée propre à chaque canon, le long de la coque. Le bonus Précision resserre jusqu'au coup sûr. */
function hullAim(g: Game, e: Enemy, x: number, y: number, shot: number, gun: number, svx = 0, svy = 0, smoke = true) {
  if (smoke && !e.air && !radarSeen(g, e)) {
    const blind = smokePoint(g, 0, false, x, y, e.x, e.y, gun);
    if (blind) return blind;
  }
  const lead = leadPoint(e, x, y, shot, svx, svy);
  if (e.air) return lead;
  const eased = { x: e.x + (lead.x - e.x) * 0.82, y: e.y + (lead.y - e.y) * 0.82 };
  const len = Math.max(48, e.length || e.r * 4);
  const sharp = rank(g.levels.aim, 3) / 3;
  const nose = fwd(e.yaw);
  const roll = aimRoll(gun, g.time);
  const reach = len * (0.72 - 0.5 * sharp);
  const lateral = len * 0.14 * (1 - sharp);
  return {
    x: eased.x + nose.x * roll.along * reach - nose.y * roll.side * lateral,
    y: eased.y + nose.y * roll.along * reach + nose.x * roll.side * lateral,
  };
}

function hullClosest(e: Enemy, x: number, y: number) {
  if (e.air || !e.length) {
    const d = Math.hypot(x - e.x, y - e.y);
    const n = d || 1;
    return { d, nx: (x - e.x) / n, ny: (y - e.y) / n, limit: e.r, t: 0.5 };
  }
  const nose = fwd(e.yaw);
  const half = e.length * 0.46;
  const ax = e.x - nose.x * half;
  const ay = e.y - nose.y * half;
  const bx = e.x + nose.x * half;
  const by = e.y + nose.y * half;
  const abx = bx - ax;
  const aby = by - ay;
  const ab2 = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / ab2));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const d = Math.hypot(x - cx, y - cy);
  const n = d || 1;
  return { d, nx: (x - cx) / n, ny: (y - cy) / n, limit: Math.max(16, e.length * 0.13), t };
}

function threat(e: Enemy, guns: "main" | "sec" | "aa") {
  let s = 1000 / (40 + Math.hypot(e.vx, e.vy));
  s += e.maxHp * (guns === "main" ? 0.04 : 0.01);
  if (e.kind === "boss") s += guns === "main" ? 80 : 10;
  if (e.kind === "cruiser" || e.kind === "mystery") s += guns === "main" ? 40 : 8;
  if (e.air) s += guns === "aa" ? 120 : guns === "sec" ? 30 : -40;
  if (e.kind === "kamikaze" || e.kind === "sboot") s += guns === "main" ? 10 : 90;
  if (e.sub && guns !== "main") s -= 30;
  return s;
}

function gunRoles(m: PlayGun) {
  return m.roles?.length ? m.roles : [m.kind];
}

type GunFocus = "main" | "sec" | "aa" | "torp";

const ARC_SLACK = (20 * Math.PI) / 180;
const SNAP_AIM = (15 * Math.PI) / 180;

function sectorOutside(yaw: number, arc: number, half: number, aim: number) {
  if (half >= Math.PI - 0.001) return 0;
  return Math.max(0, Math.abs(angDiff(aim, yaw + arc)) - half);
}

function shipPower(e: Enemy) {
  let score = e.maxHp;
  if (e.kind === "boss") score += 5000;
  else if (e.kind === "cruiser") score += 600;
  return score;
}

function shotSpeedOf(g: Game, m: PlayGun) {
  return m.speed * (1 + softPct(g.levels.aim, 3));
}

function reachOf(g: Game, m: PlayGun, mode: GunFocus) {
  let range = m.range * (1 + softPct(g.levels.aim, 3));
  if (mode === "aa") range *= 1 + softPct(g.levels.aa, 5);
  return range;
}

function focusMode(m: PlayGun, near: { air: boolean; d: number }[]): GunFocus | null {
  const roles = gunRoles(m);
  if (roles.every((role) => role === "catapult")) return null;
  const main = roles.includes("main");
  const sec = roles.includes("secondary") || roles.includes("casemate");
  const aa = roles.includes("aa");
  const torp = roles.includes("torpedo");
  const shipNear = (frac: number) => near.some((c) => !c.air && c.d <= m.range * frac);
  const planeNear = (frac: number) => near.some((c) => c.air && c.d <= m.range * frac);
  if (torp && !main && !sec && !aa) return "torp";
  if (main && sec && aa) {
    if (shipNear(1 / 3)) return "sec";
    if (planeNear(1 / 3)) return "aa";
    return "main";
  }
  if (main && sec) return shipNear(1 / 3) ? "sec" : "main";
  if (main && aa) return !shipNear(1 / 3) && planeNear(1 / 3) ? "aa" : "main";
  if (sec && aa) return planeNear(m.shell === "aa" ? 2 / 3 : 1 / 3) ? "aa" : "sec";
  if (main) return "main";
  if (sec) return "sec";
  if (aa) return "aa";
  if (torp) return "torp";
  return null;
}

interface AimCand {
  e: Enemy;
  d: number;
  aim: number;
  gap: number;
  off: number;
  power: number;
}

function aimList(g: Game, m: PlayGun, ox: number, oy: number, gunAng: number, mode: GunFocus): AimCand[] {
  const speed = shotSpeedOf(g, m);
  const range = reachOf(g, m, mode);
  const out: AimCand[] = [];
  for (const e of g.enemies) {
    if (!e.alive || (e.sub && !radarSeen(g, e))) continue;
    if (e.sub && mode === "torp" && rank(g.levels.aim, 3) < 2) continue;
    if (mode === "aa" ? !e.air : e.air) continue;
    const d = Math.hypot(e.x - ox, e.y - oy);
    if (d > range) continue;
    const lead = leadPoint(e, ox, oy, speed);
    const aim = bearingOf(ox, oy, lead.x, lead.y);
    out.push({
      e,
      d,
      aim,
      gap: sectorOutside(g.player.yaw, m.arc, m.half, aim),
      off: Math.abs(angDiff(aim, gunAng)),
      power: shipPower(e),
    });
  }
  return out;
}

function pickPlayTarget(g: Game, m: PlayGun, ox: number, oy: number, gunAng: number, claimed: Set<number>) {
  const roles = gunRoles(m);
  if (roles.every((role) => role === "catapult")) return { target: null as Enemy | null, mode: null as GunFocus | null };
  const near = g.enemies
    .filter((e) => e.alive && (!e.sub || radarSeen(g, e)))
    .map((e) => ({ air: e.air, d: Math.hypot(e.x - ox, e.y - oy) }));
  const mode = focusMode(m, near);
  if (!mode) return { target: null, mode };
  const pool = aimList(g, m, ox, oy, gunAng, mode);
  if (!pool.length) return { target: null, mode };
  if (mode === "torp") {
    const best = Math.max(...pool.map((c) => c.power));
    const top = pool.filter((c) => c.power >= best - 1);
    top.sort((a, b) => a.d - b.d);
    return { target: top[0].e, mode };
  }
  if (mode === "aa") {
    const inArc = pool.filter((c) => c.gap <= 0.02);
    const open = inArc.filter((c) => !claimed.has(c.e.id));
    const list = (open.length ? open : inArc).sort((a, b) => a.d - b.d);
    return { target: list[0]?.e ?? null, mode };
  }
  const snap = pool
    .filter((c) => c.d <= m.range / 3 && c.off <= SNAP_AIM && c.gap <= ARC_SLACK)
    .sort((a, b) => a.d - b.d);
  if (snap.length) return { target: snap[0].e, mode };
  const ranked = pool.slice().sort((a, b) => (mode === "main" ? b.power - a.power || a.d - b.d : a.d - b.d || b.power - a.power));
  const open = ranked.filter((c) => !claimed.has(c.e.id));
  const order = open.length ? open : ranked;
  const top = order[0];
  const choice = top.gap <= ARC_SLACK ? top : order.find((c) => c.gap <= 0.02) ?? ranked.find((c) => c.gap <= 0.02);
  return { target: choice?.e ?? null, mode };
}

function engages(guns: "main" | "sec" | "aa", e: Enemy) {
  if (e.sub) return false;
  if (e.air) return guns === "aa";
  return true;
}

function pickTarget(g: Game, x: number, y: number, range: number, guns: "main" | "sec" | "aa", allowSub = false) {
  let best: Enemy | null = null;
  let score = -1e9;
  for (const e of g.enemies) {
    if (!e.alive || !engages(guns, e)) {
      if (!(allowSub && e.alive && e.sub && radarSeen(g, e) && guns !== "aa")) continue;
    }
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > range) continue;
    const s = threat(e, guns) - d * 0.15;
    if (s > score) {
      score = s;
      best = e;
    }
  }
  return best;
}

function bearingOf(x: number, y: number, tx: number, ty: number) {
  return Math.atan2(-(tx - x), -(ty - y));
}

function inSector(yaw: number, arc: number, half: number, aim: number) {
  if (half >= Math.PI - 0.001) return true;
  return Math.abs(angDiff(aim, yaw + arc)) <= half + 0.02;
}

/** Pas angulaire qui reste dans le secteur, même si le plus court en sort. */
function stepInside(current: number, desired: number, center: number, half: number) {
  if (half >= Math.PI - 0.001) return angDiff(desired, current);
  const from = clamp(angDiff(current, center), -half, half);
  const to = clamp(angDiff(desired, center), -half, half);
  return to - from;
}

function fireMount(g: Game, i: number) {
  const m = MOUNTS[i];
  const p = g.player;
  const ang = g.turretAng[i];
  const aimLv = rank(g.levels.aim, 3);
  const pen = rank(g.levels.pen, 3);
  const main = m.main;
  const pow = main ? rank(g.levels.powMain, 5) : rank(g.levels.powSec, 5);
  const speed = (main ? 460 : 340) * (1 + aimLv * 0.08);
  const spread = (main ? 0.045 : 0.07) * (1 - aimLv * 0.22);
  const dmg = (main ? 98 : 22) * (1 + pow * 0.2) * (1 + pen * 0.05);
  const caliber = main ? 380 : 152;
  g.volley += 1;
  const local = shipLocal(p.yaw, m.lx, m.ly);
  const ox = p.x + local.x;
  const oy = p.y + local.y;
  for (let k = 0; k < m.barrels; k++) {
    const off = (k - (m.barrels - 1) / 2) * spread * (0.65 + Math.random());
    const a = ang + off;
    const f = fwd(a);
    spawnBullet(g, {
      x: ox + f.x * m.len,
      y: oy + f.y * m.len,
      vx: f.x * speed,
      vy: f.y * speed,
      dmg,
      r: main ? 3.2 : 2.2,
      life: (main ? 1.7 : 1.15) * (1 + aimLv * 0.12),
      kind: main ? "shell" : "flak",
      main,
      caliber,
      splash: main ? 10 : 0,
      volley: g.volley,
    });
  }
  g.turretFlash[i] = 0.09;
  sfx(g, main ? "boom" : "flak");
}

function tickGuns(g: Game, dt: number) {
  const p = g.player;
  const aimLv = rank(g.levels.aim, 3);
  const rangeMain = 520 + aimLv * 50;
  const rangeSec = 340 + aimLv * 36;
  for (let i = 0; i < MOUNTS.length; i++) {
    const m = MOUNTS[i];
    if (!Number.isFinite(g.turretCd[i])) g.turretCd[i] = 0.4;
    g.turretFlash[i] = Math.max(0, g.turretFlash[i] - dt);
    const target = pickTarget(g, p.x, p.y, m.main ? rangeMain : rangeSec, m.main ? "main" : "sec");
    let desired = p.yaw + m.arc;
    let canHit = false;
    if (target) {
      const origin = shipLocal(p.yaw, m.lx, m.ly);
      const ox = p.x + origin.x;
      const oy = p.y + origin.y;
      const shot = (m.main ? 460 : 340) * (1 + aimLv * 0.08);
      const lead = hullAim(g, target, ox, oy, shot, i);
      const aim = bearingOf(ox, oy, lead.x, lead.y);
      if (inSector(p.yaw, m.arc, m.half, aim) && Math.hypot(lead.x - ox, lead.y - oy) <= (m.main ? rangeMain : rangeSec)) {
        desired = aim;
        canHit = true;
      }
    }
    const rest = p.yaw + m.arc;
    if (!inSector(p.yaw, m.arc, m.half, desired)) desired = rest;
    const diff = stepInside(g.turretAng[i], desired, p.yaw + m.arc, m.half);
    const stepTurn = m.turn * dt;
    g.turretAng[i] += Math.abs(diff) <= stepTurn ? diff : Math.sign(diff) * stepTurn;
    g.turretCd[i] -= dt;
    const knocked = (m.main && p.bow < 0.22) || (!m.main && p.stern < 0.22);
    if (knocked || !canHit || g.turretCd[i] > 0) continue;
    if (Math.abs(angDiff(g.turretAng[i], desired)) > 0.12) continue;
    const rof = m.main ? rank(g.levels.rofMain, 3) : rank(g.levels.rofSec, 3);
    g.turretCd[i] = pace(m.main ? 2.15 : 0.72, rof, 0.16, m.main ? 1.05 : 0.36);
    fireMount(g, i);
  }
}

function tickAa(g: Game, dt: number) {
  const p = g.player;
  const lv = rank(g.levels.aa, 5);
  const range = 280 + lv * 28;
  const alive = g.enemies.filter((e) => e.alive);
  for (let i = 0; i < AA_MOUNTS.length; i++) {
    g.aaFlash[i] = Math.max(0, g.aaFlash[i] - dt);
    if (!Number.isFinite(g.aaCd[i])) g.aaCd[i] = 0.3;
    const m = AA_MOUNTS[i];
    const origin = shipLocal(p.yaw, m.lx, m.ly);
    const ox = p.x + origin.x;
    const oy = p.y + origin.y;
    const target = pickTarget(g, ox, oy, range, "aa");
    let desired = g.aaAng[i];
    if (target) {
      const lead = leadPoint(target, ox, oy, 520);
      desired = Math.atan2(-(lead.x - ox), -(lead.y - oy));
    }
    const diff = angDiff(desired, g.aaAng[i]);
    const stepTurn = 2.4 * dt;
    g.aaAng[i] += Math.abs(diff) <= stepTurn ? diff : Math.sign(diff) * stepTurn;
    g.aaCd[i] -= dt;
    if (!target || g.aaCd[i] > 0) continue;
    if (Math.abs(angDiff(g.aaAng[i], desired)) > 0.4) continue;
    g.aaCd[i] = pace(0.42, lv, 0.1, 0.16);
    const f = fwd(g.aaAng[i]);
    spawnBullet(g, {
      x: ox + f.x * m.len,
      y: oy + f.y * m.len,
      vx: f.x * 520,
      vy: f.y * 520,
      dmg: 8 * (1 + lv * 0.18),
      r: 2,
      life: 0.7 + lv * 0.05,
      kind: "pellet",
      aa: true,
      caliber: 100,
      splash: 8 + lv * 3,
    });
    g.aaFlash[i] = 0.06;
    sfx(g, "mitra");
  }
}

function tickPlayGuns(g: Game, dt: number) {
  const ship = g.play;
  if (!ship) return;
  const p = g.player;
  const claimed = new Set<number>();
  for (let i = 0; i < ship.guns.length; i++) {
    const m = ship.guns[i];
    if (!Number.isFinite(g.gunCd[i])) g.gunCd[i] = 0;
    g.gunFlash[i] = Math.max(0, (g.gunFlash[i] ?? 0) - dt);
    const origin = shipLocal(p.yaw, m.lx, m.ly);
    const ox = p.x + origin.x;
    const oy = p.y + origin.y;
    const roles = gunRoles(m);
    const idle = p.yaw + m.rest;
    const held = g.gunAng[i] ?? idle;
    const pick = roles.every((role) => role === "catapult") ? { target: null, mode: null } : pickPlayTarget(g, m, ox, oy, held, claimed);
    const target = pick.target;
    const mode = pick.mode;
    let desired = idle;
    let canHit = false;
    if (target && mode) {
      const shot = shotSpeedOf(g, m);
      const lead = hullAim(g, target, ox, oy, shot, i, p.vx, p.vy);
      const aim = aimBearing(lead.x - ox, lead.y - oy, shot, p.vx, p.vy);
      const leadDist = Math.hypot(lead.x - ox, lead.y - oy);
      desired = aim;
      const inside = inSector(p.yaw, m.arc, m.half, aim);
      canHit = inside && leadDist <= reachOf(g, m, mode);
      if (mode === "torp") canHit = inside && leadDist <= m.range;
    }
    const diff = stepInside(held, desired, p.yaw + m.arc, m.half);
    const stepTurn = m.turn * dt;
    g.gunAng[i] = held + (Math.abs(diff) <= stepTurn ? diff : Math.sign(diff) * stepTurn);
    g.gunCd[i] -= dt;
    const knocked = (m.ly < -playLen(g) * 0.12 && p.bow < 0.22) || (m.ly > playLen(g) * 0.12 && p.stern < 0.22);
    const light = mode === "aa" && m.caliber < 60 && !roles.some((role) => role === "main" || role === "secondary" || role === "casemate");
    if (target && mode !== "torp") claimed.add(target.id);
    if (knocked || !canHit || !mode || g.gunCd[i] > 0) continue;
    if (Math.abs(angDiff(g.gunAng[i], desired)) > (light ? 0.22 : 0.1)) continue;
    if (light) {
      const n = Math.max(1, m.barrels);
      const k = (g.gunTube[i] ?? 0) % n;
      firePlayGun(g, m, i, mode, k);
      g.gunTube[i] = k + 1;
      const aaLv = rank(g.levels.aa, 5);
      g.gunCd[i] = Math.max(0.04, (m.cooldown * (1 - hardPct(aaLv, 5))) / n);
    } else firePlayGun(g, m, i, mode);
  }
}

function muzzlePoint(yaw: number, m: PlayGun, ang: number, k: number) {
  const n = Math.max(1, m.barrels);
  const draw = m.draw || 0.2;
  const fwX = Math.sin(m.artRest);
  const fwY = -Math.cos(m.artRest);
  const latX = Math.cos(m.artRest);
  const latY = Math.sin(m.artRest);
  let forward = Math.max(m.w, m.h) * 0.42;
  if (m.tips.length) {
    let sum = 0;
    for (const tip of m.tips) sum += tip.x * fwX + tip.y * fwY;
    forward = sum / m.tips.length;
  }
  const slot = n <= 1 ? 0 : (k - (n - 1) / 2) / ((n - 1) / 2);
  const half = 0.5 * (Math.abs(m.w * Math.cos(m.artRest)) + Math.abs(m.h * Math.sin(m.artRest)));
  const lat = slot * half * 0.86;
  const ix = fwX * forward + latX * lat - m.pivotX;
  const iy = fwY * forward + latY * lat - m.pivotY;
  const mx = ix * draw;
  const my = iy * draw;
  const R = yaw - ang + m.artRest;
  const c = Math.cos(R);
  const s = Math.sin(R);
  return shipLocal(yaw, m.lx + mx * c - my * s, m.ly + mx * s + my * c);
}

function firePlayGun(g: Game, m: PlayGun, i: number, mode: GunFocus, only?: number) {
  const p = g.player;
  const ang = g.gunAng[i];
  const n = m.barrels;
  const aa = mode === "aa";
  const heavyAa = aa && m.caliber >= 60;
  const torp = mode === "torp";
  const aimCut = hardPct(g.levels.aim, 3);
  let dmgMul = 1;
  let cooldown = m.cooldown;
  let speed = shotSpeedOf(g, m);
  if (mode === "main") {
    dmgMul *= 1 + hardPct(g.levels.powMain, 5);
    cooldown *= 1 - hardPct(g.levels.rofMain, 3);
  } else if (mode === "sec") {
    dmgMul *= 1 + hardPct(g.levels.powSec, 5);
    cooldown *= 1 - hardPct(g.levels.rofSec, 3);
  } else if (mode === "aa") {
    dmgMul *= 1 + hardPct(g.levels.aa, 5);
    cooldown *= 1 - hardPct(g.levels.aa, 5);
  } else if (torp) {
    dmgMul *= 1 + hardPct(g.levels.theavy, 5);
    cooldown *= 1 - hardPct(g.levels.tfast, 5);
    speed *= 1 + softPct(g.levels.tfast, 5);
  }
  const shell = torp ? undefined : m.shell || (mode === "main" ? "ap" : aa ? "aa" : "he");
  const from = only ?? 0;
  const to = only == null ? n : only + 1;
  if (only == null) g.volley += 1;
  const nose = fwd(ang);
  for (let k = from; k < to; k++) {
    const gap = n <= 1 ? 0 : Math.max((1.2 * Math.PI) / 180, ((m.fan * (1 - aimCut)) * 1.8) / Math.max(1, n - 1));
    const fan = ((n - 1) / 2 - k) * gap;
    const a = ang + fan;
    const f = fwd(a);
    const at = muzzlePoint(p.yaw, m, ang, k);
    const splash = shell === "aa" ? (heavyAa ? 42 : 24) * (1 + hardPct(g.levels.aa, 5) * 0.3) : shell === "he" ? 10 : 0;
    const flight = carriedShot(f.x, f.y, speed, p.vx, p.vy);
    spawnBullet(g, {
      x: p.x + at.x + nose.x * 3,
      y: p.y + at.y + nose.y * 3,
      vx: flight.x,
      vy: flight.y,
      dmg: m.damage * dmgMul,
      r: torp ? 3 : shell === "ap" ? 4.4 : shell === "he" ? 2.8 : heavyAa ? 2.1 : 1.15,
      life: reachOf(g, m, mode) / Math.max(40, speed) + 0.15,
      kind: torp ? "torp" : shell === "ap" ? "shell" : shell === "aa" ? "pellet" : "flak",
      main: shell === "ap",
      aa,
      shell,
      caliber: torp ? 0 : m.caliber,
      splash,
      homing: torp ? 0.15 * (1 + hardPct(g.levels.tguide, 3)) : 0,
      volley: g.volley,
    });
  }
  g.gunFlash[i] = shell === "aa" ? (heavyAa ? 0.06 : 0.03) : shell === "ap" ? 0.16 : 0.1;
  if (only == null || only % 4 === 0) sfx(g, shell === "ap" ? "boom" : torp ? "torp" : shell === "aa" ? "mitra" : "flak");
  if (only == null) g.gunCd[i] = cooldown;
}

function tickTorps(g: Game, dt: number) {
  g.torpCd -= dt;
  const guide = hardPct(g.levels.tguide, 3);
  const fast = softPct(g.levels.tfast, 5);
  const heavy = hardPct(g.levels.theavy, 5);
  if (guide + fast + heavy <= 0) return;
  if (g.torpCd > 0) return;
  const target = pickTarget(g, g.player.x, g.player.y, 280 * (1 + guide), "main");
  if (!target || target.air) return;
  g.torpCd = 6.5 * (1 - hardPct(g.levels.tfast, 5));
  const side = Math.random() < 0.5 ? -1 : 1;
  const origin = shipLocal(g.player.yaw, side * 14, 10);
  const ox = g.player.x + origin.x;
  const oy = g.player.y + origin.y;
  const speed = 90 * (1 + fast);
  const lead = hullAim(g, target, ox, oy, speed, 3, g.player.vx, g.player.vy);
  const aim = aimBearing(lead.x - ox, lead.y - oy, speed, g.player.vx, g.player.vy);
  const f = fwd(aim);
  const flight = carriedShot(f.x, f.y, speed, g.player.vx, g.player.vy);
  spawnBullet(g, {
    x: ox,
    y: oy,
    vx: flight.x,
    vy: flight.y,
    dmg: 36 * (1 + heavy),
    r: 3,
    life: 4 * (1 + guide),
    kind: "torp",
    homing: 0.4 * (1 + guide),
    caliber: 0,
    splash: 0,
  });
  sfx(g, "torp");
}

function aswDmg(g: Game) {
  return 520 * (1 + hardPct(g.levels.asm, 3));
}

function dropAsw(g: Game, x: number, y: number, vx: number, vy: number, life: number) {
  spawnBullet(g, {
    x,
    y,
    vx,
    vy,
    dmg: aswDmg(g),
    r: 1.5,
    life,
    h1: life,
    kind: "row",
    asw: true,
    splash: 72,
  });
}

function dropAftFan(g: Game, n: number) {
  const p = g.player;
  const f = fwd(p.yaw);
  const stern = playLen(g) * 0.46;
  const ox = p.x - f.x * stern;
  const oy = p.y - f.y * stern;
  const spread = 0.7;
  const speed = 86;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const dir = fwd(p.yaw + Math.PI + t * spread);
    dropAsw(g, ox + dir.x * 6, oy + dir.y * 6, dir.x * speed + p.vx * 0.15, dir.y * speed + p.vy * 0.15, 2.5);
  }
}

function dropOnSub(g: Game, x: number, y: number, sub: Enemy, n: number) {
  const dx = sub.x + sub.vx * 0.35 - x;
  const dy = sub.y + sub.vy * 0.35 - y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = Math.min(240, Math.max(110, dist * 0.65));
  const life = dist / speed + 0.35;
  const base = Math.atan2(-dx, -dy);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const dir = fwd(base + t * 0.16);
    dropAsw(g, x + dir.x * 8, y + dir.y * 8, dir.x * speed, dir.y * speed, life);
  }
}

function flyAswBird(g: Game, dt: number) {
  if (rank(g.levels.asm, 3) < 3) {
    g.aswBird = null;
    return;
  }
  const p = g.player;
  const subs = g.enemies.filter((e) => e.alive && e.sub && Math.hypot(e.x - p.x, e.y - p.y) <= 8000);
  subs.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  const target = subs[0];
  if (!g.aswBird) {
    if (!target) return;
    g.aswBird = { x: p.x, y: p.y, yaw: p.yaw, drop: 0.6 };
  }
  const bird = g.aswBird;
  bird.drop = Math.max(0, bird.drop - dt);
  const tx = target ? target.x : p.x;
  const ty = target ? target.y : p.y;
  const dx = tx - bird.x;
  const dy = ty - bird.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(-dx, -dy);
  bird.yaw += clamp(angDiff(want, bird.yaw), -2.4 * dt, 2.4 * dt);
  const fly = fwd(bird.yaw);
  const speed = 220;
  bird.x += fly.x * speed * dt;
  bird.y += fly.y * speed * dt;
  if (!target && dist < 48) {
    g.aswBird = null;
    return;
  }
  if (target && dist < 110 && bird.drop <= 0) {
    dropOnSub(g, bird.x, bird.y, target, 3);
    bird.drop = 2.6;
  }
}

function tickAsm(g: Game, dt: number) {
  flyAswBird(g, dt);
  const lv = rank(g.levels.asm, 3);
  g.asmCd -= dt;
  if (g.asmCd > 0) return;
  const p = g.player;
  const subs = g.enemies.filter((e) => e.alive && e.sub);
  const within = (dist: number) => subs.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) <= dist);
  const stern = within(sonarRange(g));
  const aimed = lv >= 2 ? within(3000).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 4) : [];
  if (!stern.length && !aimed.length) return;
  if (stern.length) dropAftFan(g, lv >= 1 ? 3 : 1);
  for (const sub of aimed) dropOnSub(g, p.x, p.y, sub, 1);
  g.asmCd = Math.max(0.9, 2.15 - lv * 0.25);
}

const SKIP_HOP = 86;
const SKIP_DROP = SKIP_HOP * 3;
const TORP_DROP = 380;
const PLANE_TORP = [0, 500, 500, 600, 700];
const PLANE_BOMB = [0, 450, 450, 600, 1000];
const PLANE_SKIP = [0, 200, 200, 400, 600];

function planeHit(tier: number, table: number[]) {
  return table[Math.min(4, Math.max(1, tier))] ?? table[2];
}

/** Palier du navire qui envoie les avions. */
function launcherTier(g: Game) {
  return g.evoTier;
}

function tickPlanes(g: Game, dt: number) {
  syncSquad(g);
  const speed = 150 * (1 + softPct(g.levels.speed, 5));
  const turn = 1.7 * (1 + softPct(g.levels.helm, 3));
  const regen = hardPct(g.levels.regen, 3);
  const rof = Math.max(hardPct(g.levels.rofMain, 3), hardPct(g.levels.rofSec, 3));
  const fight = 1 + (playerClass(g) === "CV" ? hardPct(g.levels.powFight, 5) : 0);
  const bomb = 1 + (playerClass(g) === "CV" ? hardPct(g.levels.powBomb, 5) : 0);
  const skip = 1 + (playerClass(g) === "CV" ? hardPct(g.levels.powSkip, 5) : 0);
  const torpD = 1 + (playerClass(g) === "CV" ? hardPct(g.levels.powTPlane, 5) : 0);
  const p = g.player;
  g.squad.forEach((wing, i) => {
    if (!wing.job) wing.job = "strike";
    if (!wing.alive) {
      wing.respawn -= dt;
      if (wing.respawn <= 0) {
        wing.alive = true;
        wing.hp = wing.maxHp;
        wing.x = p.x;
        wing.y = p.y;
        wing.yaw = p.yaw + (wing.rest || 0);
        wing.out = 0.7;
        wing.job = "strike";
      }
      return;
    }
    if (wing.job === "deck") {
      wing.hp = Math.min(wing.maxHp, wing.hp + wing.maxHp * dt);
      const hold = shipLocal(p.yaw, ((i % 5) - 2) * 14, -20);
      wing.x += (p.x + hold.x - wing.x) * Math.min(1, dt * 8);
      wing.y += (p.y + hold.y - wing.y) * Math.min(1, dt * 8);
      wing.yaw += clamp(angDiff(p.yaw, wing.yaw), -turn * dt, turn * dt);
      wing.atk -= dt;
      if (wing.atk <= 0) {
        wing.hp = wing.maxHp;
        const local = shipLocal(p.yaw, wing.lx || 0, wing.ly || 0);
        wing.x = p.x + local.x;
        wing.y = p.y + local.y;
        wing.yaw = p.yaw + (wing.rest || 0);
        wing.out = 0.9;
        wing.job = "strike";
      }
      return;
    }
    if (wing.hp < wing.maxHp) wing.hp = Math.min(wing.maxHp, wing.hp + wing.maxHp * 0.02 * (1 + regen) * dt);
    if (wing.job === "home") {
      const hold = shipLocal(p.yaw, ((i % 5) - 2) * 14, -28);
      steerWing(wing, p.x + hold.x, p.y + hold.y, turn, dt);
      pushWing(wing, speed, dt);
      if (Math.hypot(p.x + hold.x - wing.x, p.y + hold.y - wing.y) < 46) {
        wing.job = "deck";
        wing.atk = 1;
      }
      return;
    }
    wing.atk = Math.max(0, wing.atk - dt);
    huntWing(g, wing, i, speed, turn, dt, fight, bomb, skip, torpD, rof);
  });
}

function steerWing(wing: Wing, tx: number, ty: number, turn: number, dt: number) {
  const aim = Math.atan2(-(tx - wing.x), -(ty - wing.y));
  const diff = angDiff(aim, wing.yaw);
  wing.yaw += clamp(diff, -turn * dt, turn * dt);
  return Math.abs(diff);
}

function pushWing(wing: Wing, speed: number, dt: number) {
  const f = fwd(wing.yaw);
  wing.x += f.x * speed * dt;
  wing.y += f.y * speed * dt;
}

function fighterMates(g: Game) {
  return g.squad.filter((w) => w.alive && w.roles.includes("fighter"));
}

/** Peu de chasseurs restent plus près, mais assez loin pour intercepter avant le largage. */
function fighterCap(n: number) {
  if (n <= 1) return 720;
  if (n === 2) return 960;
  if (n === 3) return 1200;
  return 1600;
}

/** Un chasseur par avion. Les chasseurs ennemis d'abord, les plus proches du navire ensuite. */
function fighterPrey(g: Game, wing: Wing) {
  const mates = fighterMates(g);
  const cap = fighterCap(Math.max(1, mates.length));
  const p = g.player;
  const slot = Math.max(0, mates.indexOf(wing));
  const airs = g.enemies.filter((e) => e.alive && e.air && Math.hypot(e.x - p.x, e.y - p.y) <= cap);
  airs.sort((a, b) => {
    const af = a.kind === "fighter" ? 0 : 1;
    const bf = b.kind === "fighter" ? 0 : 1;
    if (af !== bf) return af - bf;
    return Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y);
  });
  return slot < airs.length ? airs[slot] : null;
}

function closestHull(g: Game, sub: boolean) {
  const p = g.player;
  let target: Enemy | null = null;
  let best = 1e12;
  for (const e of g.enemies) {
    if (!e.alive || e.air) continue;
    if (sub ? !e.sub : e.sub) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  return target;
}

function heaviestHull(g: Game) {
  let target: Enemy | null = null;
  let best = -1;
  for (const e of g.enemies) {
    if (!e.alive || e.air || e.sub) continue;
    const score = shipPower(e);
    if (score > best) {
      best = score;
      target = e;
    }
  }
  return target;
}

function flankPoint(e: Enemy, x: number, y: number) {
  const side = rgt(e.yaw);
  const left = { x: e.x + side.x * SKIP_DROP, y: e.y + side.y * SKIP_DROP };
  const right = { x: e.x - side.x * SKIP_DROP, y: e.y - side.y * SKIP_DROP };
  const dl = Math.hypot(left.x - x, left.y - y);
  const dr = Math.hypot(right.x - x, right.y - y);
  return dl <= dr ? left : right;
}

function wingTask(g: Game, wing: Wing) {
  const fight = wing.roles.includes("fighter");
  const asw = wing.roles.includes("asw");
  if (fight && asw && closestHull(g, true)) return "asw" as const;
  if (fight && fighterPrey(g, wing)) return "fighter" as const;
  if (wing.roles.includes("skip") && heaviestHull(g)) return "skip" as const;
  if (wing.roles.includes("torpedo") && heaviestHull(g)) return "torpedo" as const;
  if (wing.roles.includes("bomber") && closestHull(g, false)) return "bomber" as const;
  if (asw && closestHull(g, true)) return "asw" as const;
  if (fight) return "fighter" as const;
  return "patrol" as const;
}

function huntWing(g: Game, wing: Wing, i: number, speed: number, turn: number, dt: number, fight: number, bomb: number, skip: number, torpD: number, rof: number) {
  if ((wing.out ?? 0) > 0) {
    wing.out -= dt;
    pushWing(wing, speed * 1.08, dt);
    return;
  }
  const task = wingTask(g, wing);
  const p = g.player;
  const mates = fighterMates(g);
  const fly = task === "fighter" ? speed * 1.5 : speed;
  if (task === "patrol" || (task === "fighter" && !fighterPrey(g, wing))) {
    const tight = mates.length <= 3;
    const a = g.time * 0.28 + i * 1.6;
    const ahead = (tight ? 180 : 260) + (i % 3) * (tight ? 36 : 50);
    const beam = Math.sin(a) * ((tight ? 90 : 170) + (i % 2) * (tight ? 24 : 40));
    const local = shipLocal(p.yaw, beam, -ahead);
    steerWing(wing, p.x + local.x, p.y + local.y, turn * 0.8, dt);
    pushWing(wing, fly, dt);
    return;
  }
  if (task === "fighter") {
    const prey = fighterPrey(g, wing);
    if (!prey) return;
    const dist = Math.hypot(prey.x - wing.x, prey.y - wing.y);
    const nose = fwd(prey.yaw);
    const tx = dist > 180 ? prey.x - nose.x * 50 : prey.x + prey.vx * 0.28;
    const ty = dist > 180 ? prey.y - nose.y * 50 : prey.y + prey.vy * 0.28;
    const face = steerWing(wing, tx, ty, turn, dt);
    pushWing(wing, fly, dt);
    if (wing.atk > 0 || dist > 320 || face > 0.42) return;
    const f = fwd(Math.atan2(-(prey.x - wing.x), -(prey.y - wing.y)));
    spawnBullet(g, { x: wing.x, y: wing.y, vx: f.x * 520, vy: f.y * 520, dmg: 100 * fight, r: 2.2, life: 0.45, kind: "pellet", aa: true, caliber: 20, shell: "aa", h0: 1 });
    wing.atk = Math.max(0.16, 0.28 * (1 - rof));
    return;
  }
  if (task === "skip") {
    const target = heaviestHull(g);
    if (!target) return;
    const spot = flankPoint(target, wing.x, wing.y);
    const heading = fwd(wing.yaw);
    const aim = hullAim(g, target, wing.x, wing.y, 260, i + 11, heading.x * speed, heading.y * speed, false);
    const atSpot = Math.hypot(spot.x - wing.x, spot.y - wing.y) < 48;
    const face = steerWing(wing, atSpot ? aim.x : spot.x, atSpot ? aim.y : spot.y, turn, dt);
    pushWing(wing, speed, dt);
    if (!atSpot || face > 0.4 || wing.atk > 0) return;
    const flyNow = fwd(wing.yaw);
    const bearing = aimBearing(aim.x - wing.x, aim.y - wing.y, 260, flyNow.x * speed, flyNow.y * speed);
    const f = fwd(bearing);
    const flight = carriedShot(f.x, f.y, 260, flyNow.x * speed, flyNow.y * speed);
    spawnBullet(g, { x: wing.x, y: wing.y, vx: flight.x, vy: flight.y, dmg: planeHit(launcherTier(g), PLANE_SKIP) * skip, r: 3, life: SKIP_DROP / 260 + 0.55, kind: "shell", shell: "he", bounces: 3, caliber: 250, splash: 10, h1: 1.6, h2: 1 });
    wing.job = "home";
    return;
  }
  if (task === "torpedo") {
    const target = heaviestHull(g);
    if (!target) return;
    const dist = Math.hypot(target.x - wing.x, target.y - wing.y);
    const heading = fwd(wing.yaw);
    const aim = hullAim(g, target, wing.x, wing.y, 150, i + 17, heading.x * speed, heading.y * speed, false);
    const ready = dist >= 320 && dist <= 460;
    const spot = ready ? aim : { x: target.x + ((wing.x - target.x) / (dist || 1)) * TORP_DROP, y: target.y + ((wing.y - target.y) / (dist || 1)) * TORP_DROP };
    const face = steerWing(wing, spot.x, spot.y, turn, dt);
    pushWing(wing, speed, dt);
    if (!ready || face > 0.42 || wing.atk > 0) return;
    const flyNow = fwd(wing.yaw);
    const bearing = aimBearing(aim.x - wing.x, aim.y - wing.y, 150, flyNow.x * speed, flyNow.y * speed);
    const f = fwd(bearing);
    const flight = carriedShot(f.x, f.y, 150, flyNow.x * speed, flyNow.y * speed);
    spawnBullet(g, { x: wing.x, y: wing.y, vx: flight.x, vy: flight.y, dmg: planeHit(launcherTier(g), PLANE_TORP) * torpD, r: 3, life: 4.6, kind: "torp", homing: 0.12, caliber: 0, h0: 1 });
    wing.job = "home";
    return;
  }
  const sub = task === "asw";
  const target = closestHull(g, sub);
  if (!target) return;
  const muzzle = sub ? 42 : 40;
  const heading = fwd(wing.yaw);
  const aim = sub ? target : hullAim(g, target, wing.x, wing.y, muzzle, i + 23, heading.x * speed, heading.y * speed, false);
  const dist = Math.hypot(aim.x - wing.x, aim.y - wing.y);
  const face = steerWing(wing, aim.x, aim.y, turn, dt);
  pushWing(wing, speed, dt);
  const reach = sub ? 62 : Math.min(220, (speed + muzzle) * 0.85);
  if ((sub ? dist > reach : dist > reach || dist < 28) || face > (sub ? 0.7 : 0.5) || wing.atk > 0) return;
  const flyNow = fwd(wing.yaw);
  const bearing = aimBearing(aim.x - wing.x, aim.y - wing.y, muzzle, flyNow.x * speed, flyNow.y * speed);
  const f = fwd(bearing);
  const flight = carriedShot(f.x, f.y, muzzle, flyNow.x * speed, flyNow.y * speed);
  if (sub) spawnBullet(g, { x: wing.x + f.x * 8, y: wing.y + f.y * 8, vx: flight.x, vy: flight.y, dmg: 520 * (1 + hardPct(g.levels.asm, 3)), r: 4, life: 1.25, kind: "row", asw: true, splash: 78, caliber: 0, h1: 1.25 });
  else spawnBullet(g, { x: wing.x + f.x * 8, y: wing.y + f.y * 8, vx: flight.x, vy: flight.y, dmg: planeHit(launcherTier(g), PLANE_BOMB) * bomb, r: 4, life: 1.1, kind: "bomb", splash: 26, caliber: 0, h1: 1.1 });
  wing.job = "home";
}

const PLANE_TYPES = ["fighter", "torpedo", "bomber", "skip", "asw"] as const;

function frenchDeck(g: Game) {
  for (const id of ["bearn", "joffre", "painleve", "amiral-lartigue"]) {
    const ship = g.roster.find((item) => item.id === id && item.flight.length);
    if (ship) return ship.flight;
  }
  return g.roster.find((item) => item.flight.length)?.flight ?? [];
}

function craftKey(craft: PlayCraft, index: number) {
  return `${index}:${craft.roles.join("+")}:${craft.src.slice(0, 24)}`;
}

function planeHp(g: Game) {
  return 36 * (1 + hardPct(g.levels.hull, 5));
}

function replaceDelay(g: Game) {
  const cut = playerClass(g) === "CV" ? curve(g.levels.planeRep, 5, REP5) : 0;
  return 10 * (1 - cut);
}

function squadPlan(g: Game): PlayCraft[] {
  const own = g.play?.flight ?? [];
  const extra = rank(g.levels.wings, 5);
  const french = frenchDeck(g);
  const cv = playerClass(g) === "CV";
  if (cv) {
    const base = own.length ? own : french;
    const out = [...base];
    for (const role of PLANE_TYPES) {
      const model = base.find((craft) => craft.roles.includes(role));
      if (!model) continue;
      for (let i = 0; i < extra; i++) out.push({ ...model, roles: model.roles.includes(role) ? [role] : model.roles });
    }
    return out;
  }
  const out = [...own];
  const fighter = own.find((craft) => craft.roles.includes("fighter")) ?? french.find((craft) => craft.roles.includes("fighter"));
  if (fighter) for (let i = 0; i < extra; i++) out.push({ ...fighter, roles: ["fighter"] });
  return out;
}

function syncSquad(g: Game) {
  const plan = squadPlan(g);
  const hp = planeHp(g);
  const next: Wing[] = plan.map((craft, index) => {
    const key = craftKey(craft, index);
    const prev = g.squad.find((wing) => wing.key === key);
    if (prev) {
      prev.maxHp = hp;
      prev.hp = Math.min(prev.hp, hp);
      prev.roles = craft.roles;
      prev.lx = craft.lx || 0;
      prev.ly = craft.ly || 0;
      prev.rest = craft.rest || 0;
      if (prev.out == null) prev.out = 0;
      return prev;
    }
    return {
      key,
      roles: craft.roles,
      src: craft.src,
      w: craft.w,
      h: craft.h,
      artRest: craft.artRest,
      alive: true,
      hp,
      maxHp: hp,
      respawn: 0,
      x: g.player.x,
      y: g.player.y,
      yaw: g.player.yaw,
      atk: index * 0.15,
      job: "strike",
      lx: craft.lx || 0,
      ly: craft.ly || 0,
      rest: craft.rest || 0,
      out: 0.7,
    };
  });
  g.squad = next;
}

function hurtWing(g: Game, wing: Wing, dmg: number) {
  wing.hp -= dmg;
  if (wing.hp > 0) return;
  wing.alive = false;
  wing.respawn = replaceDelay(g);
  boom(g, wing.x, wing.y, 0.35, "air");
}

function tickRaidGuns(g: Game, e: Enemy, dt: number) {
  const p = g.player;
  for (let i = 0; i < e.guns.length; i++) {
    const m = e.guns[i];
    e.gunFlash[i] = Math.max(0, (e.gunFlash[i] ?? 0) - dt);
    e.gunCd[i] -= dt;
    const roles = gunRoles(m);
    if (roles.every((role) => role === "catapult")) continue;
    const at = shipLocal(e.yaw, m.lx, m.ly);
    const ox = e.x + at.x;
    const oy = e.y + at.y;
    const speedShot = Math.max(40, m.speed);
    const blind = smokePoint(g, e.id, e.sub, ox, oy, p.x, p.y, i + 3);
    const aimAt = blind ?? leadPoint(p, ox, oy, speedShot, e.vx, e.vy);
    const aim = aimBearing(aimAt.x - ox, aimAt.y - oy, speedShot, e.vx, e.vy);
    const dist = Math.hypot(aimAt.x - ox, aimAt.y - oy);
    let desired = e.yaw + m.rest;
    const can = dist <= m.range && inSector(e.yaw, m.arc, m.half, aim);
    if (can) desired = aim;
    else if (!inSector(e.yaw, m.arc, m.half, desired)) desired = e.yaw + m.arc;
    const diff = angDiff(desired, e.gunAng[i] ?? desired);
    const stepTurn = m.turn * dt;
    e.gunAng[i] = (e.gunAng[i] ?? desired) + (Math.abs(diff) <= stepTurn ? diff : Math.sign(diff) * stepTurn);
    if (!can || e.gunCd[i] > 0 || Math.abs(angDiff(e.gunAng[i], desired)) > 0.16) continue;
    const torp = roles.includes("torpedo") && !roles.some((role) => role === "main" || role === "secondary" || role === "casemate" || role === "aa");
    const aa = roles.includes("aa") && !roles.some((role) => role === "main" || role === "secondary" || role === "casemate");
    const main = roles.includes("main");
    const shell = torp ? undefined : m.shell || (main ? "ap" : aa ? "aa" : "he");
    const ang = e.gunAng[i];
    const nose = fwd(ang);
    const n = Math.max(1, m.barrels);
    for (let k = 0; k < n; k++) {
      const gap = n <= 1 ? 0 : Math.max((1.8 * Math.PI) / 180, (m.fan * 1.8) / Math.max(1, n - 1));
      const fan = ((n - 1) / 2 - k) * gap;
      const f = fwd(ang + fan);
      const mouth = muzzlePoint(e.yaw, m, ang, k);
      const flight = carriedShot(f.x, f.y, m.speed, e.vx, e.vy);
      spawnBullet(g, {
        x: e.x + mouth.x + nose.x * 4,
        y: e.y + mouth.y + nose.y * 4,
        vx: flight.x,
        vy: flight.y,
        dmg: m.damage,
        r: torp ? 3 : shell === "ap" ? 4.2 : 2.4,
        life: m.range / Math.max(40, m.speed) + 0.2,
        kind: torp ? "etorp" : shell === "ap" ? "shell" : shell === "aa" ? "pellet" : "flak",
        friendly: false,
        main: false,
        aa: shell === "aa" || !!aa,
        shell,
        caliber: torp ? 0 : m.caliber,
        splash: shell === "aa" ? (m.caliber >= 60 ? 42 : 24) : shell === "he" ? 10 : 0,
      });
    }
    e.gunFlash[i] = 0.12;
    e.gunCd[i] = m.cooldown;
  }
}

function weightOf(hull: string) {
  if (hull === "SS") return 0;
  if (hull === "DD") return 1;
  if (hull === "CL") return 2;
  if (hull === "CA") return 3;
  return 4;
}

function enemyWeight(e: Enemy) {
  if (e.sub) return 0;
  const hull = armorOf(e.raid)?.hull;
  if (hull) return weightOf(hull);
  if (e.kind === "destroyer" || e.kind === "sboot") return 1;
  if (e.kind === "boss") return 4;
  return 2;
}

const ramAt = new Map<number, number>();

/** SS < DD < CL < CA < BB = CV. Le plus léger encaisse. Même poids : les deux. */
function applyRam(g: Game, e: Enemy) {
  const p = g.player;
  const dx = e.x - p.x;
  const dy = e.y - p.y;
  const dist = Math.hypot(dx, dy) || 1;
  e.x += (dx / dist) * 26;
  e.y += (dy / dist) * 26;
  const last = ramAt.get(e.id) ?? -99;
  if (g.time - last < 1.3) return;
  ramAt.set(e.id, g.time);
  const ram = hardPct(g.levels.ram, 3);
  const pw = weightOf(playerClass(g));
  const ew = enemyWeight(e);
  let onPlayer = 0.34;
  let onEnemy = 0.34;
  if (pw < ew) {
    onPlayer = 0.6;
    onEnemy = 0.1;
  } else if (pw > ew) {
    onPlayer = 0.1;
    onEnemy = 0.6;
  }
  onPlayer *= 1 - ram * 0.5;
  onEnemy *= 1 + ram;
  hurtPlayer(g, p.maxHp * onPlayer, "hull", { fire: false, flood: false, ly: 0 });
  e.hp -= e.maxHp * onEnemy;
  boom(g, (p.x + e.x) / 2, (p.y + e.y) / 2, 0.85, "ship");
  sfx(g, "hit");
  if (e.hp <= 0) killEnemy(g, e);
}

function moveEnemies(g: Game, dt: number) {
  const p = g.player;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.cd -= dt;
    if (e.fires > 0) {
      const burning = Math.ceil(e.fires - 1e-6);
      e.hp -= e.maxHp * 0.01 * burning * dt;
      e.fires = Math.max(0, e.fires - dt / 30);
    }
    if (e.leak > 0) {
      e.hp -= e.leak * 6 * dt;
      e.leak = Math.max(0, e.leak - 0.05 * dt);
    }
    if (e.hp <= 0) {
      killEnemy(g, e);
      continue;
    }
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    let tx = dx / dist;
    let ty = dy / dist;
    if (e.raid && e.air) {
      const leave = e.phase > 0;
      if (leave) {
        tx = -dx / dist + (-dy / dist) * e.dir;
        ty = -dy / dist + (dx / dist) * e.dir;
        e.phase -= dt;
      } else if (e.kind === "torpeur") {
        const ring = e.hold || 230;
        const inward = dist > ring + 40 ? 1 : dist < ring - 30 ? -0.8 : 0.15;
        tx = (dx / dist) * inward + (-dy / dist) * e.dir;
        ty = (dy / dist) * inward + (dx / dist) * e.dir;
        if (e.cd <= 0 && dist < ring + 50 && dist > ring - 80) {
          e.cd = 5.5;
          e.phase = 2.4;
          const lead = leadPoint(p, e.x, e.y, 78, e.vx, e.vy);
          const aim = aimBearing(lead.x - e.x, lead.y - e.y, 78, e.vx, e.vy);
          const f = fwd(aim);
          const flight = carriedShot(f.x, f.y, 78, e.vx, e.vy);
          spawnBullet(g, { x: e.x, y: e.y, vx: flight.x, vy: flight.y, dmg: planeHit(e.tier, PLANE_TORP), r: 3, life: 7, kind: "etorp", friendly: false, caliber: 0, h0: 1 });
        }
      } else if (e.kind === "fighter") {
        let prey: (typeof g.squad)[number] | null = null;
        let best = 900;
        for (const wing of g.squad) {
          if (!wing.alive) continue;
          const d = Math.hypot(wing.x - e.x, wing.y - e.y);
          if (d < best) {
            best = d;
            prey = wing;
          }
        }
        if (prey) {
          tx = (prey.x - e.x) / (best || 1);
          ty = (prey.y - e.y) / (best || 1);
          if (e.cd <= 0 && best < 280) {
            e.cd = 0.18;
            e.phase = best < 90 ? 1.2 : 0;
            const f = fwd(Math.atan2(-(prey.x - e.x), -(prey.y - e.y)));
            spawnBullet(g, { x: e.x + f.x * 12, y: e.y + f.y * 12, vx: f.x * 520, vy: f.y * 520, dmg: 40, r: 1.6, life: 0.45, kind: "pellet", friendly: false, caliber: 20, aa: true });
          }
        } else {
          tx = dx / dist;
          ty = dy / dist;
          if (e.cd <= 0 && dist < 170) {
            e.cd = 0.18;
            e.phase = dist < 80 ? 1.6 : 0;
            const f = fwd(Math.atan2(-dx, -dy));
            spawnBullet(g, { x: e.x + f.x * 12, y: e.y + f.y * 12, vx: f.x * 420, vy: f.y * 420, dmg: 6, r: 1.4, life: 0.7, kind: "pellet", friendly: false, caliber: 20, aa: true });
          }
        }
      } else {
        tx = dx / dist;
        ty = dy / dist;
        if (e.cd <= 0 && dist < 220) {
          e.cd = 4.2;
          e.phase = 2.2;
          const lead = leadPoint(p, e.x, e.y, 70, e.vx, e.vy);
          const aim = aimBearing(lead.x - e.x, lead.y - e.y, 70, e.vx, e.vy);
          const f = fwd(aim);
          const flight = carriedShot(f.x, f.y, 70, e.vx, e.vy);
          spawnBullet(g, { x: e.x, y: e.y + 8, vx: flight.x, vy: flight.y, dmg: planeHit(e.tier, PLANE_BOMB), r: 4, life: 1.5, kind: "bomb", friendly: false, caliber: 250, splash: 28, h1: 1.5 });
        }
      }
    } else if (e.raid) {
      const hold = e.hold || 240;
      const far = e.tier === 1 && dist > hold + 50;
      const inward = far ? 1.25 : dist > hold + 36 ? 0.7 : dist < hold - 28 ? -0.85 : 0.05;
      const side = far ? 0.55 : 1.15;
      tx = (dx / dist) * inward + (-dy / dist) * e.dir * side;
      ty = (dy / dist) * inward + (dx / dist) * e.dir * side;
      if (e.sub && e.cd <= 0 && dist < 320) {
        e.cd = 6;
        const lead = leadPoint(p, e.x, e.y, 70, e.vx, e.vy);
        const aim = aimBearing(lead.x - e.x, lead.y - e.y, 70, e.vx, e.vy);
        const f = fwd(aim);
        const flight = carriedShot(f.x, f.y, 70, e.vx, e.vy);
        spawnBullet(g, { x: e.x, y: e.y, vx: flight.x, vy: flight.y, dmg: 54, r: 3, life: 7, kind: "etorp", friendly: false, caliber: 0 });
      }
    } else {
      const rush = e.air || e.kind === "sboot" || e.kind === "kamikaze";
      if (!rush) {
        const hold = e.kind === "boss" ? 280 : e.kind === "cruiser" ? 240 : 200;
        tx = (dx / dist) * (dist > hold ? 1 : dist < hold - 40 ? -0.6 : 0.15) + (-dy / dist) * e.dir * 0.8;
        ty = (dy / dist) * (dist > hold ? 1 : dist < hold - 40 ? -0.6 : 0.15) + (dx / dist) * e.dir * 0.8;
      }
    }
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    if (e.air) {
      const want = Math.atan2(-tx, -ty);
      const diff = angDiff(want, e.yaw);
      const rate = (e.yawRate || (e.kind === "fighter" ? 2.5 : 1.45)) * dt;
      e.yaw += Math.abs(diff) <= rate ? diff : Math.sign(diff) * rate;
      const face = fwd(e.yaw);
      e.vx = face.x * e.speed;
      e.vy = face.y * e.speed;
    } else {
      const want = Math.atan2(-tx, -ty);
      const diff = angDiff(want, e.yaw);
      const rate = Math.max(0.04, e.yawRate || 0.16) * dt;
      e.yaw += Math.abs(diff) <= rate ? diff : Math.sign(diff) * rate;
      const face = fwd(e.yaw);
      e.vx = face.x * e.speed;
      e.vy = face.y * e.speed;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.guns.length) tickRaidGuns(g, e, dt);
    else if (e.cd <= 0 && !e.air && !e.sub && e.kind !== "sboot" && !e.raid) {
      e.cd = e.kind === "boss" ? 1.6 : e.kind === "cruiser" ? 2.4 : 3.2;
      const blind = smokePoint(g, e.id, e.sub, e.x, e.y, p.x, p.y, 9);
      const lead = blind ?? leadPoint(p, e.x, e.y, 160, e.vx, e.vy);
      const a = aimBearing(lead.x - e.x, lead.y - e.y, 160, e.vx, e.vy);
      const f = fwd(a);
      const flight = carriedShot(f.x, f.y, 160, e.vx, e.vy);
      spawnBullet(g, {
        x: e.x + f.x * e.r,
        y: e.y + f.y * e.r,
        vx: flight.x,
        vy: flight.y,
        dmg: 9,
        r: 3,
        life: 3.2,
        kind: "enemy",
        friendly: false,
        caliber: 138,
      });
    }
    const touch = hullClearance(p.x, p.y, p.yaw, e.x, e.y, playerSpec(g));
    if (touch < e.r * 0.8 && !e.air) {
      applyRam(g, e);
    } else if (e.air && e.kind === "kamikaze" && dist < 28) {
      hurtPlayer(g, e.dmg, "hull", { fire: false });
      boom(g, e.x, e.y, 0.6, "air");
      killEnemy(g, e);
    }
  }
}

function moveBullets(g: Game, dt: number) {
  const p = g.player;
  for (const b of g.bullets) {
    if (!b.alive) continue;
    b.life -= dt;
    b.grace = Math.max(0, b.grace - dt);
    if (b.homing > 0 && b.friendly) {
      const target = pickTarget(g, b.x, b.y, 420, "main", rank(g.levels.aim, 3) >= 2);
      if (target && !target.air) {
        const aim = Math.atan2(-(target.x - b.x), -(target.y - b.y));
        const cur = Math.atan2(-b.vx, -b.vy);
        const diff = angDiff(aim, cur);
        const lock = rank(g.levels.aim, 3) >= 3 && radarSeen(g, target) ? 2 : 1;
        const step = b.homing * lock * dt;
        const next = cur + clamp(diff, -step, step);
        const sp = Math.hypot(b.vx, b.vy);
        const f = fwd(next);
        b.vx = f.x * sp;
        b.vy = f.y * sp;
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.flown += Math.hypot(b.vx, b.vy) * dt;
    if (b.life <= 0) {
      if ((b.shell === "aa" || b.aa) && b.kind !== "bomb" && b.kind !== "torp" && b.kind !== "etorp") burstAa(g, b);
      else if (b.asw) burstAsw(g, b);
      b.alive = false;
      continue;
    }
    if ((b.shell === "aa" || b.aa) && b.kind !== "bomb" && b.kind !== "torp" && b.kind !== "etorp" && b.grace <= 0 && aaNear(g, b)) {
      burstAa(g, b);
      continue;
    }
    if (b.asw && b.friendly && b.grace <= 0 && g.enemies.some((e) => e.alive && e.sub && Math.hypot(e.x - b.x, e.y - b.y) <= aswReach(b) + e.length * 0.32)) {
      burstAsw(g, b);
      continue;
    }
    if (!b.friendly) {
      const flak = (b.shell === "aa" || b.aa) && b.kind !== "torp" && b.kind !== "etorp" && b.kind !== "bomb";
      if (flak) {
        for (const wing of g.squad) {
          if (!wing.alive) continue;
          if (Math.hypot(wing.x - b.x, wing.y - b.y) > 16 + b.r) continue;
          hurtWing(g, wing, b.dmg * 1.35);
          b.alive = false;
          break;
        }
      }
      if (!b.alive) continue;
      const pad = b.kind === "etorp" || b.kind === "bomb" ? 8 : 4;
      if (b.grace <= 0 && hullClearance(p.x, p.y, p.yaw, b.x, b.y, playerSpec(g)) < pad) {
        const spec = playerSpec(g);
        const f = fwd(p.yaw);
        const ly = -((b.x - p.x) * f.x + (b.y - p.y) * f.y);
        const zone = zoneOf(ly, spec.length);
        const flood = b.kind === "etorp" || b.kind === "torp";
        let fire = false;
        const onCitadel = zone === "citadel";
        let dmg = b.dmg;
        const flak = (b.shell === "aa" || b.aa) && b.kind !== "bomb" && b.kind !== "torp" && b.kind !== "etorp";
        if (flak) {
          burstAa(g, b);
          hurtPlayer(g, b.dmg * 0.1, "hull", { fire: false, ly });
          continue;
        }
        if (!flood && b.kind !== "bomb" && b.caliber > 0) {
          const n = hullNormal(p.x, p.y, p.yaw, b.x, b.y, spec);
          const plate = hitPlate(g.play?.plate ?? 16, g.play?.belt ?? 0, onCitadel) * p[zone];
          const outcome = armorOutcome(g, b, { belt: plate, air: false, sub: false } as Enemy, n.x, n.y, plate);
          const pay = shellPay(b, outcome);
          if (outcome === "bounce" || pay.dmg <= 0) {
            floatText(g, b.x, b.y, outcome === "bounce" ? "ricochet" : "blindage", "#d7f3f6");
            spark(g, b.x, b.y, -b.vx * 0.04, -b.vy * 0.04, "#d7f3f6");
            b.alive = false;
            continue;
          }
          dmg = pay.dmg;
          fire = pay.fire && (shellOf(b) === "he" || b.h2 > 0);
        } else if (!flood && (shellOf(b) === "he" || b.h2 > 0)) fire = true;
        if (flood && onCitadel) dmg *= tdsFactor(g.play?.tds ?? 0);
        if (b.kind === "etorp") boom(g, b.x, b.y, 1.15, "water", "torp");
        else if (b.kind === "bomb") boom(g, b.x, b.y, 1.05, "fire", "bomb");
        hurtPlayer(g, dmg, "hull", { fire, flood: flood ? 0.3 : false, ly });
        if (b.alive) b.alive = false;
        continue;
      }
    } else {
      for (const e of g.enemies) {
        if (!e.alive) continue;
        if (e.air && (b.kind === "torp" || b.kind === "etorp" || b.kind === "bomb" || !b.aa)) continue;
        if (e.sub && !b.asw) {
          const torpHit = b.friendly && b.kind === "torp" && rank(g.levels.aim, 3) >= 2 && radarSeen(g, e);
          if (!torpHit) continue;
        }
        if (!e.air && !e.sub && b.asw) continue;
        const hit = hullClosest(e, b.x, b.y);
        if (hit.d > hit.limit + b.r) continue;
        if (b.grace > 0) continue;
        const nx = hit.nx;
        const ny = hit.ny;
        const onCitadel = hit.t > 0.22 && hit.t < 0.78;
        const plate = hitPlate(e.plate || 16, beltOf(e), onCitadel);
        if ((b.shell === "aa" || b.aa) && b.kind !== "bomb" && b.kind !== "torp" && !e.air) {
          burstAa(g, b);
          break;
        }
        const outcome = armorOutcome(g, b, e, nx, ny, plate);
        if (outcome === "bounce" && b.h2 > 0 && b.bounces > 0 && b.caliber >= 37) {
          b.bounces -= 1;
          const sp = Math.hypot(b.vx, b.vy) || 1;
          const dot = b.vx * nx + b.vy * ny;
          b.vx -= 2 * dot * nx;
          b.vy -= 2 * dot * ny;
          b.vx *= 0.86;
          b.vy *= 0.86;
          b.x += nx * 6;
          b.y += ny * 6;
          b.grace = 0.12;
          floatText(g, b.x, b.y, "ricochet", "#d7f3f6");
          spark(g, b.x, b.y, b.vx * 0.1, b.vy * 0.1, "#f2d39a");
          sfx(g, "skip");
          continue;
        }
        const vsAir = e.air && (shellOf(b) === "aa" || b.aa);
        const pay = vsAir ? { dmg: b.dmg, fire: false } : b.h2 > 0 ? { dmg: b.dmg, fire: true } : shellPay(b, outcome);
        if (!vsAir && (outcome === "bounce" || pay.dmg <= 0)) {
          floatText(g, b.x, b.y, outcome === "bounce" ? "ricochet" : "blindage", "#d7f3f6");
          spark(g, b.x, b.y, nx * 20, ny * 20, "#d7f3f6");
          b.alive = false;
          break;
        }
        let dmg = pay.dmg;
        if (b.kind === "torp") {
          const soak = onCitadel ? tdsFactor(e.tds || 0) : 1;
          dmg *= soak;
          e.leak += (b.h0 > 0 ? 1.8 : 0.35) * soak * (1 + hardPct(g.levels.theavy, 5));
        }
        e.hp -= dmg;
        e.flash = 0.08;
        if (pay.fire) e.fires = Math.min(5, e.fires + 1);
        if (b.kind === "bomb") e.fires = Math.min(5, e.fires + 1);
        if (b.splash > 0 && shellOf(b) === "he") {
          for (const o of g.enemies) {
            if (!o.alive || o === e) continue;
            if (o.air && !b.aa) continue;
            if (o.sub && !b.asw) continue;
            if (!o.air && !o.sub && b.asw) continue;
            if (Math.hypot(o.x - b.x, o.y - b.y) < b.splash) o.hp -= dmg * 0.2;
          }
        }
        if (e.hp <= 0) killEnemy(g, e);
        else sfx(g, "hit");
        b.alive = false;
        const flak = b.aa ? (b.caliber >= 60 ? 1.05 : 0.42) : 0;
        const art = b.h2 > 0 ? "skip" : b.kind === "torp" ? "torp" : b.kind === "bomb" ? "bomb" : b.asw ? "asw" : b.shell ?? (b.aa ? "aa" : b.kind === "shell" || b.main ? "ap" : b.kind === "flak" ? "he" : undefined);
        const scale = b.h2 > 0 ? 1.1 : b.kind === "torp" || b.kind === "bomb" || b.asw ? 1.05 : flak || (b.main ? 0.85 : b.kind === "flak" ? 0.48 : 0.28);
        boom(g, b.x, b.y, scale, b.kind === "torp" ? "water" : b.aa ? "flak" : b.asw ? "water" : "fire", art, b.caliber);
        break;
      }
    }
  }
  g.bullets = g.bullets.filter((b) => b.alive);
}

function tickWorld(g: Game, dt: number) {
  g.decor += dt;
  if (g.bannerT > 0) g.bannerT -= dt;
  if (g.bannerT <= 0) g.banner = "";
  g.shake = Math.max(0, g.shake - dt * 1.6);
  for (const particle of g.particles) {
    if (!particle.alive) continue;
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    if (particle.life <= 0) particle.alive = false;
  }
  for (const f of g.floats) {
    f.life -= dt;
    f.y += f.vy * dt;
  }
  g.floats = g.floats.filter((f) => f.life > 0);
  for (const b of g.booms) b.life -= dt;
  g.booms = g.booms.filter((b) => b.life > 0);
  for (const r of g.rings) r.life -= dt;
  g.rings = g.rings.filter((r) => r.life > 0);
  tickFoam(g, dt);
}

const foamCursor = new Map<number, { x: number; y: number }>();

function wakeBeam(len: number) {
  if (len <= CLASS_LENGTH.DD + 8) return len * 0.12;
  if (len <= CLASS_LENGTH.CL + 8) return len * 0.145;
  if (len <= CLASS_LENGTH.CA + 8) return len * 0.16;
  return len * 0.18;
}

/** Taille du sprite de sillage, adaptée à la coque. Court, pour suivre le virage. */
export function wakeSpan(kind: "main" | "narrow", len: number, pace: number) {
  const beam = wakeBeam(len);
  const grow = 0.82 + 0.35 * Math.min(1, pace);
  const along = Math.max(16, Math.min(34, len * 0.11));
  if (kind === "narrow") return { dw: along * 1.15, dh: beam * 0.95 * grow };
  return { dw: along, dh: beam * 1.85 * grow };
}

function layFoam(g: Game, id: number, x: number, y: number, yaw: number, vx: number, vy: number, len: number) {
  const nose = fwd(yaw);
  const ahead = vx * nose.x + vy * nose.y;
  if (ahead < 12) {
    foamCursor.delete(id);
    for (const foam of g.foams) if (foam.id === id && foam.head) foam.head = false;
    return;
  }
  const pace = Math.min(1.35, ahead / 78);
  const sternX = x - nose.x * len * 0.38;
  const sternY = y - nose.y * len * 0.38;
  const step = Math.max(8, wakeSpan("main", len, pace).dw * 0.42);
  const prev = foamCursor.get(id);
  const moved = !prev || Math.hypot(sternX - prev.x, sternY - prev.y) >= step;
  if (!moved) {
    let held = false;
    for (const foam of g.foams) {
      if (foam.id !== id || !foam.head) continue;
      foam.x = sternX;
      foam.y = sternY;
      foam.dx = nose.x;
      foam.dy = nose.y;
      foam.life = foam.max;
      foam.pace = pace;
      held = true;
    }
    if (held) return;
  } else {
    for (const foam of g.foams) if (foam.id === id && foam.head) foam.head = false;
    foamCursor.set(id, { x: sternX, y: sternY });
  }
  const trail = len * (0.55 + 2.1 * Math.min(1, pace));
  const life = Math.max(0.4, trail / Math.max(22, ahead));
  const drop = (kind: Foam["kind"]) => {
    g.foams.push({ x: sternX, y: sternY, dx: nose.x, dy: nose.y, life, max: life, len, pace, kind, id, head: true });
  };
  drop("main");
  if (len <= CLASS_LENGTH.CA + 6 && pace > 0.4) drop("narrow");
  if (g.foams.length > 900) g.foams.splice(0, g.foams.length - 900);
}

function tickFoam(g: Game, dt: number) {
  for (const foam of g.foams) foam.life -= dt;
  g.foams = g.foams.filter((foam) => foam.life > 0);
  if (g.mode !== "play") return;
  const p = g.player;
  layFoam(g, 0, p.x, p.y, p.yaw, p.vx, p.vy, playLen(g));
  for (const e of g.enemies) {
    if (!e.alive || e.air || e.sub) continue;
    layFoam(g, e.id, e.x, e.y, e.yaw, e.vx, e.vy, e.length || 150);
  }
}

function laySmoke(g: Game, owner: number, x: number, y: number, yaw: number, grow: boolean) {
  const f = fwd(yaw);
  g.smokes.push({ x: x - f.x * 28, y: y - f.y * 28, r: 84, life: 40, max: 40, owner, grow });
  if (g.smokes.length > 420) g.smokes.splice(0, g.smokes.length - 420);
}

function sweepHit(prev: number, now: number, ang: number) {
  const tau = Math.PI * 2;
  const norm = (v: number) => ((v % tau) + tau) % tau;
  const a = norm(ang);
  const p0 = norm(prev);
  const p1 = norm(now);
  if (p1 >= p0) return a >= p0 && a < p1;
  return a >= p0 || a < p1;
}

function tickRadar(g: Game, dt: number) {
  const omega = (Math.PI * 2) / 4.5;
  const prev = g.radarSweep;
  g.radarSweep += omega * dt;
  const range = radarRange(g);
  if (range <= 0) return;
  const p = g.player;
  for (const e of g.enemies) {
    if (!e.alive || e.air) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    if (dx * dx + dy * dy > range * range) continue;
    if (sweepHit(prev, g.radarSweep, Math.atan2(dx, -dy))) e.radarTil = g.time + 4.5;
  }
}

function tickSmoke(g: Game, dt: number) {
  for (const s of g.smokes) s.life -= dt;
  g.smokes = g.smokes.filter((s) => s.life > 0);
  for (const f of g.flares) {
    f.life -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.life <= 0 || Math.hypot(f.x - f.tx, f.y - f.ty) < 28) {
      g.smokes = g.smokes.filter((s) => s.owner === 0 || Math.hypot(s.x - f.x, s.y - f.y) > 200);
      f.life = -1;
    }
  }
  g.flares = g.flares.filter((f) => f.life > 0);
  if (playerClass(g) === "DD") {
    const lv = rank(g.levels.smoke, 3);
    const grow = lv >= 2;
    const span = lv >= 2 ? 12 : lv === 1 ? 11 : 10;
    if (g.smokeLeft > 0) {
      g.smokeLeft -= dt;
      g.smokeDrop -= dt;
      if (g.smokeDrop <= 0) {
        g.smokeDrop = 0.42;
        laySmoke(g, 0, g.player.x, g.player.y, g.player.yaw, grow);
      }
    } else {
      g.smokeCd -= dt;
      if (g.smokeCd <= 0) {
        g.smokeLeft = span;
        g.smokeCd = 30;
        g.smokeDrop = 0;
      }
    }
    if (lv >= 3) {
      g.flareCd -= dt;
      if (g.flareCd <= 0) {
        let best: Smoke | null = null;
        let bestD = 7000;
        for (const s of g.smokes) {
          if (s.owner === 0) continue;
          const d = Math.hypot(s.x - g.player.x, s.y - g.player.y);
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
        if (best) {
          const dx = best.x - g.player.x;
          const dy = best.y - g.player.y;
          const d = Math.hypot(dx, dy) || 1;
          const sp = 520;
          g.flares.push({ x: g.player.x, y: g.player.y, vx: (dx / d) * sp, vy: (dy / d) * sp, tx: best.x, ty: best.y, life: d / sp + 0.05 });
          g.flareCd = 1.8;
        }
      }
    }
  }
  for (const e of g.enemies) {
    if (!e.alive || e.air || e.sub || e.kind !== "destroyer") continue;
    if (e.smokeLeft > 0) {
      e.smokeLeft -= dt;
      e.smokeDrop -= dt;
      if (e.smokeDrop <= 0) {
        e.smokeDrop = 0.42;
        laySmoke(g, e.id, e.x, e.y, e.yaw, false);
      }
    } else {
      e.smokeCd -= dt;
      if (e.smokeCd <= 0) {
        e.smokeLeft = 10;
        e.smokeCd = 30;
        e.smokeDrop = 0;
      }
    }
  }
  tickRadar(g, dt);
}

export function step(g: Game, dt: number, input: InputState) {
  if (g.mode === "menu") {
    g.decor += dt;
    g.player.yaw += dt * 0.15;
    return;
  }
  if (g.mode === "pause" || g.mode === "level" || g.mode === "dead") {
    g.decor += dt;
    if (g.mode === "dead") {
      for (const b of g.booms) b.life -= dt;
      g.booms = g.booms.filter((b) => b.life > 0);
    }
    return;
  }
  g.time += dt;
  movePlayer(g, dt, input);
  for (const item of g.pickups) {
    if (!item.alive) continue;
    item.life -= dt;
    if (item.life <= 0) {
      item.alive = false;
      continue;
    }
    if (Math.hypot(item.x - g.player.x, item.y - g.player.y) < 42 && item.kind === "Cx") {
      item.alive = false;
      g.extraGuns += 1;
      floatText(g, g.player.x, g.player.y - 18, `Canon ${g.extraGuns}`, "#f2d39a");
      sfx(g, "pickup");
    }
  }
  g.pickups = g.pickups.filter((item) => item.alive);
  tickAvaries(g, dt);
  if (g.mode !== "play") return;
  g.spawnAcc -= dt * spawnPace(g.time);
  if (g.spawnAcc <= 0) {
    const tier = enemyTier(g.time) as 1 | 2 | 3 | 4;
    const wave = rollWave(tier, (id) => g.roster.some((ship) => ship.id === id));
    spawnWave(g, wave.units, tier);
    g.spawnAcc = Math.max(1.2, wave.block);
  }
  const gate = g.raidGate;
  if (gate < 4 && g.time >= [225, 450, 675, 900][gate]) {
    const bosses = bossUnits(gate).map((unit) => ({ ...unit, mark: "boss" as const }));
    spawnWave(g, bosses);
    g.raidGate = gate + 1;
    g.banner = BOSS_GATES[gate]?.banner || bosses.map((unit) => unit.name).join(" · ").toUpperCase();
    g.bannerT = 3.2;
    const bossBlock = bosses.reduce((n, unit) => n + unit.block, 0) * (bosses.length > 1 ? 1.2 : 1);
    g.spawnAcc = Math.max(g.spawnAcc, bossBlock);
    sfx(g, "alarm");
  }
  moveEnemies(g, dt);
  if (g.play) tickPlayGuns(g, dt);
  tickTorps(g, dt);
  tickAsm(g, dt);
  tickSmoke(g, dt);
  tickPlanes(g, dt);
  moveBullets(g, dt);
  tickWorld(g, dt);
  g.enemies = g.enemies.filter((e) => e.alive || e.flash > 0);
}

export function snapshot(g: Game): Snap {
  const boss = g.enemies.find((e) => e.alive && e.kind === "boss");
  return {
    mode: g.mode,
    hp: g.player.hp,
    maxHp: g.player.maxHp,
    xp: g.xp,
    xpNeed: xpNeed(g.level),
    level: g.level,
    shipName: shipName(g),
    shipId: g.play?.id ?? "",
    time: g.time,
    enemyTier: enemyTier(g.time),
    kills: g.kills,
    tally: { ...g.tally },
    bestTime: g.bestTime,
    bestKills: g.bestKills,
    newRecord: g.newRecord,
    weapons: WEAPON_IDS.filter((id) => g.levels[id] > 0).map((id) => ({
      id,
      short: CATALOG[id].short,
      level: g.levels[id],
    })),
    loadout: WEAPON_IDS.map((id) => ({
      id,
      name: CATALOG[id].name,
      short: CATALOG[id].short,
      level: g.levels[id],
      max: CATALOG[id].max,
    })),
    bonuses: [],
    bunker: g.bunker,
    choices: g.choices,
    levelNote: g.levelNote,
    bossRatio: boss ? boss.hp / boss.maxHp : 0,
    banner: g.bannerT > 0 ? g.banner : "",
    hintMove: g.mode === "play" && g.hintUntil > 0,
    muted: g.muted,
    throttle: g.player.throttle,
    speed: g.player.speed,
    fires: g.player.fires,
    flood: g.player.flood,
    repairCd: g.repairCd,
    repairOn: g.repairLeft > 0,
    helm: g.helm,
    gas: g.gas,
    sealed: g.sealed,
    structure: {
      bow: g.player.bow,
      citadel: g.player.citadel,
      stern: g.player.stern,
      floodBow: g.player.floodBow,
      floodCit: g.player.floodCit,
      floodStern: g.player.floodStern,
      fireBow: g.player.fireBow,
      fireCit: g.player.fireCit,
      fireStern: g.player.fireStern,
    },
    cause: g.cause,
    radar: {
      on: radarRange(g) > 0 && g.mode === "play",
      range: radarRange(g),
      sweep: g.radarSweep,
      blips: g.enemies
        .filter((e) => e.alive && !e.air)
        .map((e) => ({ x: e.x - g.player.x, y: e.y - g.player.y, sub: e.sub, seen: radarSeen(g, e) }))
        .filter((b) => b.x * b.x + b.y * b.y <= Math.max(1, radarRange(g)) ** 2),
    },
  };
}
