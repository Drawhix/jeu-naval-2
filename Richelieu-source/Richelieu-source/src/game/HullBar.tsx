import { useEffect, useRef } from "react";
import type { Snap } from "@/game/types";

type HullMeta = { a: number; b: number; top: number[]; bot: number[] };
type Layers = { base: HTMLImageElement; green: HTMLImageElement; water: HTMLImageElement };

const FALLBACK: HullMeta = {
  a: 372 / 1192,
  b: 819 / 1192,
  top: [118 / 205, 118 / 205, 118 / 205],
  bot: [201 / 205, 201 / 205, 201 / 205],
};

const cache = new Map<string, Layers>();
const deckCache = new Map<string, [number, number, number]>();
let catalog: Record<string, HullMeta> | null = null;

function slug(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function load(src: string) {
  const img = new Image();
  img.src = src;
  return img;
}

const generic: Layers = {
  base: load("/ui/hull-base.png"),
  green: load("/ui/hull-green.png"),
  water: load("/ui/hull-water.png"),
};

const FLAMES = [0, 1, 2, 3, 4, 5].map((i) => load(`/ui/fire-${i}.png`));
const FLAME_SHIFT = { stern: 0, citadel: 2, bow: 4 } as const;

function shipLayers(shipId: string, shipName: string): { key: string; meta: HullMeta; layers: Layers } {
  const keys = [slug(shipId), slug(shipName)].filter(Boolean);
  const key = catalog ? keys.find((item) => catalog && catalog[item]) ?? "" : "";
  if (!key || !catalog) return { key: "generic", meta: FALLBACK, layers: generic };
  let set = cache.get(key);
  if (!set) {
    set = {
      base: load(`/ui/hulls/${key}-base.png?v=5`),
      green: load(`/ui/hulls/${key}-green.png?v=5`),
      water: load(`/ui/hulls/${key}-water.png?v=5`),
    };
    cache.set(key, set);
  }
  return { key, meta: catalog[key], layers: set };
}

function measureDecks(green: HTMLImageElement, meta: HullMeta): [number, number, number] {
  const w = green.naturalWidth;
  const h = green.naturalHeight;
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx || !w || !h) return [0.55, 0.5, 0.52];
  ctx.drawImage(green, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const cuts = [0, meta.a, meta.b, 1];
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const x0 = Math.floor(cuts[i] * w);
    const x1 = Math.max(x0 + 2, Math.floor(cuts[i + 1] * w));
    const limit = Math.floor(h * 0.86);
    let peak = 0;
    let peakV = 0;
    const row = new Float32Array(limit);
    for (let y = 0; y < limit; y++) {
      let n = 0;
      const stride = y * w;
      for (let x = x0; x < x1; x++) if (data[(stride + x) * 4 + 3] > 40) n++;
      row[y] = n / (x1 - x0);
      if (row[y] > peakV) {
        peakV = row[y];
        peak = y;
      }
    }
    if (peakV < 0.05) {
      out.push(0.52);
      continue;
    }
    const th = Math.max(0.12, peakV * 0.45);
    let y = peak;
    while (y > 0 && row[y] > th) y--;
    out.push(y / h);
  }
  return [out[0], out[1], out[2]];
}

function decksFor(key: string, green: HTMLImageElement, meta: HullMeta) {
  const hit = deckCache.get(key);
  if (hit) return hit;
  if (!green.complete || !green.naturalWidth) return [0.55, 0.5, 0.52] as [number, number, number];
  const next = measureDecks(green, meta);
  deckCache.set(key, next);
  return next;
}

export function HullBar({ snap }: { snap: Snap }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  useEffect(() => {
    let alive = true;
    let raf = 0;
    const draw = () => {
      if (!alive) return;
      const current = snapRef.current;
      const canvas = ref.current;
      const { key, meta, layers } = shipLayers(current.shipId, current.shipName);
      const base = layers.base;
      if (!canvas || !base.complete || !base.naturalWidth) return;
      const w = base.naturalWidth;
      const h = base.naturalHeight;
      const barH = Math.max(8, Math.round(h * 0.075));
      const gap = Math.round(h * 0.045);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(w * dpr);
      const ph = Math.round((h + gap + barH) * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h + gap + barH);
      const zones = [
        { a: 0, b: meta.a, key: "stern" as const, top: meta.top[0], bot: meta.bot[0] },
        { a: meta.a, b: meta.b, key: "citadel" as const, top: meta.top[1], bot: meta.bot[1] },
        { a: meta.b, b: 1, key: "bow" as const, top: meta.top[2], bot: meta.bot[2] },
      ];
      const s = current.structure;
      for (const zone of zones) {
        const x = zone.a * w;
        const width = (zone.b - zone.a) * w;
        const hp = zone.key === "bow" ? s.bow : zone.key === "citadel" ? s.citadel : s.stern;
        const flood = zone.key === "bow" ? s.floodBow : zone.key === "citadel" ? s.floodCit : s.floodStern;
        const life = Math.max(0, Math.min(1, hp));
        const wet = Math.max(0, Math.min(1, flood));
        if (life > 0.004 && layers.green.complete && layers.green.naturalWidth) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, 0, width * life, h);
          ctx.clip();
          ctx.drawImage(layers.green, 0, 0, w, h);
          ctx.restore();
        }
        if (wet > 0.004 && layers.water.complete && layers.water.naturalWidth) {
          const top = zone.top * h;
          const bot = zone.bot * h;
          const surface = bot - wet * (bot - top);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, surface, width, bot - surface + 1);
          ctx.clip();
          ctx.drawImage(layers.water, 0, 0, w, h);
          ctx.restore();
        }
      }
      ctx.drawImage(base, 0, 0, w, h);
      const burning = zones.filter((zone) => {
        const left = zone.key === "bow" ? s.fireBow : zone.key === "citadel" ? s.fireCit : s.fireStern;
        return left > 0;
      });
      if (burning.length && layers.green.complete) {
        const decks = decksFor(key, layers.green, meta);
        const tick = Math.floor(performance.now() / 120);
        burning.forEach((zone) => {
          const index = zones.indexOf(zone);
          const flame = FLAMES[(tick + FLAME_SHIFT[zone.key]) % FLAMES.length];
          if (!flame.complete || !flame.naturalWidth) return;
          const x = zone.a * w;
          const width = (zone.b - zone.a) * w;
          const fw = Math.min(width * 0.7, h * 0.36);
          const fh = fw * (flame.naturalHeight / flame.naturalWidth);
          const deck = decks[index] * h;
          ctx.drawImage(flame, x + width * 0.5 - fw * 0.5, deck - fh * 0.92, fw, fh);
        });
      }
      const max = Math.max(1, current.maxHp);
      const hp = Math.max(0, Math.min(max, current.hp));
      const lock = Math.max(0, Math.min(1, current.flood));
      const y = h + gap;
      const inset = w * 0.04;
      const bw = w - inset * 2;
      ctx.fillStyle = "#10141c";
      ctx.fillRect(inset, y, bw, barH);
      ctx.fillStyle = "#6e7c90";
      ctx.fillRect(inset, y, bw * (1 - lock), barH);
      ctx.fillStyle = "#2ab961";
      ctx.fillRect(inset, y, bw * (hp / max), barH);
    };
    const loop = () => {
      draw();
      if (alive) raf = requestAnimationFrame(loop);
    };
    const ready = catalog ? Promise.resolve() : fetch("/ui/hulls/index.json?v=6").then((res) => res.json()).then((data) => {
      catalog = data;
    });
    ready.then(() => {
      if (alive) loop();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [snap.shipId, snap.shipName]);
  return <canvas ref={ref} className="pointer-events-none mt-1 h-auto w-full" />;
}
