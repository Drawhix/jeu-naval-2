export type WeaponId =
  | "asm"
  | "tguide"
  | "tfast"
  | "theavy"
  | "rofMain"
  | "powMain"
  | "pen"
  | "rofSec"
  | "powSec"
  | "helm"
  | "speed"
  | "regen"
  | "hull"
  | "repair"
  | "aim"
  | "smoke"
  | "aa"
  | "wings"
  | "powFight"
  | "powBomb"
  | "powSkip"
  | "powTPlane"
  | "planeRep"
  | "fireproof"
  | "unsink"
  | "ram";

export type ChoiceId = WeaponId | "heal" | "ava" | "avb";

export type EnemyKind =
  | "sboot"
  | "fighter"
  | "stuka"
  | "bomber"
  | "kamikaze"
  | "torpeur"
  | "skipper"
  | "uboot"
  | "destroyer"
  | "cruiser"
  | "boss"
  | "mystery";

export type BulletKind =
  | "shell"
  | "flak"
  | "pellet"
  | "row"
  | "torp"
  | "mine"
  | "enemy"
  | "etorp"
  | "bomb";

export type BonusId = "D" | "L" | "B" | "S" | "M";

export type Mode = "menu" | "play" | "level" | "pause" | "dead";

export interface Choice {
  id: ChoiceId;
  name: string;
  blurb: string;
  tag: string;
  /** Identifiant du navire, si ce choix est une évolution. */
  evolve?: string;
}

export interface Bullet {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  pierce: number;
  splash: number;
  asw: boolean;
  homing: number;
  friendly: boolean;
  main: boolean;
  /** Obus de DCA ou de chasse : très efficaces contre les avions. */
  aa: boolean;
  /** Dessin de l'obus, s'il est précisé dans l'outil. */
  shell?: "ap" | "he" | "aa";
  /** Calibre en mm. 0 = pas de ricochet (torpille, bombe). */
  caliber: number;
  bounces: number;
  /** Ignore les coques juste après un ricochet, pour ne pas se recoller. */
  grace: number;
  /** Distance déjà parcourue, en pixels, pour la vitesse restante. */
  flown: number;
  /** Salve : les tubes d'une même bordée ne blessent qu'une fois la même cible. */
  volley: number;
  kind: BulletKind;
  h0: number;
  h1: number;
  h2: number;
}

export interface Enemy {
  alive: boolean;
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  r: number;
  speed: number;
  /** Vitesse de rotation du navire, radians par seconde. */
  yawRate: number;
  dmg: number;
  xp: number;
  cd: number;
  age: number;
  phase: number;
  seed: number;
  flash: number;
  elite: boolean;
  air: boolean;
  sub: boolean;
  dir: number;
  mainKill: boolean;
  ringAt: number;
  fires: number;
  /** Voie d'eau infligée par une torpille lourde. */
  leak: number;
  /** Dernière salve qui a déjà blessé ce navire. */
  struck: number;
  /** Identifiant du navire ou de l'avion allemand. */
  raid: string;
  title: string;
  /** Palier de l'ennemi, 1 à 4. */
  tier: number;
  hold: number;
  /** Blindage hors ceinture, mm. */
  plate: number;
  belt: number;
  /** Cloison anti-torpille, mm. */
  tds: number;
  bossMark: boolean;
  /** "" tant que le contact n'est pas un cuirassé, un porte-avions ou un boss. */
  mark: "" | "bb" | "cv" | "boss";
  sprite: string;
  length: number;
  fit: number;
  guns: import("@/game/play-ship").PlayGun[];
  gunAng: number[];
  gunCd: number[];
  gunFlash: number[];
  smokeCd: number;
  smokeLeft: number;
  smokeDrop: number;
  /** Instant jusqu'auquel l'écho radar garde ce contact. */
  radarTil: number;
}

export interface Gem {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
}

export interface Pickup {
  alive: boolean;
  x: number;
  y: number;
  kind: BonusId | "Cx";
  life: number;
}

export interface Particle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  kind: "spark" | "wake" | "smoke" | "splash";
  tint: string;
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  max: number;
  text: string;
  tint: string;
}

export interface Boom {
  x: number;
  y: number;
  life: number;
  max: number;
  scale: number;
  style: "fire" | "water" | "ship" | "air" | "flak";
  /** Animation d'impact. Absente pour les explosions qui ne viennent pas d'un obus. */
  art?: "ap" | "he" | "aa" | "torp" | "bomb" | "skip" | "asw" | "mag";
  caliber?: number;
}

export interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
  life: number;
  tint: string;
}

export type SinkCause = "" | "hull" | "flood" | "structure";

export interface Structure {
  bow: number;
  citadel: number;
  stern: number;
  floodBow: number;
  floodCit: number;
  floodStern: number;
  fireBow: number;
  fireCit: number;
  fireStern: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  yaw: number;
  speed: number;
  throttle: number;
  hp: number;
  maxHp: number;
  iframe: number;
  fires: number;
  flood: number;
  /** Intégrité 1 = intact, 0 = rompu. */
  bow: number;
  citadel: number;
  stern: number;
  /** Secondes d'incendie restantes, une par zone. */
  fireBow: number;
  fireCit: number;
  fireStern: number;
  /** Remplissage 0 à 1, une barre par zone. */
  floodBow: number;
  floodCit: number;
  floodStern: number;
  /** Brèche de torpille : seul un kit la colmate. */
  breachBow: boolean;
  breachCit: boolean;
  breachStern: boolean;
}

export interface InputState {
  mx: number;
  my: number;
  steer: number;
}

export interface WeaponChip {
  id: WeaponId;
  short: string;
  level: number;
}

export interface LoadoutRow {
  id: WeaponId;
  name: string;
  short: string;
  level: number;
  max: number;
}

export interface BonusChip {
  id: BonusId;
  t: number;
  label: string;
}

export interface Snap {
  mode: Mode;
  hp: number;
  maxHp: number;
  xp: number;
  xpNeed: number;
  level: number;
  /** Nom affiché. Essai : Richelieu, puis Jean Bart, Gascogne ou Clemenceau. */
  shipName: string;
  /** Identifiant de la coque, pour la barre de vie. */
  shipId: string;
  time: number;
  /** Palier des ennemis qui apparaissent, de 1 à 4. */
  enemyTier: number;
  kills: number;
  tally: Record<EnemyKind, number>;
  bestTime: number;
  bestKills: number;
  newRecord: boolean;
  weapons: WeaponChip[];
  /** Tous les bonus permanents, même à 0. Pour le banc d'essai. */
  loadout: LoadoutRow[];
  bonuses: BonusChip[];
  bunker: number;
  choices: Choice[];
  /** Prérequis manquants quand le niveau d'évolution n'ouvre aucun navire. */
  levelNote: string;
  bossRatio: number;
  banner: string;
  hintMove: boolean;
  muted: boolean;
  throttle: number;
  speed: number;
  fires: number;
  flood: number;
  repairCd: number;
  repairOn: boolean;
  /** Commande de barre : −1 babord, +1 tribord. Ne change pas de signe en marche arrière. */
  helm: number;
  /** Manette des gaz commandée : −1 arrière, +1 avant. */
  gas: number;
  sealed: boolean;
  structure: Structure;
  cause: SinkCause;
  radar: {
    on: boolean;
    range: number;
    sweep: number;
    blips: { x: number; y: number; sub: boolean; seen: boolean }[];
  };
}

export interface ControlsProbe {
  getYaw: () => number;
  getSpeed: () => number;
  setSteer?: (v: number) => void;
  setKeys?: (codes: string[]) => void;
}

declare global {
  interface Window {
    __controlsTest?: ControlsProbe;
  }
}
