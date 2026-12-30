import type { HullClass, Tier } from "@/game/ships";

export type Nation = "fr" | "de";

export interface SheetDef {
  id: string;
  name: string;
  year: number;
  src: string;
  nation: Nation;
  hull?: HullClass;
  tier?: Tier;
}

const fr = (id: string, name: string, year: number): SheetDef => ({
  id,
  name,
  year,
  src: `/sheets/${id}.jpg`,
  nation: "fr",
});

const de = (id: string, name: string, year: number, hull: HullClass, tier: Tier): SheetDef => ({
  id,
  name,
  year,
  src: `/sheets/${id}.jpg`,
  nation: "de",
  hull,
  tier,
});

export const SHEETS: SheetDef[] = [
  fr("jurien-de-la-graviere", "Jurien de la Gravière", 1899),
  fr("normandie", "Normandie", 1912),
  fr("courbet", "Courbet", 1913),
  fr("lyon", "Lyon", 1915),
  fr("bretagne", "Bretagne", 1916),
  fr("duquesne", "Duquesne", 1924),
  fr("bourrasque", "Bourrasque", 1926),
  fr("duguay-trouin", "Duguay-Trouin", 1926),
  fr("jaguar", "Jaguar", 1926),
  fr("bearn", "Béarn", 1927),
  fr("suffren", "Suffren", 1927),
  fr("maille-breze", "Le Maillé-Brézé", 1933),
  fr("algerie", "Algérie", 1934),
  fr("emile-bertin", "Émile Bertin", 1935),
  fr("galissonniere", "La Galissonnière", 1936),
  fr("le-fantasque", "Le Fantasque", 1936),
  fr("le-terrible", "Le Terrible", 1936),
  fr("dunkerque", "Dunkerque", 1937),
  fr("strasbourg", "Strasbourg", 1938),
  fr("de-grasse", "De Grasse", 1938),
  fr("mogador", "Mogador", 1939),
  fr("richelieu", "Richelieu", 1940),
  fr("jean-bart", "Jean Bart", 1940),
  fr("clemenceau", "Clemenceau", 1940),
  fr("gascogne", "Gascogne", 1940),
  fr("saint-louis", "Saint-Louis", 1940),
  fr("le-hardi", "Le Hardi", 1940),
  fr("joffre", "Joffre", 1942),
  fr("painleve", "Painlevé", 1942),
  fr("brest", "Brest", 1944),
  fr("flandre", "Flandre", 1944),
  fr("amiral-lartigue", "Amiral Lartigue", 1944),
  fr("bayard", "Bayard", 1953),
  fr("surcouf", "Surcouf", 1956),
  fr("colbert", "Colbert", 1959),
  de("sms-dresden", "SMS Dresden", 1908, "CL", "T1"),
  de("z1-leberecht-maass", "Z1 Leberecht Maass", 1937, "DD", "T2"),
  de("z23", "Z23", 1940, "DD", "T3"),
  de("z46", "Z46", 1944, "DD", "T4"),
  de("emden", "Emden", 1925, "CL", "T2"),
  de("konigsberg", "Königsberg", 1929, "CL", "T3"),
  de("nurnberg", "Nürnberg", 1935, "CL", "T4"),
  de("admiral-graf-spee", "Admiral Graf Spee", 1936, "CA", "T2"),
  de("prinz-eugen", "Prinz Eugen", 1940, "CA", "T3"),
  de("deutschland", "Deutschland", 1933, "CA", "T4"),
  de("scharnhorst", "Scharnhorst", 1939, "BB", "T3"),
  de("bismarck", "Bismarck", 1940, "BB", "T4"),
  de("graf-zeppelin", "Graf Zeppelin", 1938, "CV", "T4"),
];

export function sheetNation(id: string): Nation {
  return SHEETS.find((sheet) => sheet.id === id)?.nation ?? "fr";
}
