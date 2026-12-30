import type { EnemyKind } from "@/game/types";

export type RaidRole = "DD" | "CL" | "CA" | "BB" | "CV" | "SS" | "bomb" | "torp" | "fight";

export interface RaidUnit {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  role: RaidRole;
  kind: EnemyKind;
  air: boolean;
  sub: boolean;
  belt: number;
  hold: number;
  xp: number;
  /** 0 = reprendre les points de vie du navire enregistré. */
  hp: number;
  /** 0 = reprendre la vitesse du navire. Les avions sont déjà en pixels par seconde. */
  speed: number;
  sprite: string;
  block: number;
  mark: "" | "bb" | "cv" | "boss";
  length: number;
}

const BLOCK: Record<RaidRole, number> = {
  torp: 3,
  bomb: 1,
  fight: 2,
  DD: 10,
  SS: 15,
  CL: 15,
  CA: 30,
  BB: 55,
  CV: 65,
};

/** 32 nœuds = 86 px/s, donc 30 nœuds mettent 10 s à franchir cette distance. */
export const SPAWN_GAP = 86 * (30 / 32) * 10;

const WEIGHT: { role: RaidRole; w: number }[] = [
  { role: "DD", w: 6 },
  { role: "CL", w: 4 },
  { role: "CA", w: 2 },
  { role: "SS", w: 3 },
  { role: "bomb", w: 20 },
  { role: "torp", w: 6 },
  { role: "BB", w: 0.7 },
  { role: "CV", w: 0.2 },
];

const SHIP_EXTRA: { role: RaidRole; w: number }[] = [
  { role: "DD", w: 50 },
  { role: "CL", w: 25 },
  { role: "SS", w: 10 },
  { role: "CA", w: 10 },
  { role: "BB", w: 3 },
  { role: "CV", w: 2 },
];

const PLANE_EXTRA: { role: RaidRole; w: number }[] = [
  { role: "torp", w: 70 },
  { role: "bomb", w: 30 },
];

/** Un palier toutes les 3 min 45. */
export const TIER_AT = [0, 225, 450, 675];

export const BOSS_GATES: { at: number; ids: string[]; banner: string }[] = [
  { at: 225, ids: ["emden", "emden"], banner: "DEUX EMDEN" },
  { at: 450, ids: ["scharnhorst"], banner: "SCHARNHORST" },
  { at: 675, ids: ["bismarck"], banner: "BISMARCK" },
  { at: 900, ids: ["bismarck", "graf-zeppelin"], banner: "BISMARCK ET GRAF ZEPPELIN" },
];

const UNITS: RaidUnit[] = [
  unit("sms-dresden", "SMS Dresden", 1, "CL", "cruiser", false, false, 40, 155, 14, 0, 0, "", 150),
  unit("z1-leberecht-maass", "Z1 Leberecht Maass", 2, "DD", "destroyer", false, false, 12, 210, 10, 0, 0, "", 108),
  unit("emden", "Emden", 2, "CL", "cruiser", false, false, 40, 280, 14, 0, 0, "", 150),
  unit("admiral-graf-spee", "Admiral Graf Spee", 2, "CA", "cruiser", false, false, 140, 340, 22, 0, 0, "", 186),
  unit("fi-167-bomb", "Fieseler Fi 167", 2, "bomb", "bomber", true, false, 0, 0, 4, 70, 150, "/planes/fi-167.png", 54),
  unit("fi-167-torp", "Fieseler Fi 167", 2, "torp", "torpeur", true, false, 0, 220, 6, 90, 140, "/planes/fi-167.png", 54),
  unit("z23", "Z23", 3, "DD", "destroyer", false, false, 16, 210, 10, 0, 0, "", 108),
  unit("konigsberg", "Königsberg", 3, "CL", "cruiser", false, false, 50, 290, 14, 0, 0, "", 150),
  unit("prinz-eugen", "Prinz Eugen", 3, "CA", "cruiser", false, false, 80, 340, 22, 0, 0, "", 186),
  unit("scharnhorst", "Scharnhorst", 3, "BB", "boss", false, false, 320, 420, 40, 0, 0, "", 220, "bb"),
  unit("ju-87c", "Junkers Ju 87C", 3, "bomb", "stuka", true, false, 0, 0, 4, 80, 160, "/planes/ju-87c.png", 52),
  unit("z46", "Z46", 4, "DD", "destroyer", false, false, 16, 220, 10, 0, 0, "", 108),
  unit("nurnberg", "Nürnberg", 4, "CL", "cruiser", false, false, 50, 300, 14, 0, 0, "", 150),
  unit("deutschland", "Deutschland", 4, "CA", "cruiser", false, false, 100, 360, 22, 0, 0, "", 186),
  unit("bismarck", "Bismarck", 4, "BB", "boss", false, false, 350, 440, 40, 0, 0, "", 220, "bb"),
  unit("graf-zeppelin", "Graf Zeppelin", 4, "CV", "boss", false, false, 60, 520, 48, 0, 0, "", 220, "cv"),
  unit("bf-109t", "Messerschmitt Bf 109T", 4, "fight", "fighter", true, false, 0, 140, 5, 55, 180, "/planes/bf-109t.png", 46),
  unit("uboot-viic", "U-Boot Type VIIC", 2, "SS", "uboot", false, true, 16, 190, 12, 640, 17.7, "/ships/uboot-viic.png", 96),
  unit("uboot-viic", "U-Boot Type VIIC", 3, "SS", "uboot", false, true, 16, 190, 12, 780, 17.7, "/ships/uboot-viic.png", 96),
  unit("uboot-viic", "U-Boot Type VIIC", 4, "SS", "uboot", false, true, 16, 190, 12, 920, 17.7, "/ships/uboot-viic.png", 96),
];

function unit(
  id: string,
  name: string,
  tier: 1 | 2 | 3 | 4,
  role: RaidRole,
  kind: EnemyKind,
  air: boolean,
  sub: boolean,
  belt: number,
  hold: number,
  xp: number,
  hp: number,
  speed: number,
  sprite: string,
  length: number,
  mark: RaidUnit["mark"] = "",
): RaidUnit {
  return { id, name, tier, role, kind, air, sub, belt, hold, xp, hp, speed, sprite, block: BLOCK[role], length, mark };
}

export function enemyTier(time: number) {
  if (time >= TIER_AT[3]) return 4;
  if (time >= TIER_AT[2]) return 3;
  if (time >= TIER_AT[1]) return 2;
  return 1;
}

/** Vitesse d'apparition, continue.
 * +30 % à 0 min, puis chaque pourcentage jusqu'à +100 % à 10 min,
 * +200 % à 20 min, et ensuite +100 % toutes les 10 min. */
export function spawnPace(time: number) {
  const min = Math.max(0, time) / 60;
  const bonus = min <= 10 ? 30 + 7 * min : 100 + 10 * (min - 10);
  return 1 + bonus / 100;
}

/** Niveau 5 avant le premier boss si 85 % des ennemis du T1 sont coulés.
 * Ensuite la courbe reste linéaire : niveau 20 à 15 min en coulant 85 %. */
export function xpNeed(level = 0) {
  return level < 5 ? 44 : 66;
}

function pool(tier: number, role: RaidRole) {
  const direct = UNITS.filter((item) => item.tier === tier && item.role === role);
  if (direct.length || role !== "bomb") return direct;
  return UNITS.filter((item) => item.tier === tier && item.role === "fight");
}

function pickRole(rows: { role: RaidRole; w: number }[], tier: number) {
  const open = rows.filter((row) => pool(tier, row.role).length > 0);
  const sum = open.reduce((n, row) => n + row.w, 0);
  if (!sum) return null;
  let roll = Math.random() * sum;
  for (const row of open) {
    roll -= row.w;
    if (roll <= 0) return row.role;
  }
  return open[open.length - 1].role;
}

function pickUnit(tier: number, role: RaidRole, ready: (id: string) => boolean) {
  const list = pool(tier, role).filter((item) => item.air || item.sub || item.sprite || ready(item.id));
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

export function rollWave(tier: number, ready: (id: string) => boolean) {
  const firstRole = pickRole(WEIGHT, tier);
  const first = firstRole ? pickUnit(tier, firstRole, ready) : null;
  const units: RaidUnit[] = [];
  if (first) units.push(first);
  if (units.length && Math.random() < 0.5) {
    while (Math.random() < 0.5) {
      const role = pickRole(SHIP_EXTRA, tier);
      const extra = role ? pickUnit(tier, role, ready) : null;
      if (!extra) break;
      units.push(extra);
    }
    while (Math.random() < 0.7) {
      const role = pickRole(PLANE_EXTRA, tier);
      const extra = role ? pickUnit(tier, role, ready) : null;
      if (!extra) break;
      units.push(extra);
    }
  }
  const block = units.reduce((n, item) => n + item.block, 0) * (units.length > 1 ? 1.2 : 1);
  return { units, block };
}

export function bossUnits(index: number) {
  const gate = BOSS_GATES[index];
  if (!gate) return [];
  return gate.ids
    .map((id) => UNITS.find((item) => item.id === id))
    .filter((item): item is RaidUnit => !!item)
    .map((item) => ({ ...item, mark: "boss" as const, xp: item.xp + 8 }));
}
