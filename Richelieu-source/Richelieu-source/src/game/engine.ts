import { Sfx } from "@/game/audio";
import { draw } from "@/game/draw";
import { cameraZoom, choose, createGame, damageControl, snapshot, startRun, step, applyTestLoadout, type Game } from "@/game/sim";
import type { ControlsProbe, Snap, WeaponId } from "@/game/types";
import { CATALOG, WEAPON_IDS } from "@/game/content";
import type { CustomShip } from "@/game/custom-ships";
import { toPlayShip, warmMuzzles } from "@/game/play-ship";

export type { Snap };

const SAVE_KEY = "richelieu-best-v1";

interface Save {
  v: 1;
  bestTime: number;
  bestKills: number;
  muted: boolean;
}

export class Engine {
  g: Game;
  private ctx: CanvasRenderingContext2D | null = null;
  private keys = new Set<string>();
  private injected = new Set<string>();
  private steer = 0;
  /** Manette des gaz latched : −1 arrière, +1 avant. */
  private gas = 0;
  /** Barre latched : −1 babord, +1 tribord. */
  private helm = 0;
  private acc = 0;
  private emitAcc = 0;
  private lastMode: Snap["mode"] = "menu";
  private w = 800;
  private h = 600;
  private cssW = 800;
  private cssH = 600;
  private zoom = 1;
  /** Zoom joueur (molette), multiplié par le cadrage automatique. */
  private userZoom = 1;
  private reduce: boolean;
  audio = new Sfx();
  onSnap: (snap: Snap) => void = () => {};
  /** Conservé pour la prochaine prise de mer. Null = partie normale. */
  private preset: { level: number; levels: Record<WeaponId, number> } | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = createGame();
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.ctx = canvas.getContext("2d");
    this.load();
    this.bind();
    this.resize();
    this.emit(true);
    if (import.meta.env.DEV) {
      (window as unknown as { __g?: Game }).__g = this.g;
    }
  }

  probe(): ControlsProbe {
    return {
      getYaw: () => this.g.player.yaw,
      getSpeed: () => Math.hypot(this.g.player.vx, this.g.player.vy),
      setKeys: (codes: string[]) => {
        this.injected = new Set(codes);
      },
      setSteer: (v: number) => {
        this.steer = v;
      },
    };
  }

  start() {
    this.audio.unlock();
    this.gas = 0;
    this.helm = 0;
    startRun(this.g);
    if (this.preset) {
      applyTestLoadout(this.g, { level: this.preset.level, bonuses: this.preset.levels });
    }
    this.g.muted = this.audio.muted;
    this.emit(true);
  }

  /** Le navire du menu. Ne remplace jamais un navire déjà pris en mer. */
  setHull(ship: CustomShip | null) {
    if (this.g.mode !== "menu") return;
    this.g.play = ship ? toPlayShip(ship) : null;
    if (this.g.play) warmMuzzles(this.g.play);
    this.g.gunAng = [];
    this.g.gunCd = [];
    this.g.gunFlash = [];
    this.emit(true);
  }

  /** Tous les navires enregistrés, pour les évolutions en mer. */
  setRoster(ships: CustomShip[]) {
    const ready: ReturnType<typeof toPlayShip>[] = [];
    for (const ship of ships) {
      if (!ship.mounts?.length || !ship.hull) continue;
      try {
        ready.push(toPlayShip(ship));
      } catch {
        /* une coque illisible ne doit pas vider la flotte */
      }
    }
    this.g.roster = ready;
    if (this.g.mode !== "menu" && this.g.play) {
      const same = ready.find((ship) => ship.id === this.g.play?.id);
      if (same) {
        this.g.play = same;
        warmMuzzles(same);
      }
    }
  }

  togglePause() {
    if (this.g.mode === "play") this.g.mode = "pause";
    else if (this.g.mode === "pause") this.g.mode = "play";
    this.emit(true);
  }

  abandon() {
    this.commitBest();
    this.g.mode = "menu";
    this.emit(true);
  }

  pick(index: number) {
    choose(this.g, index);
    this.emit(true);
  }

  repair() {
    this.audio.unlock();
    damageControl(this.g);
    this.emit(true);
  }

  setGas(v: number) {
    this.audio.unlock();
    this.gas = Math.max(-1, Math.min(1, v));
  }

  setHelm(v: number) {
    this.audio.unlock();
    this.helm = Math.max(-1, Math.min(1, v));
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.g.muted = this.audio.muted;
    this.persist();
    this.emit(true);
  }

  setTestLevel(level: number) {
    applyTestLoadout(this.g, { level });
    this.capturePreset();
    this.emit(true);
  }

  setTestBonus(id: WeaponId, level: number) {
    applyTestLoadout(this.g, { bonuses: { [id]: level } });
    this.capturePreset();
    this.emit(true);
  }

  fillTestBonuses() {
    const bonuses = {} as Record<WeaponId, number>;
    for (const id of WEAPON_IDS) bonuses[id] = CATALOG[id].max;
    applyTestLoadout(this.g, { bonuses });
    this.capturePreset();
    this.emit(true);
  }

  clearTestBonuses() {
    const bonuses = {} as Record<WeaponId, number>;
    for (const id of WEAPON_IDS) bonuses[id] = 0;
    this.preset = null;
    applyTestLoadout(this.g, { level: 0, bonuses });
    this.emit(true);
  }

  private capturePreset() {
    this.preset = { level: this.g.level, levels: { ...this.g.levels } };
  }

  frame(dt: number) {
    this.resize();
    this.zoom = cameraZoom(this.cssW, this.cssH, this.g.mode === "menu") * this.userZoom;
    this.g.zoom = this.zoom;
    this.g.viewW = this.cssW / this.zoom;
    this.g.viewH = this.cssH / this.zoom;
    if (this.reduce) this.g.shake = 0;
    this.acc += Math.min(0.05, dt);
    const stepDt = 1 / 60;
    let n = 0;
    const input = this.readInput();
    while (this.acc >= stepDt && n < 5) {
      step(this.g, stepDt, input);
      this.acc -= stepDt;
      n += 1;
    }
    if (this.g.mode === "dead" && this.lastMode !== "dead") this.persist();
    this.flushSfx();
    this.emit(false);
    this.paint();
  }

  refresh() {
    this.emit(true);
  }

  destroy() {
    this.unbind();
  }

  private load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Save;
      if (data.v !== 1) return;
      this.g.bestTime = data.bestTime || 0;
      this.g.bestKills = data.bestKills || 0;
      this.audio.muted = !!data.muted;
      this.g.muted = this.audio.muted;
    } catch {
      /* ignore broken save */
    }
  }

  private persist() {
    if (this.g.time > this.g.bestTime) this.g.bestTime = this.g.time;
    if (this.g.kills > this.g.bestKills) this.g.bestKills = this.g.kills;
    const data: Save = {
      v: 1,
      bestTime: this.g.bestTime,
      bestKills: this.g.bestKills,
      muted: this.audio.muted,
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* ignore quota */
    }
  }

  private commitBest() {
    this.persist();
  }

  private readInput() {
    const down = (code: string) => this.keys.has(code) || this.injected.has(code);
    let mx = this.helm;
    let my = -this.gas;
    const left = down("KeyA") || down("ArrowLeft");
    const right = down("KeyD") || down("ArrowRight");
    const ahead = down("KeyW") || down("ArrowUp");
    const astern = down("KeyS") || down("ArrowDown");
    if (left || right) mx = (right ? 1 : 0) - (left ? 1 : 0);
    if (ahead || astern) my = (astern ? 1 : 0) - (ahead ? 1 : 0);
    return { mx, my, steer: this.steer };
  }

  private flushSfx() {
    const queue = this.g.sfx.splice(0, this.g.sfx.length);
    for (const name of queue) this.audio.play(name);
  }

  private emit(force: boolean) {
    this.emitAcc += 1 / 60;
    if (!force && this.g.mode === this.lastMode && this.emitAcc < 0.12) return;
    this.emitAcc = 0;
    this.lastMode = this.g.mode;
    this.onSnap(snapshot(this.g));
  }

  private paint() {
    if (!this.ctx) return;
    draw(this.ctx, this.g, this.cssW, this.cssH, this.zoom);
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const bw = Math.floor(w * dpr);
    const bh = Math.floor(h * dpr);
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = w;
    this.cssH = h;
    this.w = w;
    this.h = h;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    this.keys.add(e.code);
    if (e.code === "KeyR" && this.g.mode === "play") {
      e.preventDefault();
      this.repair();
    }
    if (e.code === "Enter" && this.g.mode === "menu") this.start();
    if ((e.code === "Escape" || e.code === "KeyP") && (this.g.mode === "play" || this.g.mode === "pause")) {
      this.togglePause();
    }
    if (this.g.mode === "level" && /^Digit[1-9]$/.test(e.code)) {
      this.pick(Number(e.code.slice(-1)) - 1);
    }
    if (this.g.mode === "dead" && e.code === "Enter") this.start();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  private onVis = () => {
    this.audio.resume();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.g.mode !== "play" && this.g.mode !== "pause") return;
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest("button, a, input, textarea, select, .overflow-y-auto, .overflow-auto")) return;
    e.preventDefault();
    const line = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.cssH : 1;
    const dy = e.deltaY * line;
    this.userZoom = Math.min(2.8, Math.max(0.4, this.userZoom * Math.exp(-dy * 0.00115)));
  };

  private bind() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVis);
    window.addEventListener("wheel", this.onWheel, { passive: false });
  }

  private unbind() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVis);
    window.removeEventListener("wheel", this.onWheel);
  }
}

export type { ControlsProbe };
