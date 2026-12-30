import { useEffect, useRef, useState } from "react";
import { Anchor } from "lucide-react";
import { Engine } from "@/game/engine";
import { ShipYard } from "@/game/ship-yard";
import { fmtTime } from "@/game/sim";
import { loadCustomShips, type CustomShip } from "@/game/custom-ships";
import { readFleet } from "@/game/fleet-load";
import { HullBar } from "@/game/HullBar";
import type { EnemyKind, LoadoutRow, Snap, WeaponId } from "@/game/types";

const EMPTY: Snap = {
  mode: "menu",
  hp: 140,
  maxHp: 140,
  xp: 0,
  xpNeed: 8,
  level: 0,
  shipName: "Richelieu",
  shipId: "",
  time: 0,
  enemyTier: 1,
  kills: 0,
  tally: {
    sboot: 0,
    fighter: 0,
    kamikaze: 0,
    stuka: 0,
    bomber: 0,
    torpeur: 0,
    skipper: 0,
    uboot: 0,
    destroyer: 0,
    cruiser: 0,
    boss: 0,
    mystery: 0,
  },
  bestTime: 0,
  bestKills: 0,
  newRecord: false,
  weapons: [],
  loadout: [],
  bonuses: [],
  bunker: 0,
  choices: [],
  levelNote: "",
  bossRatio: 0,
  banner: "",
  hintMove: false,
  muted: false,
  throttle: 0,
  speed: 0,
  fires: 0,
  flood: 0,
  repairCd: 0,
  repairOn: false,
  helm: 0,
  gas: 0,
  sealed: false,
  structure: {
    bow: 1,
    citadel: 1,
    stern: 1,
    floodBow: 0,
    floodCit: 0,
    floodStern: 0,
    fireBow: 0,
    fireCit: 0,
    fireStern: 0,
  },
  cause: "",
  radar: { on: false, range: 0, sweep: 0, blips: [] },
};

const TALLY: { id: EnemyKind; label: string }[] = [
  { id: "destroyer", label: "Destroyer" },
  { id: "cruiser", label: "Croiseur" },
  { id: "boss", label: "Cuirassé" },
  { id: "uboot", label: "U-Boot" },
  { id: "bomber", label: "Bombardier" },
  { id: "stuka", label: "Stuka" },
  { id: "torpeur", label: "Torpilleur" },
  { id: "fighter", label: "Chasseur" },
];

function KindMark({ id, dim }: { id: EnemyKind; dim: boolean }) {
  const stroke = dim ? "rgba(154,175,184,0.45)" : "#e7eef2";
  const fill = dim ? "rgba(154,175,184,0.2)" : id === "boss" ? "#e07068" : id === "mystery" ? "#d5c6ff" : "#c5d0d6";
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      {id === "fighter" || id === "stuka" || id === "bomber" || id === "kamikaze" || id === "torpeur" || id === "skipper" ? (
        <path
          d={
            id === "bomber"
              ? "M1 8h14M5 8l2-4h2l2 4M6 8l-1 3h6l-1-3"
              : id === "stuka"
                ? "M1 7l4 2 3-4 3 4 4-2M8 8v5"
                : id === "kamikaze"
                  ? "M8 2l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z"
                  : id === "torpeur"
                    ? "M2 8h12M5 8l2-3h2l2 3M7 8v4"
                    : id === "skipper"
                      ? "M2 7h12M4 7l3-2h2l3 2M8 9a1.4 1.4 0 1 0 .1 0"
                      : "M1 8h14M4 8l3-3h2l3 3M7 8l-1 3h4l-1-3"
          }
          fill={id === "kamikaze" ? (dim ? "rgba(154,175,184,0.2)" : "#e07068") : "none"}
          stroke={stroke}
          strokeWidth="1.2"
        />
      ) : id === "uboot" ? (
        <ellipse cx="8" cy="9" rx="6" ry="2.4" fill={fill} stroke={stroke} strokeWidth="1" />
      ) : id === "mystery" ? (
        <text x="8" y="12" textAnchor="middle" fontSize="11" fontWeight="700" fill={fill}>
          ?
        </text>
      ) : (
        <path
          d={
            id === "boss"
              ? "M8 1l3 3v3l2 6H3l2-6V4z"
              : id === "cruiser"
                ? "M8 2l2.4 3v2l1.6 6H4l1.6-6V5z"
                : id === "destroyer"
                  ? "M8 2l1.6 3v2l1.2 6H5.2L6.4 7V5z"
                  : "M8 4l1.4 2.2v1.4L11 11H5l1.6-3.4V6.2z"
          }
          fill={fill}
          stroke={stroke}
          strokeWidth="1"
        />
      )}
    </svg>
  );
}

function GasLever({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = (clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const t = 1 - (clientY - box.top) / box.height;
    onChange(Math.max(-1, Math.min(1, t * 2 - 1)));
  };
  return (
    <div
      ref={ref}
      data-ui
      className="pointer-events-auto relative h-28 w-14 shrink-0 rounded-xl bg-ink/90"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e.clientY);
      }}
    >
      <span className="absolute top-1 left-0 w-full text-center text-[10px] tracking-widest text-mist">AV</span>
      <span className="absolute bottom-1 left-0 w-full text-center text-[10px] tracking-widest text-mist">AR</span>
      <span
        className="absolute left-1/2 h-5 w-10 -translate-x-1/2 rounded-md bg-brass"
        style={{ top: `${(1 - (value + 1) / 2) * 100}%`, marginTop: "-0.625rem" }}
      />
    </div>
  );
}

function HelmSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const t = (clientX - box.left) / box.width;
    onChange(Math.max(-1, Math.min(1, t * 2 - 1)));
  };
  return (
    <div
      ref={ref}
      data-ui
      className="pointer-events-auto relative h-14 min-w-0 flex-1 rounded-xl bg-ink/90"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e.clientX);
      }}
    >
      <span className="absolute top-1 left-2 text-[10px] tracking-widest text-mist">B</span>
      <span className="absolute top-1 right-2 text-[10px] tracking-widest text-mist">T</span>
      <span className="absolute top-1/2 left-1/2 h-8 w-px -translate-x-1/2 -translate-y-1/2 bg-foam/20" />
      <span
        className="absolute top-1/2 h-8 w-8 -translate-y-1/2 rounded-md bg-brass"
        style={{ left: `calc(${(value + 1) * 50}% - 1rem)` }}
      />
    </div>
  );
}

function Stepper({
  value,
  max,
  min = 0,
  bare = false,
  onChange,
}: {
  value: number;
  max: number;
  min?: number;
  bare?: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className="h-11 w-11 rounded-lg bg-abyss text-lg text-foam disabled:opacity-30"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span className="w-12 text-center text-sm tabular-nums text-brass">{bare ? value : `${value}/${max}`}</span>
      <button
        type="button"
        className="h-11 w-11 rounded-lg bg-abyss text-lg text-foam disabled:opacity-30"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}

function TestBench({
  level,
  loadout,
  onLevel,
  onBonus,
  onMax,
  onClear,
}: {
  level: number;
  loadout: LoadoutRow[];
  onLevel: (n: number) => void;
  onBonus: (id: WeaponId, n: number) => void;
  onMax: () => void;
  onClear: () => void;
}) {
  return (
    <div className="mt-4 border-t border-foam/10 pt-4 text-left">
      <p className="text-xs tracking-[0.18em] text-brass">BANC D'ESSAI</p>
      <p className="mt-1 text-sm leading-snug text-mist">
        Le niveau et les bonus s'appliquent tout de suite, et aussi à la prochaine prise de mer.
      </p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-sm text-foam">Niveau</span>
        <Stepper value={level} min={1} max={60} bare onChange={onLevel} />
      </div>
      <div className="mt-2 flex flex-col">
        {loadout.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-3 border-t border-foam/10 py-1">
            <span className="text-sm text-foam" title={row.name}>
              {row.name}
            </span>
            <Stepper value={row.level} max={row.max} onChange={(n) => onBonus(row.id, n)} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="min-h-11 flex-1 rounded-xl border border-foam/15 text-sm" onClick={onMax}>
          Tout au max
        </button>
        <button type="button" className="min-h-11 flex-1 rounded-xl border border-foam/15 text-sm" onClick={onClear}>
          Remettre à zéro
        </button>
      </div>
    </div>
  );
}

function RadarEcho({ radar }: { radar: Snap["radar"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !radar.on) return;
    const size = 148;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const c = size / 2;
    const radius = size * 0.44;
    ctx.strokeStyle = "rgba(52, 176, 96, 0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.75;
    for (const k of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.arc(c, c, radius * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(c, c - radius);
    ctx.lineTo(c, c + radius);
    ctx.moveTo(c - radius, c);
    ctx.lineTo(c + radius, c);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const sweep = radar.sweep;
    ctx.fillStyle = "rgba(54, 190, 104, 0.34)";
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, radius, sweep - Math.PI / 2 - 0.55, sweep - Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(150, 240, 176, 0.95)";
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.sin(sweep) * radius, c - Math.cos(sweep) * radius);
    ctx.stroke();
    const reach = Math.max(1, radar.range);
    for (const blip of radar.blips) {
      if (!blip.seen) continue;
      const nx = blip.x / reach;
      const ny = blip.y / reach;
      if (nx * nx + ny * ny > 1) continue;
      ctx.fillStyle = blip.sub ? "#8dffc0" : "#e9fff1";
      ctx.beginPath();
      ctx.arc(c + nx * radius, c + ny * radius, blip.sub ? 2.3 : 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [radar]);
  if (!radar.on) return null;
  return <canvas ref={ref} className="pointer-events-none h-24 w-24 shrink-0 md:h-36 md:w-36" />;
}

export function GameScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<Engine | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const [snap, setSnap] = useState<Snap>(EMPTY);
  const [settings, setSettings] = useState(false);
  const [yard, setYard] = useState(false);
  const [play, setPlay] = useState<{ id: string; name: string; year: number } | null>(null);
  const [fleetState, setFleetState] = useState<"loading" | "ready" | "error">("loading");
  const [getting, setGetting] = useState(false);
  const ships = useRef(new Map<string, CustomShip>());
  const playRef = useRef<{ id: string; name: string; year: number } | null>(null);
  const rosterReady = useRef(false);
  const startQueued = useRef(false);

  function showJurien(list: CustomShip[]) {
    const jurien = list.find((s) => s.id === "jurien-de-la-graviere" || /jurien/i.test(s.name));
    if (!jurien) return false;
    const card = { id: jurien.id, name: jurien.name, year: jurien.year };
    playRef.current = card;
    setPlay(card);
    engRef.current?.setHull(jurien);
    return true;
  }

  function downloadWindows() {
    if (getting) return;
    setGetting(true);
    fetch("/Richelieu-Windows.zip?v=20261230a")
      .then((res) => {
        if (!res.ok) throw new Error("zip");
        return res.blob();
      })
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "Richelieu-Windows.zip";
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      })
      .finally(() => setGetting(false));
  }

  function launch() {
    if (!rosterReady.current || !playRef.current) {
      startQueued.current = true;
      setFleetState((state) => (state === "ready" ? state : "loading"));
      return;
    }
    engRef.current?.start();
  }

  function pullRoster() {
    return readFleet()
      .then((file) => {
        const map = new Map<string, CustomShip>();
        for (const s of loadCustomShips()) if (s.mounts?.length && s.hull) map.set(s.id, s);
        for (const s of (Array.isArray(file.ships) ? file.ships : []) as CustomShip[]) {
          if (s && s.mounts?.length && s.hull) map.set(s.id, s);
        }
        ships.current = map;
        const list = [...map.values()];
        engRef.current?.setRoster(list);
        const placed = showJurien(list);
        rosterReady.current = placed;
        setFleetState(placed ? "ready" : "error");
        if (startQueued.current && placed) {
          startQueued.current = false;
          engRef.current?.start();
        }
        return { list, active: "jurien-de-la-graviere" };
      })
      .catch(() => {
        rosterReady.current = false;
        setFleetState("error");
        return { list: [] as CustomShip[], active: "" };
      });
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const eng = new Engine(canvas);
    engRef.current = eng;
    eng.onSnap = setSnap;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      eng.frame(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    pullRoster();
    return () => {
      cancelAnimationFrame(raf);
      eng.destroy();
      engRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snap.mode === "level") cardRef.current?.focus();
  }, [snap.mode, snap.level]);

  const playing = snap.mode === "play" || snap.mode === "level" || snap.mode === "pause";

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-abyss text-foam">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {playing ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col">
          <div className="flex flex-col gap-2 px-3 pt-[max(0.6rem,env(safe-area-inset-top))] md:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 md:max-w-xl">
                <div className="mb-1 truncate font-display text-xl leading-none text-foam md:text-3xl">{snap.shipName}</div>
                <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11px] tracking-widest text-mist md:text-xs">
                  <span>NIV {snap.level}</span>
                  <span>{snap.kills} abattus</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-ink">
                  <div
                    className="h-full bg-brass"
                    style={{ width: `${Math.min(100, (snap.xp / Math.max(1, snap.xpNeed)) * 100)}%` }}
                  />
                </div>
                <HullBar snap={snap} />
              </div>
              <div className="shrink-0 rounded-xl bg-ink/80 px-3 py-1 text-center">
                <div className="font-display text-lg leading-none text-foam md:text-2xl">{fmtTime(snap.time)}</div>
                <div className="mt-0.5 text-[10px] tracking-[0.16em] text-brass">ENNEMIS T{snap.enemyTier}</div>
              </div>
              <RadarEcho radar={snap.radar} />
              <div className="pointer-events-auto flex shrink-0 gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-ink/80 px-2 py-1 text-xs"
                  onClick={() => engRef.current?.toggleMute()}
                >
                  {snap.muted ? "Son" : "Muet"}
                </button>
                {snap.mode !== "level" ? (
                  <button
                    type="button"
                    className="rounded-lg bg-ink/80 px-2 py-1 text-xs"
                    onClick={() => engRef.current?.togglePause()}
                  >
                    {snap.mode === "pause" ? "Reprendre" : "Pause"}
                  </button>
                ) : null}
              </div>
              <aside className="hidden max-h-[70vh] flex-col gap-0.5 overflow-hidden md:flex">
                {TALLY.map((row) => (
                  <div key={row.id} className="flex items-center justify-end gap-1.5" title={row.label}>
                    <span className={snap.tally[row.id] ? "text-xs text-foam" : "text-xs text-mist/50"}>
                      {snap.tally[row.id]}
                    </span>
                    <KindMark id={row.id} dim={snap.tally[row.id] === 0} />
                  </div>
                ))}
              </aside>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 md:hidden">
              {TALLY.map((row) => (
                <div key={row.id} className="flex shrink-0 items-center gap-1 rounded-full bg-ink/70 px-1.5 py-0.5" title={row.label}>
                  <KindMark id={row.id} dim={snap.tally[row.id] === 0} />
                  <span className={snap.tally[row.id] ? "text-[11px] text-foam" : "text-[11px] text-mist/50"}>
                    {snap.tally[row.id]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {snap.bossRatio > 0 && snap.mode === "play" ? (
            <div className="mx-auto mt-3 w-[min(100%,20rem)] px-4">
              <div className="mb-1 text-center text-xs tracking-[0.2em] text-blood">BISMARCK</div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink">
                <div className="h-full bg-blood" style={{ width: `${snap.bossRatio * 100}%` }} />
              </div>
            </div>
          ) : null}

          {snap.banner ? (
            <div className="pointer-events-none mt-4 text-center font-display text-xl tracking-wide text-brass">
              {snap.banner}
            </div>
          ) : null}

          {snap.hintMove ? (
            <p className="pointer-events-none mt-2 px-6 text-center text-sm leading-snug text-foam/90">
              Gaz à gauche, barre en bas. Babord reste babord, même en demi-tour.
            </p>
          ) : null}

          <div className="mt-auto flex flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:mx-auto md:w-full md:max-w-3xl md:px-8 md:pb-6">
            <div className="flex flex-wrap items-center gap-1.5">
              {snap.weapons.map((w) => (
                <span key={w.id} className="rounded-full bg-ink/80 px-2 py-1 text-xs text-foam">
                  {w.short}
                  <span className="text-brass"> +{w.level}</span>
                </span>
              ))}
            </div>
            {snap.mode === "play" ? (
              <div className="flex items-end gap-2">
                <GasLever value={snap.gas} onChange={(v) => engRef.current?.setGas(v)} />
                <HelmSlider value={snap.helm} onChange={(v) => engRef.current?.setHelm(v)} />
                <button
                  type="button"
                  data-ui
                  className="pointer-events-auto h-16 w-[4.6rem] shrink-0 rounded-xl bg-ink/90 px-2 text-left text-foam disabled:opacity-40"
                  style={snap.flood > 0.72 ? { boxShadow: "inset 0 0 0 1px var(--color-blood)" } : undefined}
                  disabled={
                    snap.repairCd > 0 ||
                    (snap.fires < 0.08 &&
                      snap.structure.floodBow < 0.02 &&
                      snap.structure.floodCit < 0.02 &&
                      snap.structure.floodStern < 0.02 &&
                      snap.structure.bow > 0.985 &&
                      snap.structure.citadel > 0.985 &&
                      snap.structure.stern > 0.985)
                  }
                  onClick={() => engRef.current?.repair()}
                >
                  <span className="block text-[10px] tracking-[0.14em] text-brass">R</span>
                  <span className="block text-sm leading-none">
                    {snap.repairOn ? "Équipes" : snap.repairCd > 0 ? `${Math.ceil(snap.repairCd)}s` : "Colmater"}
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {snap.mode === "menu" && !settings ? (
        <section className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 mx-auto flex max-h-[88dvh] w-full max-w-lg flex-col overflow-y-auto bg-gradient-to-t from-abyss via-abyss/95 to-transparent px-5 pt-10 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:inset-0 md:max-h-none md:max-w-none md:items-center md:justify-center md:bg-abyss/55 md:p-8">
          <div className="md:max-h-[min(88dvh,46rem)] md:w-full md:max-w-xl md:overflow-y-auto md:rounded-2xl md:border md:border-foam/15 md:bg-ink/95 md:p-8">
          <p className="text-xs tracking-[0.28em] text-brass">MARINE NATIONALE{play ? ` · ${play.year}` : ""}</p>
          <div className="mt-1 flex items-center gap-2">
            <Anchor className="size-6 shrink-0 text-brass" aria-hidden />
            <h1 className="font-display text-4xl leading-none text-foam md:text-6xl">{play?.name ?? "Jurien de la Gravière"}</h1>
          </div>
          <p className="mt-3 max-w-md text-base leading-snug text-mist">
            Tenez l'Atlantique. Les canons principaux, les secondaires, la DCA et les chasseurs sont déjà à bord. Chaque niveau
            offre un bonus permanent.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2 text-xs text-foam">
            <li className="rounded-full border border-foam/15 px-3 py-1">Canons principaux à l'avant</li>
            <li className="rounded-full border border-foam/15 px-3 py-1">Canons secondaires à l'arrière</li>
            <li className="rounded-full border border-foam/15 px-3 py-1">DCA 100 mm</li>
            <li className="rounded-full border border-foam/15 px-3 py-1">32 nœuds</li>
            <li className="rounded-full border border-foam/15 px-3 py-1">Chasseurs catapultés</li>
          </ul>
          <button
            type="button"
            className="mt-5 flex min-h-14 w-full flex-col items-center justify-center rounded-xl bg-brass px-4 py-3 text-abyss"
            onClick={launch}
          >
            <span className="text-xs tracking-[0.22em]">Start</span>
            <span className="font-display text-2xl leading-none">
              {fleetState === "loading" ? "Chargement du Jurien" : fleetState === "error" ? "Jurien introuvable" : "Prendre la mer"}
            </span>
          </button>
          <p className="mt-3 text-sm leading-snug text-mist">
            La sortie commence au niveau 0 sur le Jurien. Au niveau 5, un bonus, puis la ligne. Ensuite le navire change seul aux niveaux 10 et 15.
          </p>
          <button
            type="button"
            className="relative z-20 mt-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-brass/50 text-sm text-brass"
            onClick={downloadWindows}
          >
            {getting ? "Préparation du fichier…" : "Télécharger pour Windows"}
          </button>
          <button
            type="button"
            className="mt-2 min-h-11 text-sm text-brass"
            onClick={() => setSettings(true)}
          >
            Paramètres
          </button>
          {snap.bestTime > 0 ? (
            <p className="mt-2 text-sm text-foam">
              Record {fmtTime(snap.bestTime)} · {snap.bestKills} abattus
            </p>
          ) : null}
          </div>
        </section>
      ) : null}

      {snap.mode === "level" ? (
        <section
          className="absolute inset-0 z-40 flex items-end justify-center bg-abyss/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:items-center md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Montée en niveau"
        >
          <div className="flex max-h-full w-full max-w-lg flex-col gap-3 overflow-y-auto">
            <div>
              <p className="text-xs tracking-[0.22em] text-brass">NIVEAU {snap.level}</p>
              <h2 className="font-display text-3xl text-foam">
                {snap.choices.some((c) => c.tag === "Ligne")
                  ? "Choisissez une ligne"
                  : snap.choices.some((c) => c.tag.startsWith("T"))
                    ? "Choisissez un navire"
                    : "Choisissez un bonus"}
              </h2>
            </div>
            {snap.choices.map((c, i) => (
              <button
                key={`${c.id}-${i}`}
                ref={i === 0 ? cardRef : undefined}
                type="button"
                className="rounded-xl border border-foam/10 bg-ink/90 px-4 py-3 text-left"
                onClick={() => engRef.current?.pick(i)}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-xl text-foam">{c.name}</span>
                  <span className="text-xs tracking-widest text-brass">{c.tag}</span>
                </div>
                <p className="mt-1 text-sm leading-snug text-mist">{c.blurb}</p>
                <span className="mt-2 block text-xs text-foam/50">{i + 1}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {snap.mode === "pause" || (snap.mode === "menu" && settings) ? (
        <section
          className="absolute inset-0 z-50 flex flex-col bg-ink md:items-center md:justify-center md:bg-abyss/75 md:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={snap.mode === "pause" ? "Pause" : "Paramètres"}
        >
          <div className="flex min-h-0 flex-1 flex-col md:max-h-[min(88dvh,44rem)] md:w-full md:max-w-lg md:flex-none md:overflow-hidden md:rounded-2xl md:border md:border-foam/10 md:bg-ink">
            <div className="shrink-0 border-b border-foam/10 px-5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3 md:pt-5">
              <h2 className="text-center font-display text-3xl md:text-4xl">
                {snap.mode === "pause" ? "Machines stoppées" : "Paramètres"}
              </h2>
              <p className="mt-1 text-center text-sm text-mist">
                {snap.mode === "pause" ? "La mer attend." : "Banc d'essai pour la prochaine sortie."}
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {snap.mode === "pause" ? (
              <>
                <button
                  type="button"
                  className="min-h-12 w-full rounded-xl bg-brass text-abyss"
                  onClick={() => engRef.current?.togglePause()}
                >
                  Reprendre
                </button>
                <button
                  type="button"
                  className="mt-2 min-h-12 w-full rounded-xl border border-foam/15"
                  onClick={() => engRef.current?.abandon()}
                >
                  Abandonner
                </button>
              </>
            ) : (
              <button
                type="button"
                className="min-h-12 w-full rounded-xl bg-brass text-abyss"
                onClick={() => setSettings(false)}
              >
                Fermer
              </button>
            )}
            <button
              type="button"
              className="mt-2 min-h-12 w-full rounded-xl border border-foam/15"
              onClick={() => setYard(true)}
            >
              Modèles, hitbox et animations
            </button>
            <TestBench
              level={snap.level}
              loadout={snap.loadout}
              onLevel={(n) => engRef.current?.setTestLevel(n)}
              onBonus={(id, n) => engRef.current?.setTestBonus(id, n)}
              onMax={() => engRef.current?.fillTestBonuses()}
              onClear={() => engRef.current?.clearTestBonuses()}
            />
            </div>
          </div>
        </section>
      ) : null}

      {yard ? (
        <ShipYard
          onPlayable={(ship) => {
            ships.current.set(ship.id, ship);
            engRef.current?.setRoster([...ships.current.values()]);
          }}
          onClose={() => {
            setYard(false);
            pullRoster();
          }}
        />
      ) : null}

      {snap.mode === "dead" ? (
        <section className="absolute inset-0 z-40 flex items-center justify-center bg-abyss/80 p-5">
          <div className="w-full max-w-sm text-center">
            <p className="text-xs tracking-[0.22em] text-brass">
              {snap.cause === "flood" ? "LE NAVIRE COULE" : "LE NAVIRE EXPLOSE"}
            </p>
            <h2 className="font-display mt-1 text-4xl">{snap.shipName} sombre</h2>
            <p className="mt-3 text-mist">
              {fmtTime(snap.time)} · niveau {snap.level} · {snap.kills} abattus
              {snap.newRecord ? " · record" : ""}
            </p>
            <button
              type="button"
              className="mt-6 min-h-12 w-full rounded-xl bg-brass text-abyss"
              onClick={() => engRef.current?.start()}
            >
              Reprendre la mer
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
