/** All sizes have the same shape, so every level fills the screen. */
const SIZES = {
  small: { w: 960, h: 540 },
  medium: { w: 1280, h: 720 },
  large: { w: 1600, h: 900 },
};
export type Size = keyof typeof SIZES;

/** The box inside the outer walls. Those are always there and cannot be edited. */
interface Box { left: number; top: number; right: number; bottom: number }
const insideOf = (size: Size): Box => ({ left: 20, top: 20, right: SIZES[size].w - 20, bottom: SIZES[size].h - 40 });

/** The size of the current level. `setLevel` changes these. */
export let WIDTH = SIZES.medium.w;
export let HEIGHT = SIZES.medium.h;
export let INSIDE = insideOf('medium');

/** Top-left corner and size. */
export interface Rect { x: number; y: number; w: number; h: number }
/** One-way platforms can be jumped through from below. */
export interface Block extends Rect { oneWay?: boolean }
export interface Point { x: number; y: number }

/** By centre. A hanging crate has a rope to whatever is straight above it. */
export interface Crate extends Point { size: number; hangs?: boolean }

export interface Level {
  size: Size;
  blocks: Block[];
  crates: Crate[];
  /** Orange defends the first goal, Blue the second, its mirror image. Each one gets a crossbar. */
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

const border = (): Block[] => [
  { x: 0, y: HEIGHT - 40, w: WIDTH, h: 40 },
  { x: 0, y: -40, w: WIDTH, h: 60 },
  { x: -40, y: -40, w: 60, h: HEIGHT + 40 },
  { x: WIDTH - 20, y: -40, w: 60, h: HEIGHT + 40 },
];

/** One prepared level per size, to play or to change in the designer. */
const EXAMPLES: Record<Size, Level> = {
  small: {
    size: 'small',
    blocks: [
      { x: 20, y: 400, w: 140, h: THIN, oneWay: true },
      { x: 800, y: 400, w: 140, h: THIN, oneWay: true },
      { x: 110, y: 200, w: 150, h: 20 },
      { x: 700, y: 200, w: 150, h: 20 },
      { x: 330, y: 330, w: 300, h: THIN, oneWay: true },
    ],
    crates: [
      { x: 457, y: 478, size: 44 },
      { x: 503, y: 478, size: 44 },
      { x: 480, y: 434, size: 44 },
      { x: 330, y: 130, size: 40, hangs: true },
      { x: 630, y: 130, size: 40, hangs: true },
    ],
    goals: [{ x: 20, y: 276, w: 72, h: 124 }, { x: 868, y: 276, w: 72, h: 124 }],
    spawns: [{ x: 125, y: 372 }, { x: 835, y: 372 }],
    ball: { x: 480, y: 300 },
  },
  medium: {
    size: 'medium',
    blocks: [
      { x: 20, y: 560, w: 180, h: THIN, oneWay: true },
      { x: 1080, y: 560, w: 180, h: THIN, oneWay: true },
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
  },
  large: {
    size: 'large',
    blocks: [
      { x: 20, y: 720, w: 220, h: THIN, oneWay: true },
      { x: 1360, y: 720, w: 220, h: THIN, oneWay: true },
      { x: 200, y: 510, w: 240, h: 24 },
      { x: 1160, y: 510, w: 240, h: 24 },
      { x: 120, y: 300, w: 200, h: 24 },
      { x: 1280, y: 300, w: 200, h: 24 },
      { x: 330, y: 740, w: 200, h: THIN, oneWay: true },
      { x: 1070, y: 740, w: 200, h: THIN, oneWay: true },
      { x: 560, y: 630, w: 480, h: THIN, oneWay: true },
      { x: 620, y: 430, w: 360, h: THIN, oneWay: true },
      { x: 480, y: 260, w: 180, h: THIN, oneWay: true },
      { x: 940, y: 260, w: 180, h: THIN, oneWay: true },
    ],
    crates: [
      { x: 754, y: 838, size: 44 },
      { x: 800, y: 838, size: 44 },
      { x: 846, y: 838, size: 44 },
      { x: 777, y: 794, size: 44 },
      { x: 823, y: 794, size: 44 },
      { x: 800, y: 750, size: 44 },
      { x: 320, y: 492, size: 36 },
      { x: 1280, y: 492, size: 36 },
      { x: 220, y: 278, size: 44 },
      { x: 1380, y: 278, size: 44 },
      { x: 400, y: 190, size: 40, hangs: true },
      { x: 1200, y: 190, size: 40, hangs: true },
      { x: 800, y: 270, size: 56, hangs: true },
    ],
    goals: [{ x: 20, y: 596, w: 72, h: 124 }, { x: 1508, y: 596, w: 72, h: 124 }],
    spawns: [{ x: 140, y: 692 }, { x: 1460, y: 692 }],
    ball: { x: 800, y: 600 },
  },
};

/** Something a player placed during the match. Mirror images share a `pair`. */
export interface Built { owner: number; pair: number; block?: Block; crate?: Crate }
/** Lasts for one match and is never saved with the level. */
export const built: Built[] = [];

/** Only the raised goals with a jump-through platform under each, the players and the ball. */
export function emptyLevel(size: Size = level.size): Level {
  const { blocks, ...rest } = exampleLevel(size);
  return { ...rest, blocks: blocks.slice(0, 2), crates: [] }; // the first two carry the goals
}

const KEY = 'ep-level';
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** The level being played. It starts empty, and the designer changes it in place. */
export const level: Level = emptyLevel('medium');

export function setLevel(next: Level) {
  Object.assign(level, copy(next));
  ({ w: WIDTH, h: HEIGHT } = SIZES[level.size]);
  INSIDE = insideOf(level.size);
}

export function exampleLevel(size: Size = level.size): Level {
  return copy(EXAMPLES[size]);
}

/** Every fixed surface: the outer walls, the platforms, a crossbar on each goal and what players placed. */
export function surfaces(): Block[] {
  const bars = level.goals.map((g, i) => ({ x: i ? g.x - 8 : g.x, y: g.y - BAR, w: g.w + 8, h: BAR }));
  return [...border(), ...level.blocks, ...bars, ...built.flatMap((b) => b.block ?? [])];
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
function fit(r: Rect, minW: number, minH: number, b: Box): Rect {
  const w = clamp(r.w, minW, b.right - b.left);
  const h = clamp(r.h, minH, b.bottom - b.top);
  return { x: clamp(r.x, b.left, b.right - w), y: clamp(r.y, b.top, b.bottom - h), w, h };
}

export const fitBlock = (b: Block, inside = INSIDE): Block =>
  b.oneWay ? { ...fit({ ...b, h: THIN }, 40, THIN, inside), oneWay: true } : fit(b, MIN_SOLID, MIN_SOLID, inside);
export function fitCrate(c: Crate, inside = INSIDE): Crate {
  const size = clamp(c.size, 20, 120);
  const r = fit({ x: c.x - size / 2, y: c.y - size / 2, w: size, h: size }, size, size, inside);
  return { x: r.x + size / 2, y: r.y + size / 2, size, ...(c.hangs && { hangs: true }) };
}
export function fitPoint(p: Point, w: number, h: number, inside = INSIDE): Point {
  const r = fit({ x: p.x - w / 2, y: p.y - h / 2, w, h }, w, h, inside);
  return { x: r.x + w / 2, y: r.y + h / 2 };
}

const flip = (r: Rect, inside = INSIDE): Rect => ({ ...r, x: inside.left + inside.right - r.x - r.w });

/** Both goals, from the position of one. They mirror each other and stay on their own half. */
export function fitGoals(index: number, r: Rect, inside = INSIDE): [Rect, Rect] {
  const left = fit(index ? flip(r, inside) : r, 40, 50, { ...inside, right: (inside.left + inside.right) / 2 });
  return [left, flip(left, inside)];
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
  // Levels from before there were sizes are medium.
  const size: Size = Object.hasOwn(SIZES, raw.size) ? raw.size : 'medium';
  const inside = insideOf(size);
  return {
    size,
    blocks: raw.blocks.map((b: Block) => fitBlock(b, inside)),
    crates: raw.crates.map((c: Crate) => fitCrate(c, inside)),
    goals: fitGoals(0, raw.goals[0], inside),
    spawns: raw.spawns.map((p: Point) => fitPoint(p, PLAYER_W, PLAYER_H, inside)),
    ball: fitPoint(raw.ball, 20, 20, inside),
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
  const both = <T>(items: T[], centre: (t: T) => number, turn: (t: T) => T) =>
    items.filter((t) => centre(t) <= middle + 5).flatMap((t) => (Math.abs(centre(t) - middle) <= 5 ? [t] : [t, turn(t)]));
  return copy({
    size: from.size,
    blocks: both(from.blocks, (b) => b.x + b.w / 2, (b) => flip(b)),
    crates: both(from.crates, (c) => c.x, (c) => ({ ...c, x: WIDTH - c.x })),
    goals: [from.goals[0], flip(from.goals[0])],
    spawns: [from.spawns[0], { x: WIDTH - from.spawns[0].x, y: from.spawns[0].y }],
    ball: { x: middle, y: from.ball.y },
  });
}

const plain = (l: Level) => JSON.stringify(parseLevel(JSON.stringify(l)));
const same = (a: Level, b: Level) => plain(a) === plain(b);

/** A new match gets another size than the last one. A level from the designer keeps its own. */
export function pickSize(first = false) {
  if (!same(level, emptyLevel())) return;
  const sizes = (Object.keys(SIZES) as Size[]).filter((s) => first || s !== level.size);
  setLevel(emptyLevel(sizes[Math.floor(Math.random() * sizes.length)]));
}

/**
 * The same level in another size. An empty or example level becomes the one of that size.
 * Anything else is stretched, except for the players and the ball, which keep their size.
 */
export function resized(from: Level, size: Size): Level {
  for (const make of [emptyLevel, exampleLevel]) if (same(from, make(from.size))) return make(size);
  const a = insideOf(from.size);
  const b = insideOf(size);
  const fx = (b.right - b.left) / (a.right - a.left);
  const fy = (b.bottom - b.top) / (a.bottom - a.top);
  const toX = (x: number) => Math.round(b.left + (x - a.left) * fx);
  const toY = (y: number) => Math.round(b.top + (y - a.top) * fy);
  const rect = <T extends Rect>(r: T): T => ({ ...r, x: toX(r.x), y: toY(r.y), w: toX(r.x + r.w) - toX(r.x), h: toY(r.y + r.h) - toY(r.y) });
  // Things that stand on something keep standing on it.
  const stand = <T extends Point>(p: T, was: number, is: number): T => ({ ...p, x: toX(p.x), y: toY(p.y + was / 2) - is / 2 });
  return parseLevel(JSON.stringify({
    size,
    blocks: from.blocks.map(rect),
    crates: from.crates.map((c) => {
      const s = Math.max(20, Math.floor(c.size * Math.min(fx, fy)));
      return { ...stand(c, c.size, s), size: s };
    }),
    goals: from.goals.map(rect),
    spawns: from.spawns.map((p) => stand(p, PLAYER_H, PLAYER_H)),
    ball: stand(from.ball, 20, 20),
  }));
}

/** Returns whether the browser kept it. */
export function saveLevel(): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(level));
    return true;
  } catch {
    return false; // private windows can refuse storage
  }
}

/** Throws a message for the player when there is no usable level. */
export function savedLevel(): Level {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Same as nothing saved.
  }
  if (!saved) throw new Error('There is no saved level in this browser.');
  return parseLevel(saved);
}
