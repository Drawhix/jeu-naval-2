/** Sauvegarde à côté de l'exécutable, dans fleet.json. Pas le stockage du navigateur : il est trop petit. */
export type FleetFile = {
  work: Record<string, unknown>;
  ships: unknown[];
  active?: string;
};

function empty(): FleetFile {
  return { work: {}, ships: [], active: "" };
}

function normalize(data: FleetFile | undefined): FleetFile {
  if (!data || typeof data !== "object") return empty();
  return {
    work: data.work && typeof data.work === "object" ? data.work : {},
    ships: Array.isArray(data.ships) ? data.ships : [],
    active: typeof data.active === "string" ? data.active : "",
  };
}

export async function loadFleet(): Promise<FleetFile> {
  try {
    const res = await fetch("/fleet.json", { cache: "no-store" });
    if (!res.ok) return empty();
    return normalize((await res.json()) as FleetFile);
  } catch {
    return empty();
  }
}

export async function saveFleet(input: { data: FleetFile }): Promise<{ ok: true }> {
  const file = normalize(input?.data);
  const res = await fetch("/api/fleet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(file),
  });
  if (!res.ok) throw new Error("save");
  return { ok: true };
}