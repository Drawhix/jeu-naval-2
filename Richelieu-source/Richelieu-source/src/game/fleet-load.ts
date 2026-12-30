import { loadFleet, type FleetFile } from "@/game/fleet-store";
import type { CustomShip } from "@/game/custom-ships";

function normalize(data: FleetFile | undefined): FleetFile {
  if (!data || typeof data !== "object") return { work: {}, ships: [], active: "" };
  return {
    work: data.work && typeof data.work === "object" ? data.work : {},
    ships: Array.isArray(data.ships) ? data.ships : [],
    active: typeof data.active === "string" ? data.active : "",
  };
}

/** L'éditeur garde les PV dans `work`. Une coque enregistrée avant ce champ n'en a pas. */
function withEditorStats(file: FleetFile): FleetFile {
  const work = file.work as Record<string, { hp?: number; speed?: number; turn?: number } | undefined>;
  const ships = file.ships.map((raw) => {
    const ship = raw as CustomShip;
    const stats = ship?.id ? work[ship.id] : undefined;
    if (!stats) return raw;
    const next = { ...ship };
    if (!(next.hp && next.hp > 0) && stats.hp && stats.hp > 0) next.hp = stats.hp;
    if (!(next.speed && next.speed > 0) && stats.speed && stats.speed > 0) next.speed = stats.speed;
    if (!(next.turn && next.turn > 0) && stats.turn && stats.turn > 0) next.turn = stats.turn;
    return next;
  });
  return { ...file, ships };
}

/** Le fichier complet est trop lourd pour l'appel serveur : on le lit en direct. */
export async function readFleet(): Promise<FleetFile> {
  try {
    const res = await fetch("/fleet.json", { cache: "no-store" });
    if (res.ok) {
      const data = withEditorStats(normalize((await res.json()) as FleetFile));
      if (data.ships.length > 0 || Object.keys(data.work).length > 0) return data;
    }
  } catch {
    /* le serveur de dev n'expose pas encore le fichier */
  }
  return withEditorStats(normalize(await loadFleet()));
}
