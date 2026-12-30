import type { MarkKind } from "@/game/yard-paint";

export type ShellType = "ap" | "he" | "aa";
export type PlaneRole = "fighter" | "torpedo" | "bomber" | "skip" | "asw";

/** Navire composé dans l'outil planche. Le déblocage en partie viendra plus tard. */
export interface CustomMount {
  id: string;
  sourceId: string;
  kind: MarkKind;
  /** Catégories cumulables. Absent = uniquement `kind`. */
  kinds?: MarkKind[];
  /** Obus tiré, indépendant des catégories. */
  shell?: ShellType;
  /** Type d'avion si la pièce est une catapulte. Le premier sert de repli. */
  plane?: PlaneRole;
  /** Rôles cumulables d'un même avion. */
  planes?: PlaneRole[];
  src: string;
  w: number;
  h: number;
  /** Centre dans l'image de coque. */
  px: number;
  py: number;
  scale: number;
  /** Direction des tubes dans le dessin. 0 = haut. */
  artRest: number;
  /** Avant voulu. 0 = proue. */
  rest: number;
  /** Centre du secteur de tir, indépendant de l'avant. */
  sector: number;
  /** Ouverture totale du secteur, degrés, jusqu'à 360. */
  sweep: number;
  tubes: number;
  caliber: number;
  cooldown: number;
  /** Degrés par seconde. */
  turn: number;
  range: number;
  /** Demi-dispersion, degrés. */
  dispersion: number;
  shotSpeed: number;
  damage: number;
  /** La partie qui passe sous la coque est masquée. */
  underDeck?: boolean;
  /** Pivot, en pixels du dessin, depuis le centre du sprite. */
  pivotX?: number;
  pivotY?: number;
}

export interface CustomShip {
  id: string;
  name: string;
  year: number;
  hull: string;
  hullW: number;
  hullH: number;
  /** Nœuds. 0 ou absent = vitesse de la classe. */
  speed?: number;
  /** Degrés par seconde. 0 ou absent = barre de la classe. */
  turn?: number;
  /** Points de vie de coque, avant les bonus. 0 ou absent = 140. */
  hp?: number;
  mounts: CustomMount[];
}

const STORE = "fnfl-custom-ships-v1";

export function loadCustomShips(): CustomShip[] {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return [];
    const data = JSON.parse(raw) as CustomShip[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeStore(list: CustomShip[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify(list));
  } catch {
    /* Au-delà d'environ 5 Mo le navigateur refuse. Le fichier du jeu prend le relais. */
  }
}

export function saveCustomShip(ship: CustomShip) {
  const list = loadCustomShips().filter((s) => s.id !== ship.id);
  list.push(ship);
  writeStore(list);
}

export function replaceCustomShips(list: CustomShip[]) {
  writeStore(list);
}
