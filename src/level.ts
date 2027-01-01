export const WIDTH = 1280;
export const HEIGHT = 720;

/** Everything happens inside this box. Its walls are always there and cannot be edited. */
export const INSIDE = { left: 20, top: 20, right: 1260, bottom: 680 };

/** Top-left corner and size. */
export interface Rect { x: number; y: number; w: number; h: number }
/** One-way platforms can be jumped through from below. */
export interface Block extends Rect { oneWay?: boolean }
export interface Point { x: number; y: number }

/** By centre. A hanging crate has a rope to whatever is straight above it. */
export interface Crate extends Point { size: number; hangs?: boolean }

export interface Level {
  blocks: Block[];
  crates: Crate[];
  /** Orange defends the first goal, Blue the second. Each one gets a crossbar. */
  goals: [Rect, Rect];
  /** Where Orange and Blue start, by centre. */
  spawns: [Point, Point];
  ball: Point;
}

export const THIN = 12; // height of a jump-through platform
export const PLAYER_W = 30;
export const PLAYER_H = 56;
/** Each jump-through platform needs its own collision bit, and Matter has 32. */
export const MAX_ONE_WAYS = 24;
const MAX_BLOCKS = 200;
const MAX_CRATES = 60;
const MIN_SOLID = 20; // thinner ones could be passed at top speed
const BAR = 12;

const BORDER: Block[] = [
  { x: 0, y: 680, w: 1280, h: 40 },
  { x: 0, y: -40, w: 1280, h: 60 },
  { x: -40, y: -40, w: 60, h: 760 },
  { x: 1260, y: -40, w: 60, h: 760 },
];

const DEFAULT_LEVEL: Level = {
  blocks: [
    { x: 20, y: 560, w: 180, h: 120 },
    { x: 1080, y: 560, w: 180, h: 120 },
    { x: 120, y: 340, w: 220, h: 24 },
    { x: 940, y: 340, w: 220, h: 24 },
    { x: 270, y: 565, w: 190, h: THIN, oneWay: true },
    { x: 820, y: 565, w: 190, h: THIN, oneWay: true },
    { x: 420, y: 450, w: 440, h: THIN, oneWay: true },
    { x: 520, y: 230, w: 240, h: THIN, oneWay: true },
  ],
  crates: [
    { x: 596, y: 658, size: 44 },
    { x: 642, y: 658, size: 44 },
    { x: 688, y: 658, size: 44 },
    { x: 619, y: 614, size: 44 },
    { x: 665, y: 614, size: 44 },
    { x: 1050, y: 322, size: 36 },
    { x: 230, y: 322, size: 36 },
    { x: 400, y: 170, size: 40, hangs: true },
    { x: 880, y: 170, size: 40, hangs: true },
  ],
  goals: [{ x: 20, y: 436, w: 72, h: 124 }, { x: 1188, y: 436, w: 72, h: 124 }],
  spawns: [{ x: 130, y: 532 }, { x: 1150, y: 532 }],
  ball: { x: 640, y: 420 },
};

/** Something a player placed during the match. Mirror images share a `pair`. */
export interface Built { owner: number; pair: number; block?: Block; crate?: Crate }
/** Lasts for one match and is never saved with the level. */
export const built: Built[] = [];

const KEY = 'ep-level';
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** The level being played. The designer changes it in place. */
export const level: Level = copy(DEFAULT_LEVEL);

export function setLevel(next: Level) {
  Object.assign(level, copy(next));
}

export const defaultLevel = () => copy(DEFAULT_LEVEL);

/** Every fixed surface: the outer walls, the platforms, a crossbar on each goal and what players placed. */
export function surfaces(): Block[] {
  const bars = level.goals.map((g, i) => ({ x: i ? g.x - 8 : g.x, y: g.y - BAR, w: g.w + 8, h: BAR }));
  return [...BORDER, ...level.blocks, ...bars, ...built.flatMap((b) => b.block ?? [])];
}

export const allCrates = (): Crate[] => [...level.crates, ...built.flatMap((b) => b.crate ?? [])];

/** Where the rope of a hanging crate is tied: the underside of the nearest surface above. */
export function ropeTop(c: Crate): number {
  const top = c.y - c.size / 2;
  const above = surfaces().filter((b) => c.x > b.x && c.x < b.x + b.w && b.y + b.h <= top + 1);
  return Math.max(INSIDE.top, ...above.map((b) => b.y + b.h));
}

/** Whether the straight line from a to b touches a box. */
export function crosses(r: Rect, a: Point, b: Point): boolean {
  let from = 0;
  let to = 1;
  for (const [start, step, low, high] of [[a.x, b.x - a.x, r.x, r.x + r.w], [a.y, b.y - a.y, r.y, r.y + r.h]]) {
    if (step === 0) {
      if (start < low || start > high) return false;
      continue;
    }
    const t1 = (low - start) / step;
    const t2 = (high - start) / step;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from <= to;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Keeps a box inside the arena and above its smallest size. */
export function fit(r: Rect, minW: number, minH: number): Rect {
  const w = clamp(r.w, minW, INSIDE.right - INSIDE.left);
  const h = clamp(r.h, minH, INSIDE.bottom - INSIDE.top);
  return { x: clamp(r.x, INSIDE.left, INSIDE.right - w), y: clamp(r.y, INSIDE.top, INSIDE.bottom - h), w, h };
}

export const fitBlock = (b: Block): Block =>
  b.oneWay ? { ...fit({ ...b, h: THIN }, 40, THIN), oneWay: true } : fit(b, MIN_SOLID, MIN_SOLID);
export const fitGoal = (g: Rect): Rect => fit(g, 40, 50);
export function fitCrate(c: Crate): Crate {
  const size = clamp(c.size, 20, 120);
  const r = fit({ x: c.x - size / 2, y: c.y - size / 2, w: size, h: size }, size, size);
  return { x: r.x + size / 2, y: r.y + size / 2, size, ...(c.hangs && { hangs: true }) };
}
export function fitPoint(p: Point, w: number, h: number): Point {
  const r = fit({ x: p.x - w / 2, y: p.y - h / 2, w, h }, w, h);
  return { x: r.x + w / 2, y: r.y + h / 2 };
}

/** Reads a copied level. Throws a message for the player when it cannot be used. */
export function parseLevel(text: string): Level {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That is not a copied level.');
  }
  const numbers = (o: any, keys: string[]) => o && keys.every((k) => Number.isFinite(o[k]));
  const list = (value: any, keys: string[]) => Array.isArray(value) && value.every((o) => numbers(o, keys));
  const ok =
    raw && list(raw.blocks, ['x', 'y', 'w', 'h']) && list(raw.crates, ['x', 'y', 'size']) &&
    list(raw.goals, ['x', 'y', 'w', 'h']) && raw.goals.length === 2 &&
    list(raw.spawns, ['x', 'y']) && raw.spawns.length === 2 && numbers(raw.ball, ['x', 'y']);
  if (!ok) throw new Error('That is not a copied level.');
  const thin = raw.blocks.filter((b: Block) => b.oneWay).length;
  if (thin > MAX_ONE_WAYS || raw.blocks.length > MAX_BLOCKS || raw.crates.length > MAX_CRATES) {
    throw new Error('That level has too many parts.');
  }
  return {
    blocks: raw.blocks.map(fitBlock),
    crates: raw.crates.map(fitCrate),
    goals: raw.goals.map(fitGoal),
    spawns: raw.spawns.map((p: Point) => fitPoint(p, PLAYER_W, PLAYER_H)),
    ball: fitPoint(raw.ball, 20, 20),
  };
}

/** Says why no more can be added, or nothing when there is room. */
export function full(kind: 'block' | 'thin' | 'crate'): string {
  const thin = level.blocks.filter((b) => b.oneWay).length;
  if (kind === 'thin' && thin >= MAX_ONE_WAYS) return `A level can have ${MAX_ONE_WAYS} jump-through platforms.`;
  if (kind !== 'crate' && level.blocks.length >= MAX_BLOCKS) return `A level can have ${MAX_BLOCKS} platforms.`;
  if (kind === 'crate' && level.crates.length >= MAX_CRATES) return `A level can have ${MAX_CRATES} crates.`;
  return '';
}

/** Makes the right side a mirror image of the left. Centred platforms and crates stay. */
export function mirrored(from: Level): Level {
  const middle = WIDTH / 2;
  const flip = (r: Rect) => ({ ...r, x: WIDTH - r.x - r.w });
  const both = <T>(items: T[], centre: (t: T) => number, turn: (t: T) => T) =>
    items.filter((t) => centre(t) <= middle + 5).flatMap((t) => (Math.abs(centre(t) - middle) <= 5 ? [t] : [t, turn(t)]));
  return copy({
    blocks: both(from.blocks, (b) => b.x + b.w / 2, flip),
    crates: both(from.crates, (c) => c.x, (c) => ({ ...c, x: WIDTH - c.x })),
    goals: [from.goals[0], flip(from.goals[0])],
    spawns: [from.spawns[0], { x: WIDTH - from.spawns[0].x, y: from.spawns[0].y }],
    ball: { x: middle, y: from.ball.y },
  });
}

export function saveLevel() {
  try {
    localStorage.setItem(KEY, JSON.stringify(level));
  } catch {
    // Private windows can refuse storage. Copying the level still works.
  }
}

export function loadLevel() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) setLevel(parseLevel(saved));
  } catch {
    // Unreadable level: keep the default.
  }
}
