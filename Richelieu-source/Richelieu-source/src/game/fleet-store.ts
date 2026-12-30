import { createServerFn } from "@tanstack/react-start";

/** Réglages des planches et navires enregistrés, versionnés avec le projet. */
export type FleetFile = {
  work: Record<string, unknown>;
  ships: unknown[];
  /** Identifiant du navire jouable. */
  active?: string;
};

const empty = (): FleetFile => ({ work: {}, ships: [], active: "" });

function mountCount(value: unknown) {
  if (!value || typeof value !== "object") return 0;
  const mounts = (value as { mounts?: unknown }).mounts;
  return Array.isArray(mounts) ? mounts.length : 0;
}

/** Une sauvegarde incomplète ne doit pas effacer les navires déjà sur le disque. */
function mergeFleet(disk: FleetFile, incoming: FleetFile): FleetFile {
  const ships = new Map<string, unknown>();
  const order: string[] = [];
  const add = (ship: unknown, prefer: boolean) => {
    if (!ship || typeof ship !== "object") return;
    const id = (ship as { id?: unknown }).id;
    if (typeof id !== "string" || !id) return;
    const prev = ships.get(id);
    if (!prev) {
      ships.set(id, ship);
      order.push(id);
      return;
    }
    const incomingEmpty = mountCount(ship) === 0 && mountCount(prev) > 0;
    if (prefer && !incomingEmpty) ships.set(id, ship);
  };
  for (const ship of disk.ships) add(ship, false);
  for (const ship of incoming.ships) add(ship, true);
  const work: Record<string, unknown> = { ...disk.work };
  for (const [id, value] of Object.entries(incoming.work)) {
    const prev = work[id];
    if (prev && mountCount(value) === 0 && mountCount(prev) > 0) continue;
    work[id] = value;
  }
  return {
    work,
    ships: order.map((id) => ships.get(id)).filter((ship) => ship != null),
    active: incoming.active || disk.active || "",
  };
}

export const loadFleet = createServerFn({ method: "GET", strict: false }).handler(async (): Promise<FleetFile> => {
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  try {
    const raw = await readFile(join(process.cwd(), "src/game/authored/fleet.json"), "utf8");
    const data = JSON.parse(raw) as FleetFile;
    return {
      work: data?.work && typeof data.work === "object" ? data.work : {},
      ships: Array.isArray(data?.ships) ? data.ships : [],
      active: typeof data?.active === "string" ? data.active : "",
    };
  } catch {
    return empty();
  }
});

export const saveFleet = createServerFn({ method: "POST", strict: false })
  .validator((data: FleetFile) => {
    if (!data || typeof data !== "object") return empty();
    return {
      work: data.work && typeof data.work === "object" ? data.work : {},
      ships: Array.isArray(data.ships) ? data.ships : [],
      active: typeof data.active === "string" ? data.active : "",
    };
  })
  .handler(async ({ data }) => {
  const { mkdir, readFile, writeFile } = await import("node:fs/promises");
    const { dirname, join } = await import("node:path");
    const file = join(process.cwd(), "src/game/authored/fleet.json");
    await mkdir(dirname(file), { recursive: true });
    let disk = empty();
    try {
      disk = JSON.parse(await readFile(file, "utf8")) as FleetFile;
      disk = {
        work: disk?.work && typeof disk.work === "object" ? disk.work : {},
        ships: Array.isArray(disk?.ships) ? disk.ships : [],
        active: typeof disk?.active === "string" ? disk.active : "",
      };
    } catch {
      disk = empty();
    }
    await writeFile(file, JSON.stringify(mergeFleet(disk, data)));
    return { ok: true as const };
  });
