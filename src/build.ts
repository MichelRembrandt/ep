import {
  allCrates, built, fitBlock, fitCrate, HEIGHT, INSIDE, level, PLAYER_H, PLAYER_W, surfaces, THIN, WIDTH,
  type Block, type Built, type Crate, type Point, type Rect,
} from './level';
import type { Intent } from './movement';
import { settings } from './settings';

/** All one-way platforms together have to fit in Matter's collision bits. */
const MOST_ONE_WAYS = 26;
const GOAL_ROOM = 60; // px that stay free around a goal, enough for the ball
const START_ROOM = 12; // px that stay free around players and the ball at kickoff
const GRID = 10;
const SPEED = 520; // px/s while a direction is held
const REPEAT_MS = 180; // a tap moves one grid step, holding longer keeps moving

export type Kind = 'platform' | 'wall' | 'block' | 'thin' | 'crate' | 'hanging' | 'x';
export interface Piece { kind: Kind; w: number; h: number }

export const NAMES: Record<Kind, string> = {
  platform: 'Platform', wall: 'Wall', block: 'Block', thin: 'Jump-through platform',
  crate: 'Crate', hanging: 'Hanging crate', x: 'Red X',
};

const between = (min: number, max: number) => min + Math.floor((Math.random() * (max - min)) / GRID + 0.5) * GRID;
const SIZES: Record<Exclude<Kind, 'x'>, () => [number, number]> = {
  platform: () => [between(80, 180), 20],
  wall: () => [20, between(80, 160)],
  block: () => { const s = between(50, 80); return [s, s]; },
  thin: () => [between(100, 220), THIN],
  crate: () => { const s = between(40, 60); return [s, s]; },
  hanging: () => { const s = between(40, 60); return [s, s]; },
};

const oneWayCount = () => surfaces().filter((b) => b.oneWay).length;

/** A random object. The red X only comes when there is something to remove. */
export function deal(allowX: boolean): Piece {
  if (allowX && built.length && Math.random() * 100 < settings.build.redX) return { kind: 'x', w: 40, h: 40 };
  const kinds = (Object.keys(SIZES) as (keyof typeof SIZES)[]).filter((k) => k !== 'thin' || oneWayCount() <= MOST_ONE_WAYS - 2);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const [w, h] = SIZES[kind]();
  return { kind, w, h };
}

const rectOf = (p: Piece, at: Point): Rect => ({ x: at.x - p.w / 2, y: at.y - p.h / 2, w: p.w, h: p.h });
const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const around = (p: Point, w: number, h: number): Rect => ({ x: p.x - w / 2, y: p.y - h / 2, w, h });
export const rectOfBuilt = (b: Built): Rect => b.block ?? around(b.crate!, b.crate!.size, b.crate!.size);

/** Where the object goes, and its mirror image unless it stands in the middle. */
function spots(p: Piece, at: Point, mirror: boolean): Point[] {
  if (!mirror) return [at];
  // Too close to the middle it would overlap its own mirror image, so it becomes one centred object.
  if (Math.abs(at.x - WIDTH / 2) < p.w / 2 + 1) return [{ x: WIDTH / 2, y: at.y }];
  return [at, { x: WIDTH - at.x, y: at.y }];
}

/** Whether the ball can still get from its start to both goals and both players. */
function open(extra: Rect[]): boolean {
  const room = settings.ball.size / 2;
  const cols = WIDTH / GRID;
  const rows = HEIGHT / GRID;
  const wall = new Uint8Array(cols * rows);
  for (const s of [...surfaces().filter((b) => !b.oneWay), ...extra]) {
    const r = grow(s, room - 2);
    for (let y = Math.max(0, Math.floor(r.y / GRID) + 1); y < Math.min(rows, (r.y + r.h) / GRID); y++) {
      for (let x = Math.max(0, Math.floor(r.x / GRID) + 1); x < Math.min(cols, (r.x + r.w) / GRID); x++) wall[y * cols + x] = 1;
    }
  }
  const cell = (p: Point) => Math.round(p.y / GRID) * cols + Math.round(p.x / GRID);
  const seen = new Uint8Array(cols * rows);
  const queue = [cell(level.ball)];
  const visit = (c: number) => {
    if (wall[c] || seen[c]) return;
    seen[c] = 1;
    queue.push(c);
  };
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    if (c % cols) visit(c - 1);
    if (c % cols < cols - 1) visit(c + 1);
    if (c >= cols) visit(c - cols);
    if (c < cols * (rows - 1)) visit(c + cols);
  }
  const reached = (r: Rect) => {
    for (let y = Math.ceil(r.y / GRID); y * GRID < r.y + r.h; y++) {
      for (let x = Math.ceil(r.x / GRID); x * GRID < r.x + r.w; x++) if (seen[y * cols + x]) return true;
    }
    return false;
  };
  return [...level.goals, ...level.spawns.map((s) => around(s, 60, 60))].every(reached);
}

/** Says why an object cannot go here, or nothing when it can. */
export function problem(p: Piece, at: Point, mirror: boolean): string {
  const rects = spots(p, at, mirror).map((s) => rectOf(p, s));
  const hits = (others: Rect[], room = 0) => rects.some((r) => others.some((o) => overlap(r, grow(o, room))));
  if (rects.some((r) => r.x < INSIDE.left || r.y < INSIDE.top || r.x + r.w > INSIDE.right || r.y + r.h > INSIDE.bottom)) return 'Outside the arena';
  if (hits(level.goals, GOAL_ROOM)) return 'Too close to a goal';
  if (hits(level.spawns.map((s) => around(s, PLAYER_W, PLAYER_H)), START_ROOM)) return 'Too close to a start';
  if (hits([around(level.ball, settings.ball.size, settings.ball.size)], START_ROOM)) return 'Too close to the ball';
  if (hits(surfaces()) || hits(allCrates().map((c) => around(c, c.size, c.size)))) return 'Something is in the way';
  if (p.kind === 'thin' && oneWayCount() + rects.length > MOST_ONE_WAYS) return 'Too many jump-through platforms';
  const solid = p.kind === 'platform' || p.kind === 'wall' || p.kind === 'block';
  if (solid && open([]) && !open(rects)) return 'This would close off a goal or a player';
  return '';
}

/** One player's objects to place, one after the other. */
export interface Turn {
  pieces: Piece[];
  total: number;
  at: Point;
  held: { x: number; y: number }; // ms that each direction has been held
  way: { x: number; y: number };
  why: string; // why it cannot go here
  target: Built | null; // what the red X would remove
  wait: number; // ms before it can be placed, for a shot that was meant for the match
  nudge: number; // ms left of the shake after a refused placement
}

export class Builder {
  /** One entry per player, or null for a player with nothing to place. */
  turns: (Turn | null)[] = [null, null];
  /** Whether objects are mirrored in this round. */
  mirror = false;
  private pairs = 0;

  /** `changed` runs after something was placed or removed. */
  constructor(private changed: () => void) {}

  get busy() {
    return this.turns.some(Boolean);
  }

  clear() {
    built.length = 0;
    this.turns = [null, null];
  }

  /** Before the first kickoff: both players place, and every object is mirrored. */
  start() {
    this.mirror = true;
    const n = settings.build.startObjects;
    if (n) this.turns = [0, 1].map((i) => this.turn(i, Array.from({ length: n }, () => deal(false))));
  }

  /** During the match: the player who is behind places one random object. */
  catchUp(behind: number) {
    this.mirror = settings.mirrorAfter;
    this.turns = [null, null];
    this.turns[behind] = this.turn(behind, [deal(true)]);
    this.turns[behind]!.wait = 400;
  }

  private turn(player: number, pieces: Piece[]): Turn {
    const turn: Turn = {
      pieces, total: pieces.length, at: { x: (WIDTH * (player ? 3 : 1)) / 4, y: HEIGHT / 3 },
      held: { x: 0, y: 0 }, way: { x: 0, y: 0 }, why: '', target: null, wait: 0, nudge: 0,
    };
    this.look(turn);
    return turn;
  }

  /** Keeps the object inside the arena and works out whether it can go there. */
  private look(t: Turn) {
    const p = t.pieces[0];
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    t.at.x = clamp(t.at.x, INSIDE.left + p.w / 2, INSIDE.right - p.w / 2);
    t.at.y = clamp(t.at.y, INSIDE.top + p.h / 2, INSIDE.bottom - p.h / 2);
    if (p.kind === 'x') {
      const far = (b: Built) => {
        const r = rectOfBuilt(b);
        return Math.hypot(r.x + r.w / 2 - t.at.x, r.y + r.h / 2 - t.at.y);
      };
      t.target = [...built].sort((a, b) => far(a) - far(b))[0] ?? null;
      t.why = '';
    } else {
      t.target = null;
      t.why = problem(p, this.spot(t), this.mirror);
    }
  }

  /** The position on the grid, lined up by the object's top left corner. */
  spot(t: Turn): Point {
    const p = t.pieces[0];
    const snap = (v: number, half: number) => Math.round((v - half) / GRID) * GRID + half;
    return { x: snap(t.at.x, p.w / 2), y: snap(t.at.y, p.h / 2) };
  }

  /** Everywhere the current object would appear. */
  ghosts(t: Turn): Rect[] {
    return spots(t.pieces[0], this.spot(t), this.mirror).map((s) => rectOf(t.pieces[0], s));
  }

  step(player: number, input: Intent, dt: number) {
    const t = this.turns[player];
    if (!t) return;
    t.nudge = Math.max(0, t.nudge - dt);
    t.wait = Math.max(0, t.wait - dt);
    const before = this.spot(t);
    const ways = { x: Math.sign(input.move), y: (input.down ? 1 : 0) - (input.jumpHeld ? 1 : 0) };
    for (const axis of ['x', 'y'] as const) {
      const way = ways[axis];
      const first = way !== 0 && way !== t.way[axis];
      t.held[axis] = way && !first ? t.held[axis] + dt : 0;
      t.way[axis] = way;
      if (first) t.at[axis] += way * GRID;
      else if (way && t.held[axis] > REPEAT_MS) t.at[axis] += (way * SPEED * dt) / 1000;
    }
    const after = this.spot(t);
    if (before.x !== after.x || before.y !== after.y) this.look(t);
    if (input.shootPressed && !t.wait) this.place(player, t);
  }

  private place(player: number, t: Turn) {
    if (t.why) {
      t.nudge = 250;
      return;
    }
    const p = t.pieces.shift()!;
    if (p.kind === 'x') {
      const gone = t.target;
      for (let i = built.length - 1; i >= 0; i--) {
        if (built[i] === gone || (this.mirror && built[i].pair === gone?.pair)) built.splice(i, 1);
      }
    } else {
      // `p` is already off the list, so put it back for a moment to read its spots.
      const spotsNow = spots(p, this.spot({ ...t, pieces: [p] }), this.mirror);
      const pair = ++this.pairs;
      for (const s of spotsNow) built.push({ owner: player, pair, ...make(p, s) });
    }
    if (!t.pieces.length) this.turns[player] = null;
    this.changed();
    // The level changed for the other player as well.
    for (const other of this.turns) if (other) this.look(other);
  }
}

function make(p: Piece, at: Point): { block: Block } | { crate: Crate } {
  if (p.kind === 'crate' || p.kind === 'hanging') return { crate: fitCrate({ ...at, size: p.w, hangs: p.kind === 'hanging' }) };
  return { block: fitBlock({ ...rectOf(p, at), ...(p.kind === 'thin' && { oneWay: true }) }) };
}

