import type { HullClass } from "@/game/ships";

/**
 * Longueur hors tout et blindage.
 * Le Richelieu (247,85 m) reste à 220 px.
 * `plate` = blindage de coque, pont ou caisson : jamais nul.
 * `belt` = ceinture de citadelle. 0 = pas de ceinture.
 * `tds` = cloison anti-torpille.
 */
export const PX_PER_M = 220 / 247.85;

export interface Armor {
  hull: HullClass;
  m: number;
  /** Blindage hors ceinture, mm. */
  plate: number;
  belt: number;
  tds: number;
  len: number;
}

function row(hull: HullClass, m: number, plate: number, belt: number, tds: number): Armor {
  return { hull, m, plate: Math.max(8, plate), belt, tds, len: m * PX_PER_M };
}

const TABLE: Record<string, Armor> = {
  "jurien-de-la-graviere": row("CL", 137, 45, 0, 0),
  bourrasque: row("DD", 105.8, 13, 0, 0),
  jaguar: row("DD", 126.8, 14, 0, 0),
  "le-maille-breze": row("DD", 129.3, 15, 0, 0),
  "le-fantasque": row("DD", 132.4, 16, 0, 0),
  "le-terrible": row("DD", 132.4, 16, 0, 0),
  mogador: row("DD", 137.5, 18, 0, 0),
  "le-hardi": row("DD", 117.2, 16, 0, 0),
  cassarde: row("DD", 128.6, 16, 0, 0),
  surcouf: row("DD", 128.6, 16, 0, 0),
  "duguay-trouin": row("CL", 181.3, 30, 0, 0),
  "emile-bertin": row("CL", 177, 30, 0, 0),
  "la-galissonniere": row("CL", 179.5, 40, 105, 20),
  "de-grasse": row("CL", 188.5, 40, 105, 20),
  colbert: row("CL", 180.5, 30, 0, 0),
  bayard: row("CL", 179.5, 40, 105, 20),
  duquesne: row("CA", 191, 50, 0, 0),
  suffren: row("CA", 194, 30, 50, 0),
  algerie: row("CA", 186.2, 40, 110, 40),
  "saint-louis": row("CA", 196, 45, 120, 40),
  brest: row("CA", 200, 70, 160, 55),
  courbet: row("BB", 166, 80, 270, 0),
  bretagne: row("BB", 166, 80, 270, 0),
  normandie: row("BB", 176.6, 100, 300, 20),
  lyon: row("BB", 194.5, 100, 300, 20),
  dunkerque: row("BB", 214.5, 100, 225, 30),
  strasbourg: row("BB", 214.5, 110, 283, 30),
  richelieu: row("BB", 247.85, 150, 330, 40),
  "jean-bart": row("BB", 247.85, 150, 330, 40),
  clemenceau: row("BB", 247.85, 150, 330, 40),
  gascogne: row("BB", 247.85, 150, 330, 40),
  flandre: row("BB", 252, 180, 380, 60),
  bearn: row("CV", 182.6, 40, 80, 20),
  joffre: row("CV", 236, 30, 0, 70),
  painleve: row("CV", 236, 30, 0, 70),
  "amiral-lartigue": row("CV", 210, 40, 50, 70),
  "sms-dresden": row("CL", 118.3, 35, 0, 0),
  "z1-leberecht-maass": row("DD", 119, 13, 0, 0),
  z23: row("DD", 127, 16, 0, 0),
  z46: row("DD", 126.2, 16, 0, 0),
  emden: row("CL", 155.1, 25, 50, 0),
  konigsberg: row("CL", 174, 25, 50, 15),
  nurnberg: row("CL", 181.3, 25, 50, 15),
  deutschland: row("CA", 186, 45, 80, 45),
  "admiral-graf-spee": row("CA", 186, 45, 100, 40),
  "prinz-eugen": row("CA", 212.5, 30, 80, 20),
  scharnhorst: row("BB", 234.9, 80, 350, 45),
  bismarck: row("BB", 251, 145, 320, 45),
  "graf-zeppelin": row("CV", 262.5, 40, 80, 20),
  "uboot-viic": row("DD", 67.1, 18, 0, 0),
};

const ALIAS: Record<string, string> = {
  jurien: "jurien-de-la-graviere",
  "maille-breze": "le-maille-breze",
  galissonniere: "la-galissonniere",
};

export function armorOf(id: string): Armor | undefined {
  if (!id) return undefined;
  const key = TABLE[id] ? id : ALIAS[id];
  return key ? TABLE[key] : undefined;
}

/** Part des dégâts de torpille qui passe la cloison. 45 mm en laisse la moitié. */
export function tdsFactor(mm: number) {
  return 1 - Math.min(0.7, Math.max(0, mm) / 90);
}

/** Ceinture au milieu si elle est plus forte, sinon le blindage de coque. */
export function hitPlate(plate: number, belt: number, onCitadel: boolean) {
  const skin = Math.max(8, plate || 0);
  if (onCitadel && belt > skin) return belt;
  return skin;
}
