import { AA_MOUNTS, concealedFromPlayer, fwd, HULL_LEN, MOUNTS, planePose, radarSeen, smokeRadius, subVisible, wakeSpan } from "@/game/sim";
import type { Game } from "@/game/sim";
import type { Boom, Enemy } from "@/game/types";

let richelieuImg: HTMLImageElement | null = null;

function richelieuSprite() {
  if (typeof Image === "undefined") return null;
  if (!richelieuImg) {
    richelieuImg = new Image();
    richelieuImg.src = "/richelieu.png?v=2";
  }
  if (!richelieuImg.complete || richelieuImg.naturalWidth === 0) return null;
  return richelieuImg;
}

export function draw(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number, zoom = 1) {
  const shake = g.shake;
  const sx0 = (Math.random() * 2 - 1) * shake * 7;
  const sy0 = (Math.random() * 2 - 1) * shake * 7;
  const lead = g.mode === "menu" ? 0 : 70;
  const camF = fwd(g.player.yaw);
  const camX = g.player.x + camF.x * lead;
  const camY = g.player.y + camF.y * lead;
  const focusX = w / 2 + sx0;
  const focusY = (g.mode === "menu" ? h * 0.3 : h / 2) + sy0;
  const z = zoom > 0 ? zoom : 1;
  const t = g.mode === "menu" ? g.decor : g.time;

  ocean(ctx, g, w, h, focusX, focusY, camX, camY, z);

  ctx.save();
  ctx.translate(focusX, focusY);
  ctx.scale(z, z);
  ctx.translate(-camX, -camY);

  for (const ring of g.rings) {
    const a = Math.max(0, ring.life / 0.45);
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.strokeStyle = ring.tint;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const gem of g.gems) {
    if (!gem.alive) continue;
    const s = 3 + Math.min(4, gem.value);
    ctx.save();
    ctx.translate(gem.x, gem.y);
    ctx.rotate(g.decor * 2 + gem.x);
    ctx.fillStyle = gem.value > 5 ? "#f2d39a" : "#e0a45a";
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.7, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawFoams(ctx, g);

  const order = [...g.enemies.filter((e) => e.alive)].sort((a, b) => {
    const za = a.sub ? 0 : a.air ? 2 : 1;
    const zb = b.sub ? 0 : b.air ? 2 : 1;
    return za - zb;
  });
  const revealed: typeof order = [];
  for (const e of order) {
    if (e.sub && !subVisible(g, e) && !radarSeen(g, e)) continue;
    if (concealedFromPlayer(g, e)) continue;
    if (!e.air && radarSeen(g, e)) {
      revealed.push(e);
      continue;
    }
    drawEnemy(ctx, g, e, e.x, e.y);
  }

  ctx.save();
  const bob = Math.sin(g.decor * 1.2) * (g.mode === "menu" ? 1.1 : 0.7);
  const list = (g.player.stern - g.player.bow) * 0.1;
  const flood = g.mode === "menu" ? 0 : g.player.flood;
  const sink = flood * (0.35 + flood * 0.65);
  const heel = Math.sin(g.decor * 1.6) * flood * 0.08 + list;
  ctx.translate(g.player.x, g.player.y + bob + sink * 52);
  ctx.rotate(-g.player.yaw + heel);
  if (g.mode === "menu") ctx.scale(0.86, 0.86);
  else if (sink > 0) ctx.scale(1 - sink * 0.05, 1 - sink * 0.14);
  const blink = g.player.iframe > 0 && Math.sin(g.player.iframe * 46) > 0;
  if (g.play && (g.mode === "play" || g.mode === "level" || g.mode === "pause")) drawHeading(ctx, shipLen(g));
  ctx.globalAlpha = blink ? 0.55 : 1 - sink * 0.42;
  if (g.play) drawPlayShip(ctx, g, blink);
  else {
    ctx.save();
    ctx.fillStyle = "#9a8f82";
    ctx.beginPath();
    const len = shipLen(g);
    ctx.moveTo(0, -len * 0.5);
    ctx.lineTo(len * 0.08, len * 0.32);
    ctx.lineTo(len * 0.04, len * 0.5);
    ctx.lineTo(-len * 0.04, len * 0.5);
    ctx.lineTo(-len * 0.08, len * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (g.play) drawAvaries(ctx, g);
  if (Math.abs(g.player.speed) > 16 && g.mode !== "menu") {
    const bow = -shipLen(g) * 0.5;
    ctx.strokeStyle = "rgba(230, 238, 242, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, bow + 6);
    ctx.quadraticCurveTo(0, bow - 16, 10, bow + 6);
    ctx.stroke();
  }
  ctx.restore();

  drawSmokes(ctx, g);
  for (const e of revealed) drawEnemy(ctx, g, e, e.x, e.y);

  const planes = g.mode === "menu" ? 1 : g.squad.filter((wing) => wing.alive).length;
  if (g.mode === "menu") {
    for (let i = 0; i < planes; i++) {
      const pose = planePose(g, i, Math.max(1, planes), t);
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(-pose.yaw);
      drawPlane(ctx, 0.85, false, true);
      ctx.restore();
    }
  } else {
    for (const wing of g.squad) {
      if (!wing.alive) continue;
      ctx.save();
      ctx.translate(wing.x, wing.y);
      const img = wing.src ? sheetImage(wing.src) : null;
      const nose = img ? planeNose(wing.src, img) : 0;
      ctx.rotate(-wing.yaw - nose);
      if (img) {
        const len = 36;
        const dh = len;
        const dw = len * (img.naturalWidth / Math.max(1, img.naturalHeight));
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else drawPlane(ctx, 0.72, false, true);
      ctx.restore();
    }
    if (g.aswBird) {
      ctx.save();
      ctx.translate(g.aswBird.x, g.aswBird.y);
      ctx.rotate(-g.aswBird.yaw);
      drawPlane(ctx, 0.72, false, true);
      ctx.restore();
    }
  }

  if (g.laserOn && g.mode === "play") {
    const f = fwd(g.player.yaw);
    const nose = shipLen(g) * 0.46;
    const x1 = g.player.x + f.x * nose;
    const y1 = g.player.y + f.y * nose;
    const x2 = g.player.x + f.x * (nose + g.laserRange);
    const y2 = g.player.y + f.y * (nose + g.laserRange);
    ctx.save();
    ctx.strokeStyle = "rgba(255, 236, 190, 0.35)";
    ctx.lineWidth = g.laserWidth * 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 248, 230, 0.9)";
    ctx.lineWidth = Math.max(2, g.laserWidth * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  for (const b of g.bullets) {
    if (!b.alive) continue;
    drawBullet(ctx, b.kind, b.friendly, b.x, b.y, b.vx, b.vy, b.r, b.caliber, b.main, b.aa, b.splash, b.shell, b.flown, b.h0 > 0, b.life, b.h1, b.h2 > 0, b.asw);
  }

  drawBooms(ctx, g);

  for (const p of g.particles) {
    if (!p.alive) continue;
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.kind === "wake") {
      const rad = p.size * (0.85 + 1.15 * (1 - a));
      ctx.strokeStyle = p.tint;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = a * 0.28;
      ctx.fillStyle = "#eef8fb";
      ctx.fill();
    } else if (p.kind === "smoke") {
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * (1.1 + (1 - a) * 1.4), p.size * (0.7 + (1 - a)), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === "spark") {
      const sp = Math.hypot(p.vx, p.vy) || 1;
      ctx.strokeStyle = p.tint;
      ctx.lineWidth = Math.max(1.2, p.size * 0.55);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - (p.vx / sp) * p.size * 2.6, p.y - (p.vy / sp) * p.size * 2.6);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  for (const p of g.pickups) {
    if (!p.alive) continue;
    const y = p.y + Math.sin(g.decor * 4 + p.x) * 3;
    const pulse = 0.65 + 0.35 * Math.sin(g.decor * 6);
    ctx.save();
    ctx.translate(p.x, y);
    ctx.scale(1 / z, 1 / z);
    ctx.fillStyle = `rgba(224, 164, 90, ${0.2 + pulse * 0.25})`;
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = "#f2d39a";
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.fillStyle = "#07161d";
    ctx.fillRect(-11, -11, 22, 22);
    ctx.fillStyle = "#f2d39a";
    ctx.font = "700 14px Barlow, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.kind, 0, 1);
    ctx.restore();
  }

  for (const f of g.floats) {
    const a = Math.max(0, f.life / f.max);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(f.x, f.y);
    ctx.scale(1 / z, 1 / z);
    ctx.font = "700 14px Barlow, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(7, 22, 29, 0.8)";
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.tint;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }

  if (g.bunker > 0 && g.mode === "play") {
    for (let i = 0; i < g.bunker; i++) {
      const a = g.decor * 1.3 + (i * Math.PI * 2) / 3;
      ctx.save();
      ctx.translate(g.player.x + Math.cos(a) * 58, g.player.y + Math.sin(a) * 58);
      ctx.rotate(a);
      ctx.fillStyle = "rgba(224, 164, 90, 0.85)";
      ctx.fillRect(-7, -3, 14, 6);
      ctx.restore();
    }
  }

  for (const f of g.flares) {
    ctx.strokeStyle = "rgba(255, 148, 54, 0.95)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(f.x - f.vx * 0.05, f.y - f.vy * 0.05);
    ctx.lineTo(f.x, f.y);
    ctx.stroke();
  }

  ctx.restore();

  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(3, 10, 14, 0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  if (g.player.hp > 0 && g.player.hp < g.player.maxHp * 0.32 && g.mode === "play") {
    ctx.fillStyle = "rgba(196, 69, 60, 0.16)";
    ctx.fillRect(0, 0, w, h);
  }
  drawScreenHazards(ctx, g, w, h);
  drawOffscreen(ctx, g, w, h, focusX, focusY, camX, camY, z);
}

function drawSmokes(ctx: CanvasRenderingContext2D, g: Game) {
  for (const s of g.smokes) {
    const rad = smokeRadius(s);
    const fade = Math.min(1, s.life / 4);
    const ally = s.owner === 0;
    const shift = Math.abs(Math.round(s.x * 0.23 + s.y * 0.17)) % 6;
    const frame = (Math.floor(g.time * 8) + shift) % 6;
    const img = fxImage(`smoke-${frame}`);
    ctx.save();
    ctx.globalAlpha = (ally ? 0.4 : 0.96) * fade;
    if (img) {
      const size = rad * 2.4;
      ctx.drawImage(img, s.x - size / 2, s.y - size / 2, size, size);
    } else {
      ctx.fillStyle = ally ? "rgba(226, 232, 230, 0.35)" : "rgba(214, 220, 216, 0.9)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function fxImage(name: string) {
  const known = fxImages.get(name);
  if (known) return known.complete && known.naturalWidth > 0 ? known : null;
  const img = new Image();
  img.src = `/fx/${name}.png`;
  fxImages.set(name, img);
  return null;
}

const fxImages = new Map<string, HTMLImageElement>();

function loopFrame(t: number, n: number, speed: number) {
  return ((Math.floor(t * speed) % n) + n) % n;
}

function ocean(
  ctx: CanvasRenderingContext2D,
  g: Game,
  w: number,
  h: number,
  focusX: number,
  focusY: number,
  camX: number,
  camY: number,
  z: number,
) {
  ctx.fillStyle = "#4b7596";
  ctx.fillRect(0, 0, w, h);
  const tile = 256;
  const x0 = camX - focusX / z;
  const y0 = camY - focusY / z;
  const frame = loopFrame(g.decor, 16, 4);
  const swell = fxImage(`sea-light-${frame}`);
  if (!swell) return;
  const i0 = Math.floor(x0 / tile);
  const j0 = Math.floor(y0 / tile);
  const i1 = Math.floor((x0 + w / z) / tile) + 1;
  const j1 = Math.floor((y0 + h / z) / tile) + 1;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x1 = focusX + (i * tile - camX) * z;
      const y1 = focusY + (j * tile - camY) * z;
      const x2 = focusX + ((i + 1) * tile - camX) * z;
      const y2 = focusY + ((j + 1) * tile - camY) * z;
      ctx.drawImage(swell, x1, y1, x2 - x1 + 0.5, y2 - y1 + 0.5);
    }
  }
}

function strokeSwell(
  ctx: CanvasRenderingContext2D,
  g: Game,
  w: number,
  z: number,
  x0: number,
  y0: number,
  focusX: number,
  focusY: number,
  camX: number,
  camY: number,
  worldH: number,
  spacing: number,
  freq: number,
  amp: number,
  color: string,
) {
  const start = Math.floor(y0 / spacing) * spacing;
  ctx.strokeStyle = color;
  ctx.lineWidth = spacing > 30 ? 1.6 : 1;
  for (let y = start; y < y0 + worldH + spacing; y += spacing) {
    ctx.beginPath();
    let started = false;
    for (let x = -20; x <= w + 20; x += spacing > 30 ? 18 : 14) {
      const wx = x0 + x / z;
      const o = Math.sin(wx * freq + g.decor * 0.7 + y * 0.01) * amp + Math.sin(wx * freq * 0.37 - g.decor * 0.35) * amp * 0.35;
      const sy = focusY + (y - camY) * z + o * z;
      if (!started) {
        ctx.moveTo(x, sy);
        started = true;
      } else ctx.lineTo(x, sy);
    }
    ctx.stroke();
  }
}

function shipLen(g: Game) {
  return g.play?.length && g.play.length > 0 ? g.play.length : HULL_LEN;
}

function foamHash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function drawHeading(ctx: CanvasRenderingContext2D, len = HULL_LEN) {
  ctx.save();
  ctx.strokeStyle = "rgba(224, 164, 90, 0.4)";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.52);
  ctx.lineTo(0, -len * 0.78);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawPlayerTurrets(ctx: CanvasRenderingContext2D, g: Game, flash: boolean) {
  const sprite = !!richelieuSprite();
  for (const i of [2, 3, 4, 0, 1]) {
    const m = MOUNTS[i];
    const ang = g.turretAng[i] ?? g.player.yaw + m.arc;
    const knocked = (m.main && g.player.bow < 0.22) || (!m.main && g.player.stern < 0.22);
    const reach = m.main ? m.len : m.len * 0.95;
    ctx.save();
    ctx.translate(m.lx, m.ly);
    if (sprite) {
      ctx.save();
      ctx.rotate(-m.arc);
      ctx.fillStyle = "#b0916c";
      ctx.beginPath();
      ctx.ellipse(0, m.main ? -5.5 : -3.6, m.main ? 9.2 : 6.4, m.main ? 18 : 12.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "rgba(8,14,18,0.38)";
    ctx.beginPath();
    ctx.ellipse(0.8, 1.6, m.main ? 7.6 : 5.4, m.main ? 5.1 : 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = knocked ? "#3a322e" : "#8e99a1";
    ctx.beginPath();
    ctx.arc(0, 0, m.main ? 6.5 : 4.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = knocked ? "#2a2420" : "#1c262c";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.save();
    ctx.rotate(wrapAng(g.player.yaw - ang));
    if (flash) ctx.globalAlpha = 0.72;
    turret(ctx, m.barrels, reach, flash ? "#f7fbfc" : knocked ? "#6a5c52" : m.main ? "#e7eef2" : "#d5dee4", knocked);
    ctx.globalAlpha = 1;
    const blast = g.turretFlash?.[i] ?? 0;
    if (blast > 0) {
      const a = Math.min(1, blast / 0.09);
      const grd = ctx.createRadialGradient(0, -reach, 0.5, 0, -reach, m.main ? 16 : 10);
      grd.addColorStop(0, `rgba(255, 246, 214, ${0.95 * a})`);
      grd.addColorStop(0.4, `rgba(255, 168, 64, ${0.55 * a})`);
      grd.addColorStop(1, "rgba(255, 120, 40, 0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(0, -reach, m.main ? 16 : 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }
}

function drawAa(ctx: CanvasRenderingContext2D, g: Game) {
  for (let i = 0; i < AA_MOUNTS.length; i++) {
    const m = AA_MOUNTS[i];
    const ang = g.aaAng?.[i] ?? g.player.yaw;
    ctx.save();
    ctx.translate(m.lx, m.ly);
    ctx.fillStyle = "#9aa6ae";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.rotate(wrapAng(g.player.yaw - ang));
    turret(ctx, 2, 6.2, "#d5dee4");
    const blast = g.aaFlash?.[i] ?? 0;
    if (blast > 0) {
      const a = Math.min(1, blast / 0.06);
      ctx.fillStyle = `rgba(255, 236, 190, ${0.85 * a})`;
      ctx.beginPath();
      ctx.arc(0, -6.2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }
}

const wakeFrames: Record<"main" | "narrow" | "bow", HTMLImageElement[]> = { main: [], narrow: [], bow: [] };

function wakeImage(kind: "main" | "narrow" | "bow", frame: number) {
  const list = wakeFrames[kind];
  if (!list[frame]) {
    const img = new Image();
    img.src = `/fx/wake-${kind}-${frame}.png`;
    list[frame] = img;
  }
  const img = list[frame];
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawFoams(ctx: CanvasRenderingContext2D, g: Game) {
  const frame = Math.floor((g.time || g.decor) / 0.11) % 4;
  for (const foam of g.foams) {
    if (foam.kind === "bow") continue;
    const img = wakeImage(foam.kind, frame);
    if (!img) continue;
    const fade = foam.life / foam.max;
    const alpha = fade * Math.min(1, foam.pace) * (foam.kind === "narrow" ? 0.8 : 0.92);
    if (alpha < 0.03) continue;
    const size = wakeSpan(foam.kind, foam.len, foam.pace);
    ctx.save();
    ctx.translate(foam.x, foam.y);
    ctx.rotate(Math.atan2(foam.dy, foam.dx));
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, -size.dw * 0.55, -size.dh / 2, size.dw, size.dh);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Onde d'étrave et sillage latéral, collés à la coque. Proue en -Y. */
function drawHullWash(ctx: CanvasRenderingContext2D, len: number, pace: number, time: number) {
  if (pace < 0.1) return;
  const img = wakeImage("bow", Math.floor(time / 0.11) % 4);
  if (!img) return;
  const beam = len <= 128 ? len * 0.12 : len <= 173 ? len * 0.145 : len <= 200 ? len * 0.16 : len * 0.18;
  const stations = len <= 128 ? 2 : len <= 200 ? 3 : 4;
  const fade = Math.min(1, (pace - 0.1) / 0.45);
  for (let i = 0; i < stations; i++) {
    const t = i / (stations - 1);
    const ly = -len * 0.46 + t * len * 0.78;
    const local = beam * (0.62 + 0.38 * Math.sin(Math.min(1, t * 0.85 + 0.12) * Math.PI));
    const dh = local * (i === 0 ? 2.7 : 2.25);
    const dw = dh * (img.naturalWidth / img.naturalHeight);
    ctx.save();
    ctx.translate(0, ly);
    ctx.rotate(-Math.PI / 2);
    ctx.globalAlpha = fade * (i === 0 ? 0.9 : 0.62);
    ctx.drawImage(img, -dw, -dh / 2, dw, dh);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawPlayShip(ctx: CanvasRenderingContext2D, g: Game, blink: boolean) {
  const ship = g.play;
  if (!ship) return;
  const pace = Math.min(1.35, Math.hypot(g.player.vx, g.player.vy) / 78);
  const len = shipLen(g);
  drawHullWash(ctx, len, pace, g.time || g.decor);
  const hull = sheetImage(ship.hull);
  const dh = len;
  const dw = hull ? dh * (hull.naturalWidth / hull.naturalHeight) : dh * (ship.hullW / Math.max(1, ship.hullH));
  const live = g.mode === "play" || g.mode === "pause" || g.mode === "level";
  const paintGun = (i: number) => {
    const m = ship.guns[i];
    const ang = live ? (g.gunAng[i] ?? g.player.yaw + m.rest) : g.player.yaw + m.rest;
    const img = sheetImage(m.src);
    ctx.save();
    ctx.translate(m.lx, m.ly);
    ctx.rotate(wrapAng(g.player.yaw - ang + m.artRest));
    const gw = m.w * m.draw;
    const gh = m.h * m.draw;
    const ox = m.pivotX * m.draw;
    const oy = m.pivotY * m.draw;
    if (img) ctx.drawImage(img, -gw / 2 - ox, -gh / 2 - oy, gw, gh);
    const flash = g.gunFlash[i] ?? 0;
    if (flash > 0 && m.kind !== "catapult") {
      const a = Math.min(1, flash / 0.1);
      const spots = m.tips.length ? m.tips : [{ x: Math.sin(m.artRest) * m.h * 0.48, y: -Math.cos(m.artRest) * m.h * 0.48 }];
      for (const tip of spots) {
        const tx = (tip.x - m.pivotX) * m.draw;
        const ty = (tip.y - m.pivotY) * m.draw;
        ctx.fillStyle = `rgba(255, 228, 180, ${0.8 * a})`;
        ctx.beginPath();
        ctx.arc(tx, ty, m.kind === "aa" ? 2.2 : m.kind === "main" ? 4.2 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };
  for (let i = 0; i < ship.guns.length; i++) if (ship.guns[i].underDeck) paintGun(i);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(4, 8, dw * 0.42, dh * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  if (blink) ctx.globalAlpha = 0.45;
  if (hull) ctx.drawImage(hull, -dw / 2, -dh / 2, dw, dh);
  else {
    ctx.fillStyle = "#9a8f82";
    ctx.strokeStyle = "#1c2428";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -dh * 0.5);
    ctx.lineTo(dw * 0.42, dh * 0.32);
    ctx.lineTo(dw * 0.22, dh * 0.5);
    ctx.lineTo(-dw * 0.22, dh * 0.5);
    ctx.lineTo(-dw * 0.42, dh * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < ship.guns.length; i++) if (!ship.guns[i].underDeck) paintGun(i);
}

const sheetImages = new Map<string, HTMLImageElement>();
function sheetImage(src: string) {
  if (typeof Image === "undefined") return null;
  let img = sheetImages.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    sheetImages.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

const noseCache = new Map<string, number>();

/** Avant du dessin : le bout étroit du fuselage, pas l'axe des ailes. */
function planeNose(src: string, img: HTMLImageElement) {
  const known = noseCache.get(src);
  if (known !== undefined) return known;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g || w < 4 || h < 4) return 0;
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h).data;
  const step = Math.max(1, Math.floor(Math.max(w, h) / 160));
  let n = 0;
  let sx = 0;
  let sy = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4 + 3] < 28) continue;
      sx += x;
      sy += y;
      n++;
    }
  }
  if (n < 12) {
    noseCache.set(src, 0);
    return 0;
  }
  const cx = sx / n;
  const cy = sy / n;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (data[(y * w + x) * 4 + 3] < 28) continue;
      const dx = x - cx;
      const dy = y - cy;
      xx += dx * dx;
      yy += dy * dy;
      xy += dx * dy;
    }
  }
  const phi = 0.5 * Math.atan2(2 * xy, xx - yy);
  const majorX = Math.cos(phi);
  const majorY = Math.sin(phi);
  const trace = xx + yy;
  const det = xx * yy - xy * xy;
  const disc = Math.sqrt(Math.max(0, (trace * trace) / 4 - det));
  const l1 = trace / 2 + disc;
  const l2 = Math.max(1, trace / 2 - disc);
  const wingAxis = l1 / l2 > 1.12;
  const fx = wingAxis ? -majorY : majorX;
  const fy = wingAxis ? majorX : majorY;
  const tip = (ux: number, uy: number) => {
    let maxF = -1e9;
    const samples: { f: number; lat: number }[] = [];
    const px = -uy;
    const py = ux;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (data[(y * w + x) * 4 + 3] < 28) continue;
        const f = (x - cx) * ux + (y - cy) * uy;
        const lat = (x - cx) * px + (y - cy) * py;
        if (f > maxF) maxF = f;
        samples.push({ f, lat });
      }
    }
    const gate = maxF - Math.max(5, Math.abs(maxF) * 0.2);
    let count = 0;
    let lat2 = 0;
    for (const sample of samples) {
      if (sample.f < gate) continue;
      count++;
      lat2 += sample.lat * sample.lat;
    }
    return count ? Math.sqrt(lat2 / count) : 1e6;
  };
  const forward = tip(fx, fy) <= tip(-fx, -fy);
  const dx = forward ? fx : -fx;
  const dy = forward ? fy : -fy;
  const ang = Math.atan2(dx, -dy);
  noseCache.set(src, ang);
  return ang;
}

function drawRichelieuSprite(ctx: CanvasRenderingContext2D, img: HTMLImageElement, blink: boolean) {
  const dh = HULL_LEN;
  const dw = HULL_LEN * (img.naturalWidth / img.naturalHeight);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(4, 8, dw * 0.42, dh * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  const flick = 0.62 + 0.38 * Math.sin(t * 17 + x);
  const flick2 = 0.7 + 0.3 * Math.sin(t * 23 + y);
  const lean = Math.sin(t * 5 + x) * s * 0.25;
  ctx.save();
  ctx.fillStyle = `rgba(18, 16, 14, ${0.28 + 0.22 * flick})`;
  ctx.beginPath();
  ctx.ellipse(x + lean, y - s * 2.1, s * 0.95, s * 0.62, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(168, 36, 14, 0.92)";
  ctx.beginPath();
  ctx.moveTo(x - s * 0.62, y + s * 0.4);
  ctx.quadraticCurveTo(x - s * 0.2 + lean, y - s * 1.35 * flick, x + lean * 0.4, y - s * 2.35 * flick);
  ctx.quadraticCurveTo(x + s * 0.25 + lean, y - s * 1.2 * flick2, x + s * 0.62, y + s * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255, 168, 48, 0.95)";
  ctx.beginPath();
  ctx.moveTo(x - s * 0.28, y + s * 0.28);
  ctx.quadraticCurveTo(x, y - s * 1.15 * flick2, x + s * 0.28, y + s * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255, 236, 180, 0.95)";
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.05, s * 0.14, s * 0.28 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAvaries(ctx: CanvasRenderingContext2D, g: Game) {
  const L = shipLen(g);
  const fires = g.player.fires;
  const flood = g.player.flood;
  if (flood > 0.04) {
    const frame = loopFrame(g.decor, 4, 5);
    const sheet = fxImage(`flood-sheet-${frame}`);
    const jet = fxImage(`flood-jet-${(frame + 1) % 4}`);
    if (sheet) {
      const len = L * (0.26 + flood * 0.5);
      const wide = len * (sheet.naturalWidth / sheet.naturalHeight);
      ctx.save();
      ctx.globalAlpha = Math.min(0.9, 0.28 + flood * 0.62);
      ctx.drawImage(sheet, -wide / 2, -len / 2 + 8, wide, len);
      ctx.restore();
    }
    if (jet) {
      const jh = 18 + flood * 26;
      const jw = jh * (jet.naturalWidth / jet.naturalHeight);
      ctx.drawImage(jet, -14 - jw / 2, L * 0.06 - jh / 2, jw, jh);
      if (flood > 0.5) ctx.drawImage(jet, 8 - jw / 2, -L * 0.16 - jh / 2, jw * 0.8, jh * 0.8);
    }
  }
  if (fires > 0.08) {
    const major = fires > 0.45;
    const base = loopFrame(g.decor, 4, 7);
    const spots: [number, number, number, boolean][] = major
      ? [
          [0, -L * 0.02, 0.36, true],
          [5, L * 0.2, 0.15, false],
          [-4, -L * 0.24, 0.14, false],
        ]
      : [
          [0, -L * 0.14, 0.16, false],
          [4, L * 0.1, 0.12, false],
          [-3, L * 0.3, 0.11, false],
        ];
    const n = Math.min(spots.length, major ? 1 + Math.ceil((fires - 0.4) * 5) : 1 + Math.ceil(fires * 2.2));
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      const pic = fxImage(`${s[3] ? "fire-major" : "fire-light"}-${(base + i) % 4}`);
      if (!pic) continue;
      const hh = L * s[2] * (0.8 + fires * 0.3);
      const ww = hh * (pic.naturalWidth / pic.naturalHeight);
      ctx.drawImage(pic, s[0] - ww / 2, s[1] - hh * 0.78, ww, hh);
    }
  }
  if (g.repairLeft > 0 || (g.sealed && flood > 0.02)) {
    ctx.strokeStyle = "rgba(224, 164, 90, 0.75)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(-L * 0.1, -L * 0.52, L * 0.2, L * 1.04);
    ctx.setLineDash([]);
  }
}

const BOOM_ART = {
	ap: { n: 4, w: 155, h: 130 },
	he: { n: 4, w: 172, h: 121 },
	aa: { n: 4, w: 108, h: 80 },
	torp: { n: 4, w: 313, h: 281 },
	bomb: { n: 4, w: 255, h: 224 },
	skip: { n: 4, w: 195, h: 150 },
	asw: { n: 4, w: 255, h: 191 },
	mag: { n: 8, w: 232, h: 187 },
} as const;

const boomFrames: Record<"ap" | "he" | "aa" | "torp" | "bomb" | "skip" | "asw" | "mag", HTMLImageElement[]> = {
	ap: [],
	he: [],
	aa: [],
	torp: [],
	bomb: [],
	skip: [],
	asw: [],
	mag: [],
};

function boomImage(style: "ap" | "he" | "aa" | "torp" | "bomb" | "skip" | "asw" | "mag", frame: number) {
	const list = boomFrames[style];
	if (!list[frame]) {
		const img = new Image();
		img.src = `/fx/boom-${style}-${frame}.png`;
		list[frame] = img;
	}
	const img = list[frame];
	return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawBoomSprite(ctx: CanvasRenderingContext2D, b: Boom) {
	const style = b.art;
	if (!style) return false;
	const spec = BOOM_ART[style];
	const t = 1 - Math.max(0, b.life / b.max);
	const frame = Math.min(spec.n - 1, Math.floor(t * spec.n));
	const img = boomImage(style, frame);
	if (!img) return false;
	const mm = b.caliber && b.caliber > 0 ? b.caliber : style === "aa" ? 40 : 152;
	const ref = style === "aa" ? 70 : style === "torp" ? 380 : 380;
	const mag = style === "mag";
	const deck = style === "torp" || style === "bomb" || style === "skip" || style === "asw";
	const size = mag
		? 248 * Math.max(0.42, Math.min(1.2, b.scale || 1))
		: (style === "asw" ? 116 : style === "skip" ? 118 : style === "bomb" ? 112 : style === "torp" ? 124 : 54) * (deck ? Math.max(0.85, b.scale) : mm / ref);
	const s = size / spec.w;
	const wide = mag || deck;
	const dw = wide ? size : spec.w * s;
	const dh = wide ? size * (img.naturalHeight / img.naturalWidth) : spec.h * s;
	const slot = 1 / spec.n;
	const into = (t - frame * slot) / slot;
	ctx.globalAlpha = frame < spec.n - 1 ? 1 : Math.max(0, 1 - into);
	ctx.drawImage(img, b.x - dw / 2, b.y - dh * (style === "torp" ? 0.58 : 0.5), dw, dh);
	ctx.globalAlpha = 1;
	return true;
}

function drawBooms(ctx: CanvasRenderingContext2D, g: Game) {
  for (const b of g.booms) {
    if (b.art && drawBoomSprite(ctx, b)) continue;
    const t = 1 - Math.max(0, b.life / b.max);
    const fade = 1 - t;
    const s = b.scale;
    const x = b.x;
    const y = b.y;
    const wet = b.style === "water";
    const flak = b.style === "flak";
    const ring = (6 + t * (flak ? 48 : 82)) * s;
    ctx.globalAlpha = fade * (flak ? 0.45 : 0.8);
    ctx.strokeStyle = flak ? "rgba(70, 64, 58, 0.9)" : wet ? "rgba(220, 246, 250, 0.95)" : "rgba(255, 214, 150, 0.95)";
    ctx.lineWidth = 1.5 + fade * (flak ? 2 : 4) * s;
    ctx.beginPath();
    ctx.arc(x, y, ring, 0, Math.PI * 2);
    ctx.stroke();
    if (!wet && !flak) {
      const r = (8 + t * 34) * s;
      const fire = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      fire.addColorStop(0, `rgba(255, 248, 220, ${fade})`);
      fire.addColorStop(0.32, `rgba(255, 150, 40, ${0.85 * fade})`);
      fire.addColorStop(0.68, `rgba(170, 36, 12, ${0.45 * fade})`);
      fire.addColorStop(1, "rgba(40, 16, 8, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = fire;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (wet || b.style === "ship") {
      const r = (7 + t * 26) * s;
      const foam = ctx.createRadialGradient(x, y, 0, x, y, r);
      foam.addColorStop(0, `rgba(255, 255, 255, ${0.85 * fade})`);
      foam.addColorStop(0.45, `rgba(160, 220, 230, ${0.4 * fade})`);
      foam.addColorStop(1, "rgba(10, 40, 48, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = foam;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const n = flak ? 7 : b.style === "air" ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + t * (flak ? 0.4 : 1.4);
      const d = t * (flak ? 16 : 20) * s;
      const sr = (flak ? 7 : 5) + t * (flak ? 18 : 14) * s;
      ctx.globalAlpha = fade * (flak ? 0.55 : wet ? 0.28 : 0.4);
      ctx.fillStyle = flak ? "rgba(86, 78, 70, 0.92)" : wet ? "rgba(214, 238, 244, 0.9)" : "rgba(22, 18, 16, 0.9)";
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(ang) * d, y + Math.sin(ang) * d - t * (flak ? 4 : 12) * s, sr, sr * (flak ? 0.62 : 0.72), ang, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawScreenHazards(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number) {
  if (g.mode === "menu") return;
  const fires = g.player.fires;
  const flood = g.player.flood;
  const time = g.time || g.decor;
  if (fires > 0.12) {
    const depth = h * (0.2 + fires * 0.07);
    const shade = ctx.createLinearGradient(0, 0, 0, depth);
    shade.addColorStop(0, `rgba(6, 6, 6, ${Math.min(0.78, 0.22 + fires * 0.18)})`);
    shade.addColorStop(1, "rgba(6, 6, 6, 0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, depth);
    const n = 7 + Math.ceil(fires) * 5;
    for (let i = 0; i < n; i++) {
      const speed = 0.12 + (i % 5) * 0.035;
      const u = (time * speed + i * 0.17) % 1;
      const x = ((i * 83 + Math.sin(time * 0.35 + i) * 48) % w + w) % w;
      const y = (1 - u) * depth - 16;
      const r = 16 + (i % 4) * 12 + fires * 7;
      ctx.fillStyle = `rgba(10, 10, 10, ${0.12 + (1 - u) * 0.38})`;
      ctx.beginPath();
      ctx.ellipse(x, Math.max(-r, y), r * 1.5, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (flood > 0.02) {
    const band = h * (0.14 + flood * 0.2);
    const wash = ctx.createLinearGradient(0, h - band, 0, h);
    wash.addColorStop(0, "rgba(8, 36, 48, 0)");
    wash.addColorStop(1, `rgba(4, 42, 56, ${Math.min(0.62, 0.16 + flood * 0.42)})`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, h - band, w, band);
    const n = 12 + Math.ceil(flood * 22);
    for (let i = 0; i < n; i++) {
      const speed = 0.22 + (i % 4) * 0.07;
      const u = (time * speed + i * 0.31) % 1;
      const x = ((i * 67 + Math.sin(time * 0.8 + i) * 22) % w + w) % w;
      const y = h - u * band * 1.2;
      const r = 2 + (i % 5) * 1.7 + flood * 2.2;
      ctx.strokeStyle = `rgba(214, 242, 248, ${0.2 + (1 - u) * 0.6})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(186, 230, 238, ${0.08 + (1 - u) * 0.2})`;
      ctx.fill();
    }
  }
}

function drawOffscreen(
  ctx: CanvasRenderingContext2D,
  g: Game,
  w: number,
  h: number,
  focusX: number,
  focusY: number,
  camX: number,
  camY: number,
  z: number,
) {
  if (g.mode !== "play" && g.mode !== "pause") return;
  const pad = 36;
  const cx = w / 2;
  const cy = h / 2;
  const marks: { x: number; y: number; tint: string; label: string; big?: boolean; quiet?: boolean }[] = [];
  for (const p of g.pickups) {
    if (p.alive) marks.push({ x: p.x, y: p.y, tint: "#e0a45a", label: p.kind });
  }
  for (const e of g.enemies) {
    if (!e.alive || e.sub) continue;
    if (e.mark === "boss") marks.push({ x: e.x, y: e.y, tint: "#ffb15a", label: "!", big: true });
    else if (e.mark === "bb") marks.push({ x: e.x, y: e.y, tint: "#e07068", label: "BB" });
    else if (e.mark === "cv") marks.push({ x: e.x, y: e.y, tint: "#9ec7d6", label: "CV" });
    else marks.push({ x: e.x, y: e.y, tint: "#9aafb6", label: "", quiet: true });
  }
  ctx.save();
  ctx.font = "700 11px Barlow, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const m of marks) {
    const sx = focusX + (m.x - camX) * z;
    const sy = focusY + (m.y - camY) * z;
    if (sx > pad && sx < w - pad && sy > pad && sy < h - pad) continue;
    const dx = sx - cx || 0.001;
    const dy = sy - cy || 0.001;
    const k = Math.min((w / 2 - pad) / Math.abs(dx), (h / 2 - pad) / Math.abs(dy));
    const x = cx + dx * k;
    const y = cy + dy * k;
    const ang = Math.atan2(dy, dx);
    const pulse = 0.75 + 0.25 * Math.sin((g.time || g.decor) * (m.big ? 8 : 5) + m.x);
    const scale = m.big ? 1.55 : m.quiet ? 0.55 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(scale, scale);
    ctx.globalAlpha = m.quiet ? pulse * 0.42 : pulse;
    ctx.fillStyle = m.tint;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (m.quiet) continue;
    const lx = x - Math.cos(ang) * 18;
    const ly = y - Math.sin(ang) * 18;
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = "rgba(7, 22, 29, 0.88)";
    ctx.beginPath();
    ctx.arc(lx, ly, m.big ? 13 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = m.tint;
    ctx.stroke();
    ctx.fillStyle = m.tint;
    ctx.fillText(m.label, lx, ly + 0.5);
  }
  ctx.restore();
}
function wrapAng(d: number) {
	const tau = Math.PI * 2;
	while (d > Math.PI) d -= tau;
	while (d < -Math.PI) d += tau;
	return d;
}
function turretRot(shipYaw: number, targetYaw: number, arc: number, half: number) {
	let from = wrapAng(wrapAng(targetYaw - shipYaw) - arc);
	if (Math.abs(from) > half) from = Math.sign(from) * half;
	return wrapAng(shipYaw - (shipYaw + arc + from));
}
function hull(ctx: CanvasRenderingContext2D, len: number, beam: number) {
	ctx.beginPath();
	ctx.moveTo(0, -len * .52);
	ctx.quadraticCurveTo(beam * .72, -len * .28, beam * .5, -len * .02);
	ctx.lineTo(beam * .46, len * .28);
	ctx.quadraticCurveTo(beam * .36, len * .46, 0, len * .5);
	ctx.quadraticCurveTo(-beam * .36, len * .46, -beam * .46, len * .28);
	ctx.lineTo(-beam * .5, -len * .02);
	ctx.quadraticCurveTo(-beam * .72, -len * .28, 0, -len * .52);
	ctx.closePath();
}
function turret(ctx: CanvasRenderingContext2D, barrels: number, length: number, color: string, knocked = false) {
	const wide = barrels > 3;
	const hw = wide ? 5.4 : 4;
	const hh = wide ? 4.2 : 3.2;
	ctx.fillStyle = knocked ? "#2a221e" : "#243038";
	ctx.beginPath();
	ctx.moveTo(-hw, hh * .15);
	ctx.lineTo(-hw * .82, -hh * .55);
	ctx.lineTo(hw * .82, -hh * .55);
	ctx.lineTo(hw, hh * .15);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = knocked ? "#4a3e36" : color;
	ctx.fillRect(-hw * .62, -hh * .28, hw * 1.24, hh * .38);
	const gap = wide ? 2.15 : 1.75;
	const bw = wide ? 1.7 : 1.4;
	const span = (barrels - 1) * gap;
	for (let i = 0; i < barrels; i++) {
		const ox = -span / 2 + i * gap;
		ctx.fillStyle = knocked ? "#161210" : "#12181c";
		ctx.fillRect(ox - bw / 2, -length, bw, length - hh * .15);
		ctx.fillStyle = knocked ? "#6d5b4c" : "#f4f7f8";
		ctx.fillRect(ox - bw / 2 - .2, -length - .4, bw + .4, bw * .7);
	}
}

function richelieuHull(ctx: CanvasRenderingContext2D) {
	ctx.beginPath();
	ctx.moveTo(0, -50);
	ctx.bezierCurveTo(4.2, -48, 8.4, -40, 8.6, -28);
	ctx.lineTo(8.4, -8);
	ctx.lineTo(8.1, 14);
	ctx.lineTo(7.2, 30);
	ctx.quadraticCurveTo(5.4, 44, 0, 48);
	ctx.quadraticCurveTo(-5.4, 44, -7.2, 30);
	ctx.lineTo(-8.1, 14);
	ctx.lineTo(-8.4, -8);
	ctx.lineTo(-8.6, -28);
	ctx.bezierCurveTo(-8.4, -40, -4.2, -48, 0, -50);
	ctx.closePath();
}

function drawRichelieu(ctx: CanvasRenderingContext2D, flash: boolean, decor: number) {
	ctx.save();
	ctx.translate(3.2, 5);
	ctx.fillStyle = "rgba(0,0,0,0.26)";
	richelieuHull(ctx);
	ctx.fill();
	ctx.restore();
	ctx.save();
	ctx.translate(0, 1.4);
	ctx.fillStyle = flash ? "#8ea0aa" : "#24323b";
	richelieuHull(ctx);
	ctx.fill();
	ctx.restore();
	richelieuHull(ctx);
	const deck = ctx.createLinearGradient(0, -50, 0, 48);
	deck.addColorStop(0, flash ? "#f7fbfc" : "#e7eef2");
	deck.addColorStop(.42, flash ? "#f4f7f8" : "#c9d3db");
	deck.addColorStop(1, flash ? "#e7eef2" : "#b3bdc6");
	ctx.fillStyle = deck;
	ctx.fill();
	ctx.strokeStyle = "#172127";
	ctx.lineWidth = 1.2;
	ctx.stroke();
	ctx.strokeStyle = "rgba(36, 48, 56, 0.28)";
	ctx.lineWidth = .6;
	ctx.beginPath();
	ctx.moveTo(0, -40);
	ctx.lineTo(0, 40);
	ctx.moveTo(-6.4, -36);
	ctx.lineTo(6.4, -36);
	ctx.moveTo(-6.2, 22);
	ctx.lineTo(6.2, 22);
	ctx.stroke();
	ctx.fillStyle = "#2456c9";
	ctx.fillRect(-3.1, -47, 1.9, 5.4);
	ctx.fillStyle = "#f7fafb";
	ctx.fillRect(-1.05, -47, 2.1, 5.4);
	ctx.fillStyle = "#c4453c";
	ctx.fillRect(1.15, -47, 1.9, 5.4);
	ctx.strokeStyle = "#9aa8b0";
	ctx.lineWidth = 1.1;
	ctx.beginPath();
	ctx.moveTo(-6.6, -36);
	ctx.lineTo(0, -40.5);
	ctx.lineTo(6.6, -36);
	ctx.stroke();
	ctx.fillStyle = "#6d5438";
	ctx.fillRect(-2.5, -1, 5, 7);
	ctx.fillStyle = "#243038";
	ctx.fillRect(-1.7, .2, 3.4, 4.2);
	ctx.fillStyle = "#d7e0e6";
	ctx.fillRect(-1.5, .6, 3, .7);
	ctx.fillRect(-1.5, 2.2, 3, .7);
	ctx.strokeStyle = "#1c262c";
	ctx.lineWidth = 1.15;
	ctx.beginPath();
	ctx.moveTo(0, -1);
	ctx.lineTo(0, -9);
	ctx.moveTo(-4.5, -6);
	ctx.lineTo(4.5, -6);
	ctx.stroke();
	ctx.fillStyle = "#2c363d";
	ctx.beginPath();
	ctx.ellipse(0, 9.5, 2.7, 4.2, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = "#10161b";
	ctx.lineWidth = 1;
	ctx.stroke();
	ctx.fillStyle = "#12181c";
	ctx.beginPath();
	ctx.ellipse(0, 9.5, 1.35, 2.2, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = `rgba(226, 230, 232, ${.2 + (.45 + .55 * Math.sin(decor * 3.2)) * .28})`;
	ctx.beginPath();
	ctx.ellipse(2, 5.5, 2.4, 2.8, .2, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = "#7a6248";
	ctx.lineWidth = .9;
	ctx.beginPath();
	ctx.moveTo(-2.4, 21);
	ctx.lineTo(-.8, 27);
	ctx.moveTo(2.4, 21);
	ctx.lineTo(.8, 27);
	ctx.stroke();
	ctx.fillStyle = "#8d6b4c";
	ctx.beginPath();
	ctx.moveTo(4.8, 22);
	ctx.lineTo(7.2, 24);
	ctx.lineTo(6.4, 26);
	ctx.lineTo(4.4, 24.2);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = "#5a6770";
	for (const [x, y] of [
		[-6.6, 0],
		[6.6, 0],
		[-6.2, 20],
		[6.2, 20]
	]) {
		ctx.beginPath();
		ctx.arc(x, y, 1.05, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.strokeStyle = "#e6eef2";
	ctx.lineWidth = .9;
	ctx.beginPath();
	ctx.moveTo(-2.4, 41);
	ctx.lineTo(0, 46.5);
	ctx.lineTo(2.4, 41);
	ctx.stroke();
}



function drawDestroyer(ctx: CanvasRenderingContext2D, scale: number, flash: boolean, elite: boolean, friend: boolean, shipYaw: number, aimYaw: number) {
	ctx.save();
	ctx.scale(scale, scale);
	ctx.fillStyle = "rgba(0,0,0,0.22)";
	ctx.beginPath();
	ctx.ellipse(2, 5, 6, 20, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(0, -26);
	ctx.bezierCurveTo(5.2, -22, 5.6, -12, 5.2, 4);
	ctx.lineTo(4.4, 16);
	ctx.quadraticCurveTo(3, 24, 0, 26);
	ctx.quadraticCurveTo(-3, 24, -4.4, 16);
	ctx.lineTo(-5.2, 4);
	ctx.bezierCurveTo(-5.6, -12, -5.2, -22, 0, -26);
	ctx.closePath();
	ctx.fillStyle = flash ? "#fff" : friend ? "#c5d2de" : elite ? "#8e9894" : "#5e6b73";
	ctx.fill();
	ctx.strokeStyle = elite ? "#e0a45a" : "#1c262c";
	ctx.lineWidth = elite ? 1.4 : 1;
	ctx.stroke();
	ctx.fillStyle = friend ? "#8d6b4c" : "#2c363c";
	ctx.fillRect(-1.8, -2, 3.6, 10);
	ctx.fillStyle = "#1a2228";
	ctx.beginPath();
	ctx.ellipse(0, 2, 1.5, 2.4, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.ellipse(0, 8, 1.3, 2.1, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#243038";
	ctx.fillRect(-4.2, 4, 8.4, 1.6);
	ctx.save();
	ctx.translate(0, -12);
	ctx.rotate(turretRot(shipYaw, aimYaw, 0, 2.4));
	turret(ctx, 2, 8, friend ? "#8ea0ae" : "#4c585f");
	ctx.restore();
	ctx.save();
	ctx.translate(0, 14);
	ctx.rotate(turretRot(shipYaw, aimYaw, Math.PI, 2.2));
	turret(ctx, 2, 7, friend ? "#8ea0ae" : "#4c585f");
	ctx.restore();
	ctx.restore();
}
function drawCruiser(ctx: CanvasRenderingContext2D, flash: boolean, elite: boolean, shipYaw: number, aimYaw: number) {
	ctx.fillStyle = "rgba(0,0,0,0.22)";
	ctx.beginPath();
	ctx.ellipse(2.5, 6, 8, 24, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(0, -32);
	ctx.bezierCurveTo(7, -28, 8.2, -16, 7.6, 2);
	ctx.lineTo(6.6, 20);
	ctx.quadraticCurveTo(4.5, 30, 0, 33);
	ctx.quadraticCurveTo(-4.5, 30, -6.6, 20);
	ctx.lineTo(-7.6, 2);
	ctx.bezierCurveTo(-8.2, -16, -7, -28, 0, -32);
	ctx.closePath();
	ctx.fillStyle = flash ? "#fff" : elite ? "#9aa49c" : "#66727c";
	ctx.fill();
	ctx.strokeStyle = elite ? "#e0a45a" : "#182228";
	ctx.lineWidth = elite ? 1.5 : 1;
	ctx.stroke();
	ctx.fillStyle = "#2a333a";
	ctx.fillRect(-2.4, -2, 4.8, 12);
	ctx.fillStyle = "#141c22";
	ctx.beginPath();
	ctx.ellipse(-1.2, 4, 1.3, 2.6, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.ellipse(1.2, 9, 1.3, 2.4, 0, 0, Math.PI * 2);
	ctx.fill();
	for (const y of [-16, -8]) {
		ctx.save();
		ctx.translate(0, y);
		ctx.rotate(turretRot(shipYaw, aimYaw, 0, 2.35));
		turret(ctx, 2, 9, "#4a555c");
		ctx.restore();
	}
	for (const y of [16, 22]) {
		ctx.save();
		ctx.translate(0, y);
		ctx.rotate(turretRot(shipYaw, aimYaw, Math.PI, 2.2));
		turret(ctx, 2, 8, "#4a555c");
		ctx.restore();
	}
}
function drawBoss(ctx: CanvasRenderingContext2D, flash: boolean, shipYaw: number, aimYaw: number) {
	ctx.scale(1.28, 1.28);
	ctx.beginPath();
	ctx.moveTo(0, -40);
	ctx.bezierCurveTo(8, -36, 10.4, -22, 9.6, -4);
	ctx.lineTo(8.6, 18);
	ctx.quadraticCurveTo(6, 36, 0, 40);
	ctx.quadraticCurveTo(-6, 36, -8.6, 18);
	ctx.lineTo(-9.6, -4);
	ctx.bezierCurveTo(-10.4, -22, -8, -36, 0, -40);
	ctx.closePath();
	ctx.fillStyle = flash ? "#f4f7f8" : "#4a555e";
	ctx.fill();
	ctx.strokeStyle = "#c4453c";
	ctx.lineWidth = 1.5;
	ctx.stroke();
	ctx.fillStyle = "#242c32";
	ctx.fillRect(-3.2, -6, 6.4, 16);
	ctx.fillStyle = "#12181c";
	ctx.beginPath();
	ctx.ellipse(0, 2, 2.2, 3.4, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.ellipse(0, 10, 2.1, 3.2, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = "#d7dee3";
	ctx.lineWidth = .8;
	ctx.beginPath();
	ctx.moveTo(0, -10);
	ctx.lineTo(0, -22);
	ctx.stroke();
	for (const y of [-24, -14]) {
		ctx.save();
		ctx.translate(0, y);
		ctx.rotate(turretRot(shipYaw, aimYaw, 0, 2.4));
		turret(ctx, 2, 11, "#3c464e");
		ctx.restore();
	}
	for (const y of [16, 24]) {
		ctx.save();
		ctx.translate(0, y);
		ctx.rotate(turretRot(shipYaw, aimYaw, Math.PI, 2.3));
		turret(ctx, 2, 11, "#3c464e");
		ctx.restore();
	}
}
function drawUboot(ctx: CanvasRenderingContext2D, flash: boolean, shipYaw: number, aimYaw: number) {
	ctx.globalAlpha = .9;
	ctx.fillStyle = "rgba(186, 214, 214, 0.18)";
	ctx.beginPath();
	ctx.ellipse(0, 2, 14, 26, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = flash ? "#d5e4ea" : "#1a3038";
	ctx.beginPath();
	ctx.moveTo(0, -24);
	ctx.bezierCurveTo(5.5, -20, 7.2, -8, 7.4, 2);
	ctx.bezierCurveTo(7.2, 10, 5.2, 18, 0, 24);
	ctx.bezierCurveTo(-5.2, 18, -7.2, 10, -7.4, 2);
	ctx.bezierCurveTo(-7.2, -8, -5.5, -20, 0, -24);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = flash ? "#eef6f8" : "#2a4650";
	ctx.fillRect(-5.2, -2, 10.4, 9);
	ctx.fillStyle = "#102228";
	ctx.fillRect(-2.2, -1, 4.4, 5);
	ctx.strokeStyle = "#9fd0c8";
	ctx.lineWidth = .8;
	ctx.beginPath();
	ctx.moveTo(0, -4);
	ctx.lineTo(0, -9);
	ctx.stroke();
	ctx.save();
	ctx.translate(0, -12);
	ctx.rotate(turretRot(shipYaw, aimYaw, 0, 2.6));
	turret(ctx, 1, 5, "#3d555c");
	ctx.restore();
	ctx.fillStyle = "rgba(230, 244, 246, 0.7)";
	ctx.beginPath();
	ctx.arc(0, -20, 1.5, 0, Math.PI * 2);
	ctx.fill();
	ctx.globalAlpha = 1;
}
function drawSboot(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.beginPath();
	ctx.moveTo(0, -16);
	ctx.lineTo(4.2, -8);
	ctx.lineTo(4.6, 10);
	ctx.lineTo(0, 15);
	ctx.lineTo(-4.6, 10);
	ctx.lineTo(-4.2, -8);
	ctx.closePath();
	ctx.fillStyle = flash ? "#fff" : "#8b949c";
	ctx.fill();
	ctx.strokeStyle = "#1c262c";
	ctx.stroke();
	ctx.strokeStyle = "#243038";
	ctx.lineWidth = 1.2;
	ctx.beginPath();
	ctx.moveTo(-2.2, -6);
	ctx.lineTo(-2.2, 4);
	ctx.moveTo(2.2, -6);
	ctx.lineTo(2.2, 4);
	ctx.stroke();
	ctx.fillStyle = "#2a343c";
	ctx.fillRect(-1.6, -1, 3.2, 5);
}
function drawPlane(ctx: CanvasRenderingContext2D, scale: number, flash: boolean, friend: boolean) {
	ctx.save();
	ctx.scale(scale, scale);
	ctx.fillStyle = "rgba(0,0,0,0.2)";
	ctx.beginPath();
	ctx.ellipse(3, 4, 10, 3, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = flash ? "#fff" : friend ? "#c5d4e4" : "#66746c";
	ctx.beginPath();
	ctx.moveTo(-18, 3);
	ctx.lineTo(-3, -1);
	ctx.lineTo(0, -3);
	ctx.lineTo(3, -1);
	ctx.lineTo(18, 3);
	ctx.lineTo(13, 6);
	ctx.lineTo(0, 3);
	ctx.lineTo(-13, 6);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = flash ? "#fff" : friend ? "#8ea2b4" : "#46524c";
	ctx.beginPath();
	ctx.ellipse(0, 0, 2.3, 12, 0, 0, Math.PI * 2);
	ctx.fill();
	if (!friend) {
		ctx.fillStyle = "#f2f2f0";
		ctx.fillRect(-5, -1.1, 10, 2.2);
		ctx.fillRect(-1.1, -5, 2.2, 10);
		ctx.fillStyle = "#161616";
		ctx.fillRect(-3.4, -.7, 6.8, 1.4);
		ctx.fillRect(-.7, -3.4, 1.4, 6.8);
	} else {
		ctx.fillStyle = "#2456c9";
		ctx.fillRect(-4, -.8, 2.4, 1.6);
		ctx.fillStyle = "#f4f7f8";
		ctx.fillRect(-1.4, -.8, 2.4, 1.6);
		ctx.fillStyle = "#c4453c";
		ctx.fillRect(1.2, -.8, 2.4, 1.6);
	}
	ctx.restore();
}
function drawStuka(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.save();
	ctx.scale(1.05, 1.05);
	ctx.fillStyle = flash ? "#fff" : "#5c675f";
	ctx.beginPath();
	ctx.moveTo(-20, 5);
	ctx.lineTo(-12, 1);
	ctx.lineTo(-4, 4);
	ctx.lineTo(0, -2);
	ctx.lineTo(4, 4);
	ctx.lineTo(12, 1);
	ctx.lineTo(20, 5);
	ctx.lineTo(14, 8);
	ctx.lineTo(4, 6);
	ctx.lineTo(0, 3);
	ctx.lineTo(-4, 6);
	ctx.lineTo(-14, 8);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = flash ? "#fff" : "#3e4842";
	ctx.beginPath();
	ctx.ellipse(0, 0, 2.2, 13, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#e8e6e2";
	ctx.fillRect(-4.5, -.9, 9, 1.8);
	ctx.fillRect(-.9, -4.5, 1.8, 9);
	ctx.fillStyle = "#161616";
	ctx.fillRect(-3, -.55, 6, 1.1);
	ctx.fillRect(-.55, -3, 1.1, 6);
	ctx.fillStyle = "#1a1a1a";
	ctx.beginPath();
	ctx.ellipse(0, 4.2, 1.6, 2.4, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}
function drawBomber(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.save();
	ctx.scale(1.15, 1.15);
	drawPlane(ctx, 1, flash, false);
	ctx.fillStyle = flash ? "#fff" : "#46524c";
	ctx.fillRect(-14, 1, 5, 3);
	ctx.fillRect(9, 1, 5, 3);
	ctx.restore();
}
function drawKamikaze(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.save();
	ctx.scale(0.82, 0.82);
	ctx.fillStyle = flash ? "#fff" : "#c4453c";
	ctx.beginPath();
	ctx.moveTo(0, -14);
	ctx.lineTo(3.2, -4);
	ctx.lineTo(16, 2);
	ctx.lineTo(4, 3);
	ctx.lineTo(1.4, 12);
	ctx.lineTo(0, 6);
	ctx.lineTo(-1.4, 12);
	ctx.lineTo(-4, 3);
	ctx.lineTo(-16, 2);
	ctx.lineTo(-3.2, -4);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = "#f4f7f8";
	ctx.fillRect(-3.2, -2, 6.4, 2.2);
	ctx.fillStyle = "#f2d39a";
	ctx.beginPath();
	ctx.arc(0, -6, 1.5, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}
function drawTorpeur(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.save();
	ctx.fillStyle = flash ? "#fff" : "#3d6f86";
	ctx.beginPath();
	ctx.ellipse(0, 0, 2.4, 15, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(-18, 2);
	ctx.lineTo(-2, -1);
	ctx.lineTo(2, -1);
	ctx.lineTo(18, 2);
	ctx.lineTo(14, 5);
	ctx.lineTo(0, 2);
	ctx.lineTo(-14, 5);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = "#d5e4ea";
	ctx.beginPath();
	ctx.ellipse(0, 5, 1.1, 4.2, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#c4453c";
	ctx.fillRect(-1.2, 8.2, 2.4, 1.6);
	ctx.fillStyle = "#e8e6e2";
	ctx.fillRect(-4.2, -1, 8.4, 1.6);
	ctx.restore();
}
function drawSkipper(ctx: CanvasRenderingContext2D, flash: boolean) {
	ctx.save();
	ctx.fillStyle = flash ? "#fff" : "#6d7a4a";
	ctx.beginPath();
	ctx.moveTo(-16, 3);
	ctx.lineTo(-3, 0);
	ctx.lineTo(0, -2);
	ctx.lineTo(3, 0);
	ctx.lineTo(16, 3);
	ctx.lineTo(12, 6);
	ctx.lineTo(0, 3);
	ctx.lineTo(-12, 6);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = flash ? "#fff" : "#3e4630";
	ctx.beginPath();
	ctx.ellipse(0, 0, 2.1, 11, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#f2d39a";
	ctx.fillRect(-6, 2.2, 12, 1.5);
	ctx.fillStyle = "#111";
	ctx.beginPath();
	ctx.arc(0, 5.5, 2.1, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = "rgba(214,238,244,0.8)";
	ctx.lineWidth = 0.8;
	ctx.beginPath();
	ctx.moveTo(-5, 8);
	ctx.quadraticCurveTo(0, 6, 5, 8);
	ctx.stroke();
	ctx.restore();
}
function drawMystery(ctx: CanvasRenderingContext2D, flash: boolean, decor: number) {
	hull(ctx, 36, 10);
	ctx.fillStyle = flash ? "#fff6df" : "#e0a45a";
	ctx.fill();
	ctx.strokeStyle = "#f2d39a";
	ctx.lineWidth = 1.4;
	ctx.stroke();
	ctx.fillStyle = "#07161d";
	ctx.font = "700 12px Barlow, sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	const blink = Math.sin(decor * 8) > 0 ? "?" : "?";
	ctx.fillText(blink, 0, 1);
}
function drawRaidBody(ctx: CanvasRenderingContext2D, g: Game, e: Enemy, flash: boolean) {
  if (!e.air && !e.sub) {
    const pace = Math.min(1.35, Math.hypot(e.vx, e.vy) / 78);
    drawHullWash(ctx, e.length || 150, pace, g.time || g.decor);
  }
  if (e.sprite) {
    const img = sheetImage(e.sprite);
    const along = e.length || 50;
    const w = e.sub ? (img ? along * (img.naturalWidth / img.naturalHeight) : along * 0.28) : along;
    const h = e.sub ? along : img ? along * (img.naturalHeight / img.naturalWidth) : along * 0.8;
    if (e.sub) ctx.globalAlpha = 0.9;
    if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
    else {
      ctx.fillStyle = "#6d7a72";
      ctx.beginPath();
      ctx.moveTo(0, -w * 0.45);
      ctx.lineTo(w * 0.5, 0);
      ctx.lineTo(0, w * 0.45);
      ctx.lineTo(-w * 0.5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (e.sub) {
    ctx.fillStyle = flash ? "#d7e4ea" : "#24343c";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a262c";
    ctx.fillRect(-4, -8, 8, 10);
    return;
  }
  const ship = g.roster.find((item) => item.id === e.raid);
  const dh = e.length || HULL_LEN;
  const hull = ship ? sheetImage(ship.hull) : null;
  const dw = hull ? dh * (hull.naturalWidth / hull.naturalHeight) : dh * 0.22;
  const paintGun = (i: number) => {
    const m = e.guns[i];
    if (!m) return;
    const ang = e.gunAng[i] ?? e.yaw + m.rest;
    const img = sheetImage(m.src);
    ctx.save();
    ctx.translate(m.lx, m.ly);
    ctx.rotate(wrapAng(e.yaw - ang + m.artRest));
    const gw = m.w * m.draw;
    const gh = m.h * m.draw;
    if (img) ctx.drawImage(img, -gw / 2 - m.pivotX * m.draw, -gh / 2 - m.pivotY * m.draw, gw, gh);
    if ((e.gunFlash[i] ?? 0) > 0) {
      ctx.fillStyle = "rgba(255, 220, 170, 0.8)";
      ctx.beginPath();
      ctx.arc(0, -gh * 0.42, m.kind === "main" ? 4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  for (let i = 0; i < e.guns.length; i++) if (e.guns[i].underDeck) paintGun(i);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(3, 6, dw * 0.42, dh * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();
  if (hull) ctx.drawImage(hull, -dw / 2, -dh / 2, dw, dh);
  else {
    ctx.fillStyle = flash ? "#c5b8a4" : "#8d8478";
    ctx.beginPath();
    ctx.moveTo(0, -dh * 0.5);
    ctx.lineTo(dw * 0.46, dh * 0.28);
    ctx.lineTo(dw * 0.24, dh * 0.5);
    ctx.lineTo(-dw * 0.24, dh * 0.5);
    ctx.lineTo(-dw * 0.46, dh * 0.28);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < e.guns.length; i++) if (!e.guns[i].underDeck) paintGun(i);
  if (e.bossMark) {
    ctx.strokeStyle = "rgba(255, 196, 120, 0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(-dw * 0.55, -dh * 0.52, dw * 1.1, dh * 1.04);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, g: Game, e: Enemy, x: number, y: number) {
	ctx.save();
	ctx.translate(x, y + Math.sin(g.decor * 1.3 + e.seed) * (e.air ? 1.6 : .7));
	ctx.rotate(-e.yaw);
	if (e.air && e.sprite) {
		const pic = sheetImage(e.sprite);
		if (pic) ctx.rotate(-planeNose(e.sprite, pic));
	}
	const flash = e.flash > 0;
	const aim = Math.atan2(-(g.player.x - e.x), -(g.player.y - e.y));
	if (e.raid) drawRaidBody(ctx, g, e, flash);
	else switch (e.kind) {
		case "sboot":
			ctx.scale(.95, .95);
			drawSboot(ctx, flash);
			break;
		case "destroyer":
			drawDestroyer(ctx, .92, flash, e.elite, false, e.yaw, aim);
			break;
		case "cruiser":
			ctx.scale(.92, .92);
			drawCruiser(ctx, flash, e.elite, e.yaw, aim);
			break;
		case "boss":
			drawBoss(ctx, flash, e.yaw, aim);
			break;
		case "uboot":
			drawUboot(ctx, flash, e.yaw, aim);
			break;
		case "fighter":
			drawPlane(ctx, .78, flash, false);
			break;
		case "kamikaze":
			drawKamikaze(ctx, flash);
			break;
		case "stuka":
			drawStuka(ctx, flash);
			break;
		case "bomber":
			drawBomber(ctx, flash);
			break;
		case "torpeur":
			drawTorpeur(ctx, flash);
			break;
		case "skipper":
			drawSkipper(ctx, flash);
			break;
		case "mystery": drawMystery(ctx, flash, g.decor);
	}
	if (e.fires > .25 && !e.air) {
		const major = e.fires > 1.2;
		const pic = fxImage(`${major ? "fire-major" : "fire-light"}-${loopFrame(g.decor + e.seed, 4, 7)}`);
		if (pic) {
			const hh = (major ? 14 : 8) + e.fires * 2.4;
			const ww = hh * (pic.naturalWidth / pic.naturalHeight);
			ctx.drawImage(pic, -ww / 2, -hh * 0.75, ww, hh);
		} else {
			flame(ctx, 0, 2, 2.4 + e.fires, g.decor + e.seed);
		}
	}
	ctx.restore();
	if (e.hp < e.maxHp - .4) {
		const bw = e.kind === "boss" ? 46 : 22;
		const ratio = Math.max(0, e.hp / e.maxHp);
		ctx.fillStyle = "rgba(7,22,29,0.7)";
		ctx.fillRect(x - bw / 2, y - e.r - 12, bw, 3);
		ctx.fillStyle = ratio < .35 ? "#ffb15a" : e.elite ? "#e0a45a" : "#c4453c";
		ctx.fillRect(x - bw / 2, y - e.r - 12, bw * ratio, 3);
	}
}
const TORP_DROP = [
	{ w: 197, h: 56 },
	{ w: 253, h: 150 },
	{ w: 237, h: 141 },
	{ w: 277, h: 120 },
] as const;
const torpDrop: HTMLImageElement[] = [];
const torpWake: HTMLImageElement[] = [];

function torpFrame(kind: "drop" | "wake", frame: number) {
	const list = kind === "drop" ? torpDrop : torpWake;
	if (!list[frame]) {
		const img = new Image();
		img.src = `/fx/torp-${kind}-${frame}.png`;
		list[frame] = img;
	}
	const img = list[frame];
	return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawTorpedoSprite(ctx: CanvasRenderingContext2D, enemy: boolean, aerial: boolean, flown: number, vx: number, vy: number) {
	const speed = Math.hypot(vx, vy) || 80;
	const age = flown / speed;
	if (aerial && age < 0.62) {
		const cuts = [0.16, 0.3, 0.46];
		let frame = 0;
		while (frame < 3 && age >= cuts[frame]) frame++;
		const img = torpFrame("drop", frame);
		if (!img) return false;
		const len = frame === 0 ? (enemy ? 46 : 36) : enemy ? 86 : 70;
		const s = len / TORP_DROP[frame].w;
		const dw = TORP_DROP[frame].w * s;
		const dh = TORP_DROP[frame].h * s;
		ctx.drawImage(img, -dw * 0.82, -dh / 2, dw, dh);
		return true;
	}
	const frame = Math.floor(performance.now() / 110) % 4;
	const img = torpFrame("wake", frame);
	if (!img) return false;
	const len = enemy ? 176 : 142;
	const s = len / img.naturalWidth;
	const dw = img.naturalWidth * s;
	const dh = img.naturalHeight * s;
	ctx.drawImage(img, -dw + 8, -dh / 2, dw, dh);
	return true;
}

const BOMB_FALL = [
	{ w: 264, h: 132 },
	{ w: 189, h: 107 },
	{ w: 175, h: 101 },
	{ w: 61, h: 63 },
] as const;
const bombFall: HTMLImageElement[] = [];

const SKIP_FLY = [
	{ w: 226, h: 79 },
	{ w: 281, h: 118 },
	{ w: 179, h: 52 },
	{ w: 191, h: 69 },
	{ w: 172, h: 52 },
	{ w: 187, h: 69 },
	{ w: 153, h: 36 },
] as const;
const skipFly: HTMLImageElement[] = [];

function skipFlyImage(frame: number) {
	if (!skipFly[frame]) {
		const img = new Image();
		img.src = `/fx/skip-fly-${frame}.png`;
		skipFly[frame] = img;
	}
	const img = skipFly[frame];
	return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawSkipSprite(ctx: CanvasRenderingContext2D, life: number, span: number) {
	const progress = span > 0 ? 1 - Math.max(0, life) / span : 1;
	const frame = Math.min(6, Math.floor(Math.max(0, progress) * 7));
	const img = skipFlyImage(frame);
	if (!img) return false;
	const unit = 52 / SKIP_FLY[0].w;
	const dw = SKIP_FLY[frame].w * unit;
	const dh = SKIP_FLY[frame].h * unit;
	ctx.drawImage(img, -dw * 0.78, -dh / 2, dw, dh);
	return true;
}

function drawAswSprite(ctx: CanvasRenderingContext2D, life: number, span: number) {
	const progress = span > 0 ? 1 - Math.max(0, life) / span : 1;
	const frame = Math.min(3, Math.floor(Math.max(0, progress) * 4));
	const spec = [
		{ w: 155, h: 98 },
		{ w: 246, h: 165 },
		{ w: 231, h: 168 },
		{ w: 229, h: 167 },
	][frame];
	if (!aswFall[frame]) {
		const img = new Image();
		img.src = `/fx/asw-fall-${frame}.png`;
		aswFall[frame] = img;
	}
	const img = aswFall[frame];
	if (!img.complete || img.naturalWidth <= 0) return false;
	const unit = 12 / 155;
	const dw = spec.w * unit;
	const dh = spec.h * unit;
	ctx.drawImage(img, -dw * 0.7, -dh / 2, dw, dh);
	return true;
}

const aswFall: HTMLImageElement[] = [];

function bombFallImage(frame: number) {
	if (!bombFall[frame]) {
		const img = new Image();
		img.src = `/fx/bomb-fall-${frame}.png`;
		bombFall[frame] = img;
	}
	const img = bombFall[frame];
	return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawBombSprite(ctx: CanvasRenderingContext2D, enemy: boolean, life: number, span: number) {
	const progress = span > 0 ? 1 - Math.max(0, life) / span : 1;
	const frame = Math.min(3, Math.floor(progress * 4));
	const img = bombFallImage(frame);
	if (!img) return false;
	const unit = (enemy ? 58 : 48) / BOMB_FALL[0].w;
	const dw = BOMB_FALL[frame].w * unit;
	const dh = BOMB_FALL[frame].h * unit;
	ctx.drawImage(img, -dw * 0.72, -dh / 2, dw, dh);
	return true;
}

function drawTorpedo(ctx: CanvasRenderingContext2D, enemy: boolean) {
	const body = enemy ? 22 : 16;
	const wake = enemy ? 84 : 56;
	const thick = enemy ? 3.15 : 2.45;
	const foam = ctx.createLinearGradient(-wake, 0, -body * .25, 0);
	foam.addColorStop(0, "rgba(214, 238, 244, 0)");
	foam.addColorStop(.55, enemy ? "rgba(236, 248, 250, 0.45)" : "rgba(186, 220, 228, 0.32)");
	foam.addColorStop(1, "rgba(248, 252, 254, 0.9)");
	ctx.strokeStyle = foam;
	ctx.lineWidth = enemy ? 6 : 4;
	ctx.lineCap = "round";
	ctx.beginPath();
	ctx.moveTo(-wake, 0);
	ctx.lineTo(-body * .3, 0);
	ctx.stroke();
	const bubbles = enemy ? 8 : 6;
	for (let i = 0; i < bubbles; i++) {
		const t = i / (bubbles - 1);
		const bx = -body * .4 - t * wake * .78;
		const by = Math.sin(i * 2.15) * (.7 + t * 2.6);
		const rad = (enemy ? 1.6 : 1.2) + t * (enemy ? 2.5 : 1.8);
		ctx.globalAlpha = .85 - t * .6;
		ctx.strokeStyle = "rgba(238, 250, 252, 0.95)";
		ctx.lineWidth = 1.05;
		ctx.beginPath();
		ctx.arc(bx, by, rad, 0, Math.PI * 2);
		ctx.stroke();
		ctx.fillStyle = "rgba(255,255,255,0.4)";
		ctx.beginPath();
		ctx.arc(bx - rad * .28, by - rad * .28, Math.max(.4, rad * .28), 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.globalAlpha = 1;
	ctx.fillStyle = "rgba(6, 16, 22, 0.35)";
	ctx.beginPath();
	ctx.ellipse(1.2, 1.5, body * .4, thick * .72, 0, 0, Math.PI * 2);
	ctx.fill();
	const hull = ctx.createLinearGradient(0, -thick, 0, thick);
	hull.addColorStop(0, enemy ? "#f4fbfc" : "#d7e6e0");
	hull.addColorStop(.5, enemy ? "#8ea6ae" : "#5f877c");
	hull.addColorStop(1, enemy ? "#2c414a" : "#1c302a");
	ctx.fillStyle = hull;
	ctx.beginPath();
	ctx.ellipse(-body * .06, 0, body * .4, thick * .52, 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = enemy ? "#c4453c" : "#c6a15a";
	ctx.beginPath();
	ctx.moveTo(body * .58, 0);
	ctx.lineTo(body * .1, -thick * .5);
	ctx.lineTo(body * .1, thick * .5);
	ctx.closePath();
	ctx.fill();
	ctx.strokeStyle = enemy ? "#142026" : "#16241e";
	ctx.lineWidth = 1.15;
	ctx.beginPath();
	ctx.moveTo(-body * .4, -thick * .1);
	ctx.lineTo(-body * .75, -thick * 1.2);
	ctx.moveTo(-body * .4, thick * .1);
	ctx.lineTo(-body * .75, thick * 1.2);
	ctx.stroke();
	ctx.fillStyle = "rgba(226, 242, 246, 0.85)";
	ctx.beginPath();
	ctx.arc(-body * .58, 0, enemy ? 1.35 : 1.05, 0, Math.PI * 2);
	ctx.fill();
}
const SHOT_ART = {
	ap: { n: 4, shell: 31, w: 1165, h: 44, nose: 1162 },
	he: { n: 4, shell: 30, w: 1158, h: 44, nose: 1155 },
	aa: { n: 2, shell: 17, w: 1133, h: 20, nose: 1130 },
} as const;

const shotFrames: Record<"ap" | "he" | "aa", HTMLImageElement[]> = { ap: [], he: [], aa: [] };

function shotImage(style: "ap" | "he" | "aa", frame: number) {
	const list = shotFrames[style];
	if (!list[frame]) {
		const img = new Image();
		img.src = `/fx/shot-${style}-${frame}.png?v=2`;
		list[frame] = img;
	}
	const img = list[frame];
	return img.complete && img.naturalWidth > 0 ? img : null;
}

function drawShotSprite(ctx: CanvasRenderingContext2D, style: "ap" | "he" | "aa", caliber: number, phase: number) {
	const spec = SHOT_ART[style];
	const frame = Math.floor(performance.now() / 140 + phase) % spec.n;
	const img = shotImage(style, frame) ?? shotImage(style, 0);
	if (!img) return false;
	const mm = caliber > 0 ? caliber : style === "aa" ? 40 : style === "he" ? 130 : 380;
	const bore = Math.min(8, Math.max(0.9, mm / 62));
	const s = bore / spec.shell;
	ctx.drawImage(img, -spec.nose * s, (-spec.h * s) / 2, spec.w * s, spec.h * s);
	return true;
}

function drawBullet(
  ctx: CanvasRenderingContext2D,
  kind: string,
  friendly: boolean,
  x: number,
  y: number,
  vx: number,
  vy: number,
  r: number,
  caliber = 0,
  main = false,
  aa = false,
  splash = 0,
  shell?: "ap" | "he" | "aa",
  flown = 0,
  aerial = false,
  life = 0,
  span = 0,
  skip = false,
  asw = false,
) {
	if (kind === "mine") {
		ctx.strokeStyle = "rgba(190, 230, 236, 0.8)";
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, Math.PI * 2);
		ctx.stroke();
		return;
	}
	const ang = Math.atan2(vy, vx);
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(ang);
	const cannon = kind === "shell" || kind === "flak" || ((kind === "pellet" || aa) && splash > 0);
	if (skip) {
		if (drawSkipSprite(ctx, life, span)) {
			ctx.restore();
			return;
		}
	}
	if (cannon && friendly) {
		const style = shell ?? (aa || kind === "pellet" ? "aa" : kind === "shell" || main ? "ap" : "he");
		if (drawShotSprite(ctx, style, caliber, x * 0.07 + y * 0.04)) {
			ctx.restore();
			return;
		}
	}
	if (kind === "shell" || (kind === "flak" && !aa)) {
		const big = kind === "shell" || main;
		ctx.fillStyle = big ? "#c4b49a" : "#b7ab98";
		ctx.beginPath();
		ctx.ellipse(-1, 0, big ? 7.2 : 4.2, big ? 2.15 : 1.35, 0, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = big ? "#f6f1e4" : "#efe6d6";
		ctx.beginPath();
		ctx.ellipse(big ? 4.6 : 2.4, 0, big ? 2.4 : 1.35, big ? 1.55 : 0.95, 0, 0, Math.PI * 2);
		ctx.fill();
	} else if (kind === "torp" || kind === "etorp") {
		if (!drawTorpedoSprite(ctx, kind === "etorp", aerial, flown, vx, vy)) drawTorpedo(ctx, kind === "etorp");
	} else if (kind === "bomb") {
		if (!drawBombSprite(ctx, !friendly, life, span)) {
			ctx.fillStyle = "#c4453c";
			ctx.beginPath();
			ctx.arc(0, 0, r, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = "rgba(255, 180, 80, 0.7)";
			ctx.beginPath();
			ctx.moveTo(-10, 0);
			ctx.lineTo(-2, 0);
			ctx.stroke();
		}
	} else if (kind === "row") {
		if (!(asw && drawAswSprite(ctx, life, span))) {
			ctx.fillStyle = "#2a2622";
			ctx.beginPath();
			ctx.ellipse(0, 0, 1.15, 1.75, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "#c6a15a";
			ctx.fillRect(-1.1, -0.4, 2.2, 0.55);
			ctx.strokeStyle = "rgba(220, 244, 248, 0.55)";
			ctx.lineWidth = 0.6;
			ctx.beginPath();
			ctx.moveTo(-0.3, 2);
			ctx.lineTo(-1.3, 4.6);
			ctx.moveTo(0.3, 2);
			ctx.lineTo(1, 4.3);
			ctx.stroke();
		}
	} else if (kind === "enemy") {
		ctx.strokeStyle = "rgba(255, 90, 60, 0.8)";
		ctx.lineWidth = 1.8;
		ctx.beginPath();
		ctx.moveTo(-12, 0);
		ctx.lineTo(1, 0);
		ctx.stroke();
		ctx.fillStyle = "#ff5d3c";
		ctx.beginPath();
		ctx.arc(2, 0, Math.max(2.4, r * .72), 0, Math.PI * 2);
		ctx.fill();
	} else if (aa || kind === "pellet") {
		const heavy = caliber >= 60;
		ctx.globalAlpha = heavy ? 0.8 : 0.38;
		ctx.strokeStyle = heavy ? "rgba(232, 226, 210, 0.9)" : "rgba(210, 214, 216, 0.8)";
		ctx.lineWidth = heavy ? 1.35 : 0.7;
		ctx.beginPath();
		ctx.moveTo(heavy ? -16 : -7, 0);
		ctx.lineTo(heavy ? 1 : 0, 0);
		ctx.stroke();
		if (heavy) {
			ctx.globalAlpha = 0.9;
			ctx.fillStyle = "#f4efe4";
			ctx.beginPath();
			ctx.arc(1.5, 0, 1.5, 0, Math.PI * 2);
			ctx.fill();
		}
	} else {
		ctx.fillStyle = friendly ? "#e7eef2" : "#ff5d3c";
		ctx.fillRect(-5, -1, 8, 2);
	}
	ctx.restore();
}