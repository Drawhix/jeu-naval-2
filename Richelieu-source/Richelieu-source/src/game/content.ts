import type { WeaponId } from "@/game/types";

const HARD5 = [5, 10, 15, 20, 30];
const HARD3 = [8, 16, 26];
const SOFT5 = [4, 8, 12, 17, 22];
const SOFT3 = [8, 15, 22];
const REP5 = [12, 22, 34, 46, 58];

function at(table: number[], n: number) {
  return table[Math.max(0, Math.min(table.length - 1, n - 1))] ?? 0;
}

function plus(n: number, table: number[], what: string) {
  return `${what} +${at(table, n)} % de la valeur de base.`;
}

function minus(n: number, table: number[], what: string) {
  return `${what} −${at(table, n)} % de la valeur de base.`;
}

export const WEAPON_IDS: WeaponId[] = [
  "asm",
  "tguide",
  "tfast",
  "theavy",
  "rofMain",
  "powMain",
  "pen",
  "rofSec",
  "powSec",
  "helm",
  "speed",
  "regen",
  "hull",
  "repair",
  "aim",
  "smoke",
  "aa",
  "wings",
  "powFight",
  "powBomb",
  "powSkip",
  "powTPlane",
  "planeRep",
  "fireproof",
  "unsink",
  "ram",
];

export interface Spec {
  name: string;
  short: string;
  max: number;
  line: (next: number) => string;
}

export const CATALOG: Record<WeaponId, Spec> = {
  asm: {
    name: "Grenades ASM",
    short: "ASM",
    max: 3,
    line: (n) =>
      n <= 1
        ? "Trois grenades en éventail derrière le navire. Repérage des sous-marins à 2000."
        : n === 2
          ? "Grenades envoyées sur les sous-marins jusqu'à 3000. Repérage à 4000."
          : "Un avion lâche des grenades jusqu'à 8000. Les avions alliés repèrent à 1000.",
  },
  tguide: {
    name: "Torpille autoguidée",
    short: "Guidage",
    max: 3,
    line: (n) => plus(n, HARD3, "Portée et guidage des torpilles."),
  },
  tfast: {
    name: "Torpille rapide",
    short: "Torp. vite",
    max: 5,
    line: (n) => `${plus(n, SOFT5, "Vitesse des torpilles.")} ${minus(n, HARD5, "Rechargement")}`,
  },
  theavy: {
    name: "Torpille lourde",
    short: "Torp. lourde",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts et inondation des torpilles."),
  },
  rofMain: {
    name: "Cadence des canons principaux",
    short: "Cadence princ.",
    max: 3,
    line: (n) => minus(n, HARD3, "Rechargement des tourelles principales."),
  },
  powMain: {
    name: "Puissance des canons principaux",
    short: "Puissance princ.",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des canons principaux."),
  },
  pen: {
    name: "Pénétration",
    short: "Pénétration",
    max: 3,
    line: (n) => plus(n, HARD3, "Pénétration de tous les canons."),
  },
  rofSec: {
    name: "Cadence des canons secondaires",
    short: "Cadence sec.",
    max: 3,
    line: (n) => minus(n, HARD3, "Rechargement des secondaires et des casemates."),
  },
  powSec: {
    name: "Puissance des canons secondaires",
    short: "Puissance sec.",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des secondaires et des casemates."),
  },
  helm: {
    name: "Vitesse du gouvernail",
    short: "Gouvernail",
    max: 3,
    line: (n) => plus(n, SOFT3, "Vitesse de rotation."),
  },
  speed: {
    name: "Vitesse",
    short: "Vitesse",
    max: 5,
    line: (n) => plus(n, SOFT5, "Vitesse et accélération."),
  },
  regen: {
    name: "Régénération",
    short: "Régén.",
    max: 3,
    line: (n) => plus(n, HARD3, "Régénération."),
  },
  hull: {
    name: "Points de vie",
    short: "PV",
    max: 5,
    line: (n) => plus(n, HARD5, "Points de vie."),
  },
  repair: {
    name: "Réparation",
    short: "Répar.",
    max: 3,
    line: (n) => `${plus(n, HARD3, "Soin du colmatage.")} ${minus(n, HARD3, "Délai")}`,
  },
  aim: {
    name: "Précision",
    short: "Précision",
    max: 3,
    line: (n) =>
      `${plus(n, HARD3, "Précision et portée.")} Projectiles +${at(SOFT3, n)} %. ${
        n <= 1
          ? "Écho radar 4000 : l'aiguille révèle navires et sous-marins, même dans la fumée ou sous l'eau."
          : n === 2
            ? "Écho radar 8000. Les torpilles touchent toute cible repérée, sous-marins compris."
            : "Écho radar 12000. Verrouillage des torpilles +100 % sur les cibles repérées."
      }`,
  },
  smoke: {
    name: "Booster de fumigène",
    short: "Fumigène",
    max: 3,
    line: (n) =>
      n <= 1
        ? "Le nuage est projeté 10 % plus longtemps."
        : n === 2
          ? "Projection +20 %. Le nuage grossit jusqu'à 50 % en se dissipant."
          : "Bâtons incandescents : dissipent la fumée ennemie jusqu'à 7000.",
  },
  aa: {
    name: "DCA",
    short: "DCA",
    max: 5,
    line: (n) => `${plus(n, HARD5, "Dégâts et explosion de la DCA.")} ${minus(n, HARD5, "Rechargement")}`,
  },
  wings: {
    name: "Avions",
    short: "Avions",
    max: 5,
    line: (n) =>
      `+${n} avion de chaque type sur un porte-avions. Hors porte-avions, +${n} chasseur.`,
  },
  powFight: {
    name: "Puissance chasseur",
    short: "Chasseurs",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des chasseurs."),
  },
  powBomb: {
    name: "Puissance bombardier",
    short: "Bombardiers",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des bombardiers."),
  },
  powSkip: {
    name: "Puissance bombardier à ricochet",
    short: "Ricochet",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des bombardiers à ricochet."),
  },
  powTPlane: {
    name: "Puissance torpilleur",
    short: "Torpilleurs",
    max: 5,
    line: (n) => plus(n, HARD5, "Dégâts des avions torpilleurs."),
  },
  planeRep: {
    name: "Remplacement accéléré",
    short: "Remplacement",
    max: 5,
    line: (n) => minus(n, REP5, "Délai pour remplacer un avion abattu."),
  },
  fireproof: {
    name: "Ignifugé",
    short: "Ignifugé",
    max: 3,
    line: (n) => `${plus(n, HARD3, "Réduction du risque et des dégâts d'incendie.")} Extinction plus courte.`,
  },
  unsink: {
    name: "Insubmersible",
    short: "Insubmersible",
    max: 3,
    line: (n) => plus(n, HARD3, "Réduction du risque, des dégâts et de l'eau embarquée."),
  },
  ram: {
    name: "Éperonnage",
    short: "Éperon",
    max: 3,
    line: (n) => minus(n, HARD3, "Dégâts subis au contact."),
  },
};

export const BONUS_LABEL: Record<"D" | "L" | "B" | "S" | "M", string> = {
  D: "DOUBLE",
  L: "LASER",
  B: "BLOCKHAUS",
  S: "VITESSE",
  M: "AIMANT",
};