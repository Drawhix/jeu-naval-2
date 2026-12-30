import type { WeaponId } from "@/game/types";

/** Ligne d'évolution. CL et CA partagent la même ligne. */
export type EvoLine = "DD" | "CL" | "BB" | "CV";

export type EvoTag =
  | "ASW"
  | "To"
  | "As"
  | "Ro"
  | "Vi"
  | "Ta"
  | "Aa"
  | "Pe"
  | "Cp"
  | "Cs"
  | "Pr"
  | "AV"
  | "Cx"
  | "AVB"
  | "AVA";

export interface EvoNeed {
  tag: EvoTag;
  n: number;
  /** Vrai seulement pour un seuil chiffré (AV+3) ou un Cx. Le reste décrit la voie, sans bloquer. */
  must: boolean;
}

export interface EvoShip {
  id: string;
  name: string;
  tier: 2 | 3 | 4;
  line: EvoLine;
  /** Ligne d'où l'on peut arriver, si ce n'est pas la même. */
  from?: EvoLine;
  needs: EvoNeed[];
}

export interface EvoState {
  level: number;
  evoTier: 1 | 2 | 3 | 4;
  line: EvoLine | "";
  levels: Record<WeaponId, number>;
  extraGuns: number;
  ava: boolean;
  avb: boolean;
}

const req = (spec: string): EvoNeed[] =>
  spec.split(",").map((part) => {
    const m = part.trim().match(/^([A-Za-z]+)(?:\+(\d+))?$/);
    const tag = (m?.[1] === "ASM" ? "ASW" : m?.[1] || "As") as EvoTag;
    const numbered = Boolean(m?.[2]);
    return { tag, n: numbered ? Number(m?.[2]) : 1, must: numbered || tag === "Cx" };
  });

/** Arbre demandé : niveau 5 vers le T2, 10 vers le T3, 15 vers le T4. */
export const EVOLUTIONS: EvoShip[] = [
  { id: "bourrasque", name: "Bourrasque", tier: 2, line: "DD", needs: req("As,To,Aa") },
  { id: "jaguar", name: "Jaguar", tier: 2, line: "DD", needs: req("Vi,Cs,Cp") },
  { id: "duguay-trouin", name: "Duguay-Trouin", tier: 2, line: "CL", needs: req("As,Cs") },
  { id: "emile-bertin", name: "Émile Bertin", tier: 2, line: "CL", needs: req("Vi,Ro") },
  { id: "duquesne", name: "Duquesne", tier: 2, line: "CL", needs: req("Ta,Cp,Pe") },
  { id: "normandie", name: "Normandie", tier: 2, line: "BB", needs: req("Cx+1,Cp,Cs") },
  { id: "courbet", name: "Courbet", tier: 2, line: "BB", needs: req("As,Vi,Ro") },
  { id: "bretagne", name: "Bretagne", tier: 2, line: "BB", needs: req("Ta,Aa,Pe") },
  { id: "le-maille-breze", name: "Le Maillé-Brézé", tier: 3, line: "DD", needs: req("Aa,ASW") },
  { id: "le-fantasque", name: "Le Fantasque", tier: 3, line: "DD", needs: req("Cp,Pe,Pr") },
  { id: "le-terrible", name: "Le Terrible", tier: 3, line: "DD", needs: req("Vi,Ro") },
  { id: "le-hardi", name: "Le Hardi", tier: 3, line: "DD", needs: req("To,As") },
  { id: "la-galissonniere", name: "La Galissonnière", tier: 3, line: "CL", needs: req("To,Vi,Ro") },
  { id: "de-grasse", name: "De Grasse", tier: 3, line: "CL", needs: req("As,Cs") },
  { id: "suffren", name: "Suffren", tier: 3, line: "CL", needs: req("Aa,Pr") },
  { id: "algerie", name: "Algérie", tier: 3, line: "CL", needs: req("Ta,Cp,Pe") },
  { id: "dunkerque", name: "Dunkerque", tier: 3, line: "BB", needs: req("Vi,Ro") },
  { id: "strasbourg", name: "Strasbourg", tier: 3, line: "BB", needs: req("Cs,As") },
  { id: "lyon", name: "Lyon", tier: 3, line: "BB", needs: req("Cx+1,Cp,Ta") },
  { id: "bearn", name: "Béarn", tier: 3, line: "CV", from: "BB", needs: req("AV+3") },
  { id: "mogador", name: "Mogador", tier: 4, line: "DD", needs: req("Cp,Cs,Vi,Pr,Pe") },
  { id: "cassarde", name: "Cassarde", tier: 4, line: "DD", needs: req("Aa,ASW,To,As") },
  { id: "bayard", name: "Bayard", tier: 4, line: "CL", needs: req("Cs,To") },
  { id: "colbert", name: "Colbert", tier: 4, line: "CL", needs: req("As,Aa") },
  { id: "saint-louis", name: "Saint-Louis", tier: 4, line: "CL", needs: req("Vi,Pr,Ro") },
  { id: "brest", name: "Brest", tier: 4, line: "CL", needs: req("Cx+1,Ta,Cp,Pe") },
  { id: "richelieu", name: "Richelieu", tier: 4, line: "BB", needs: req("Vi,Ro") },
  { id: "jean-bart", name: "Jean Bart", tier: 4, line: "BB", needs: req("Cp,Pe") },
  { id: "gascogne", name: "Gascogne", tier: 4, line: "BB", needs: req("Pr,As") },
  { id: "clemenceau", name: "Clemenceau", tier: 4, line: "BB", needs: req("Aa,Cs") },
  { id: "flandre", name: "Flandre", tier: 4, line: "BB", needs: req("Cx+2,Ta") },
  { id: "joffre", name: "Joffre", tier: 4, line: "CV", needs: req("AVB") },
  { id: "painleve", name: "Painlevé", tier: 4, line: "CV", needs: req("AVA") },
  { id: "amiral-lartigue", name: "Amiral Lartigue", tier: 4, line: "CV", from: "CL", needs: req("Cx+2,Cp") },
];

const GATE: Record<1 | 2 | 3, number> = { 1: 5, 2: 10, 3: 15 };

/** La cadence d'une catégorie compte pour moitié, sauf quand le prérequis est As. */
export function evoScore(g: EvoState, tag: EvoTag): number {
  const L = g.levels;
  const half = (n: number) => n * 0.5;
  switch (tag) {
    case "ASW":
      return L.asm;
    case "To":
      return L.tguide + L.theavy + half(L.tfast);
    case "As":
      return L.rofMain + L.rofSec + L.tfast;
    case "Ro":
      return L.helm;
    case "Vi":
      return L.speed;
    case "Ta":
      return L.hull + L.regen;
    case "Aa":
      return L.aa;
    case "Pe":
      return L.pen;
    case "Cp":
      return L.powMain + half(L.rofMain);
    case "Cs":
      return L.powSec + half(L.rofSec);
    case "Pr":
      return L.aim;
    case "AV":
      return L.wings;
    case "Cx":
      return g.extraGuns;
    case "AVB":
      return g.avb ? 1 : 0;
    case "AVA":
      return g.ava ? 1 : 0;
    default:
      return 0;
  }
}

function isGate(need: EvoNeed) {
  return need.tag === "Cx" || need.tag === "AV" || need.tag === "AVB" || need.tag === "AVA";
}

function gatesMet(g: EvoState, ship: EvoShip) {
  return ship.needs.filter(isGate).every((need) => evoScore(g, need.tag) + 1e-6 >= need.n);
}

/** Somme de tous les prérequis du navire. Le plus gros total l'emporte. */
export function evoTotal(g: EvoState, ship: EvoShip) {
  return ship.needs.reduce((sum, need) => sum + evoScore(g, need.tag), 0);
}

function pool(g: EvoState, line: EvoLine) {
  const next = (g.evoTier + 1) as 2 | 3 | 4;
  return EVOLUTIONS.filter((ship) => {
    if (ship.tier !== next) return false;
    // Depuis le Béarn, Lartigue suit le cumul classique. Depuis les CL, c'est l'exception AV+5.
    if (ship.id === "amiral-lartigue") return line === "CV";
    if (ship.from) return ship.from === line;
    return ship.line === line;
  });
}

/** Béarn si BB et AV+3. Amiral Lartigue si CL-CA et AV+5. Le reste du cumul ne compte pas. */
export function evoPriority(g: EvoState, line: EvoLine): EvoShip | null {
  const next = g.evoTier + 1;
  if (line === "BB" && next === 3 && evoScore(g, "AV") >= 3) {
    return EVOLUTIONS.find((ship) => ship.id === "bearn") ?? null;
  }
  if (line === "CL" && next === 4 && evoScore(g, "AV") >= 5) {
    return EVOLUTIONS.find((ship) => ship.id === "amiral-lartigue") ?? null;
  }
  return null;
}

/** Navires possibles, du total le plus haut au plus bas. */
export function evoRanked(g: EvoState, line: EvoLine): EvoShip[] {
  return pool(g, line)
    .filter((ship) => gatesMet(g, ship))
    .sort((a, b) => evoTotal(g, b) - evoTotal(g, a));
}

/** Navire de la ligne dont le cumul des prérequis est le plus haut. Cx, AV, AVB et AVA restent des seuils. */
export function evoAuto(g: EvoState, line: EvoLine): EvoShip | null {
  return evoPriority(g, line) ?? evoRanked(g, line)[0] ?? null;
}

export function evoDue(g: EvoState) {
  if (g.evoTier >= 4) return false;
  const tier = g.evoTier as 1 | 2 | 3;
  return g.level >= GATE[tier];
}

export function lineLabel(line: EvoLine) {
  if (line === "DD") return "Destroyers";
  if (line === "CL") return "Croiseurs";
  if (line === "BB") return "Cuirassés";
  return "Porte-avions";
}
