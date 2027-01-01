import { setPlaying } from './keyboard';
import {
  emptyLevel, exampleLevel, fitBlock, fitCrate, fitGoals, fitPoint, full, HEIGHT, INSIDE, level, mirrored, parseLevel,
  PLAYER_H, PLAYER_W, resized, savedLevel, saveLevel, setLevel, surfaces, THIN, WIDTH, type Level, type Point, type Rect, type Size,
} from './level';
import type { Arena } from './scene';
import { settings } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const GRID = 10;
const snap = (v: number) => Math.round(v / GRID) * GRID;

type Kind = 'block' | 'crate' | 'goal' | 'spawn' | 'ball';
interface Item { kind: Kind; index: number }
type Tool = 'select' | 'block' | 'thin' | 'crate' | 'hanging';
/** 0 is the left or top edge, 1 the right or bottom edge. */
interface Corner { sx: 0 | 1; sy: 0 | 1 }
type Drag = { from: Point; before: string; rect: Rect; corner: Corner | null; drawing: boolean; moved: boolean };

const box = (p: Point, w: number, h: number): Rect => ({ x: p.x - w / 2, y: p.y - h / 2, w, h });
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

export class Editor {
  open = false;
  private tool: Tool = 'select';
  private picked: Item | null = null;
  private drag: Drag | null = null;
  private undone: string[] = [];
  private done: string[] = [];

  constructor(private arena: Arena) {
    const stage = $('stage');
    stage.addEventListener('pointerdown', (e) => this.down(e));
    stage.addEventListener('pointermove', (e) => this.move(e));
    stage.addEventListener('pointerup', () => this.up());
    stage.addEventListener('pointercancel', () => this.up());
    addEventListener('keydown', (e) => this.key(e));

    $('tools').addEventListener('click', (e) => {
      const tool = (e.target as HTMLElement).closest('button')?.value as Tool | undefined;
      if (tool) this.pickTool(tool);
    });
    $('sizes').addEventListener('click', (e) => {
      const size = (e.target as HTMLElement).closest('button')?.value as Size | undefined;
      if (size && size !== level.size) this.replace(() => resized(level, size));
    });
    $('undo').addEventListener('click', () => this.undo());
    $('redo').addEventListener('click', () => this.redo());
    $('duplicate').addEventListener('click', () => this.duplicate());
    $('delete').addEventListener('click', () => this.remove());
    $('mirror').addEventListener('click', () => this.replace(() => this.checked(mirrored(level))));
    $('empty').addEventListener('click', () => this.replace(() => emptyLevel()));
    $('original').addEventListener('click', () => this.replace(() => exampleLevel()));
    $('save-level').addEventListener('click', () => this.say(saveLevel() ? 'Level saved in this browser.' : 'This browser does not allow saving. Copy the level instead.'));
    $('saved-level').addEventListener('click', () => {
      if (this.replace(savedLevel)) this.say('Saved level loaded.');
    });
    $('copy-level').addEventListener('click', () => this.copy());
    $('load-level').addEventListener('click', () => {
      if (this.replace(() => parseLevel($<HTMLTextAreaElement>('level-text').value))) this.say('Level loaded.');
    });
  }

  toggle() {
    this.open = !this.open;
    this.picked = this.drag = null;
    setPlaying(!this.open);
    this.arena.editing = this.open;
    $('stage').classList.toggle('editing', this.open);
    this.arena.rebuild();
    this.pickTool('select');
  }

  // ---- Reading and changing the level

  private rect({ kind, index }: Item): Rect {
    if (kind === 'block') return level.blocks[index];
    if (kind === 'goal') return level.goals[index];
    if (kind === 'crate') return box(level.crates[index], level.crates[index].size, level.crates[index].size);
    if (kind === 'spawn') return box(level.spawns[index], PLAYER_W, PLAYER_H);
    return box(level.ball, settings.ball.size, settings.ball.size);
  }

  private setRect({ kind, index }: Item, r: Rect) {
    const centre = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    if (kind === 'block') level.blocks[index] = fitBlock({ ...level.blocks[index], ...r });
    else if (kind === 'goal') level.goals = fitGoals(index, r);
    else if (kind === 'crate') level.crates[index] = fitCrate({ ...level.crates[index], ...centre, size: Math.max(r.w, r.h) });
    else if (kind === 'spawn') level.spawns[index] = fitPoint(centre, PLAYER_W, PLAYER_H);
    else level.ball = fitPoint(centre, settings.ball.size, settings.ball.size);
  }

  /** Top-most things first. */
  private items(): Item[] {
    const all = (kind: Kind, list: unknown[]) => list.map((_, index) => ({ kind, index })).reverse();
    return [
      { kind: 'ball', index: 0 }, ...all('spawn', level.spawns), ...all('crate', level.crates),
      ...all('block', level.blocks), ...all('goal', level.goals),
    ];
  }

  private corners(item: Item): Corner[] {
    if (item.kind === 'spawn' || item.kind === 'ball') return [];
    if (item.kind === 'block' && level.blocks[item.index].oneWay) return [{ sx: 0, sy: 0 }, { sx: 1, sy: 0 }];
    return [{ sx: 0, sy: 0 }, { sx: 1, sy: 0 }, { sx: 0, sy: 1 }, { sx: 1, sy: 1 }];
  }

  private remember(before: string) {
    if (before === JSON.stringify(level)) return;
    this.done.push(before);
    if (this.done.length > 200) this.done.shift();
    this.undone = [];
  }

  private replace(make: () => Level): boolean {
    const before = JSON.stringify(level);
    try {
      setLevel(make());
    } catch (e) {
      this.say((e as Error).message);
      return false;
    }
    this.picked = null;
    this.remember(before);
    this.show();
    return true;
  }

  /** Goes through the same limits as a pasted level. */
  private checked = (next: Level) => parseLevel(JSON.stringify(next));

  private step(from: string[], to: string[]) {
    const state = from.pop();
    if (!state) return;
    to.push(JSON.stringify(level));
    setLevel(JSON.parse(state));
    this.picked = null;
    this.show();
  }
  private undo() { this.step(this.done, this.undone); }
  private redo() { this.step(this.undone, this.done); }

  private add(tool: Exclude<Tool, 'select'>, r: Rect): Item | null {
    const kind = tool === 'hanging' ? 'crate' : tool;
    const problem = full(kind);
    if (problem) {
      this.say(problem);
      return null;
    }
    if (kind === 'crate') level.crates.push(fitCrate({ x: r.x + r.w / 2, y: r.y + r.h / 2, size: r.w, hangs: tool === 'hanging' }));
    else level.blocks.push(fitBlock(kind === 'thin' ? { ...r, oneWay: true } : r));
    return kind === 'crate' ? { kind, index: level.crates.length - 1 } : { kind: 'block', index: level.blocks.length - 1 };
  }

  private remove() {
    const item = this.picked;
    if (item?.kind !== 'block' && item?.kind !== 'crate') return;
    const before = JSON.stringify(level);
    (item.kind === 'block' ? level.blocks : level.crates).splice(item.index, 1);
    this.picked = null;
    this.remember(before);
    this.show();
  }

  private duplicate() {
    const item = this.picked;
    if (item?.kind !== 'block' && item?.kind !== 'crate') return;
    const before = JSON.stringify(level);
    const r = this.rect(item);
    const kind = item.kind === 'crate' ? (level.crates[item.index].hangs ? 'hanging' : 'crate') : level.blocks[item.index].oneWay ? 'thin' : 'block';
    const added = this.add(kind, { ...r, x: r.x + 20, y: r.y - 20 });
    if (!added) return;
    this.picked = added;
    this.remember(before);
    this.show();
  }

  // ---- Pointer and keys

  private at(e: PointerEvent): Point {
    const r = this.arena.game.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * WIDTH, y: ((e.clientY - r.top) / r.height) * HEIGHT };
  }

  private down(e: PointerEvent) {
    if (!this.open || e.button || (e.target as HTMLElement).id === 'focus') return;
    $('stage').setPointerCapture(e.pointerId);
    const p = this.at(e);
    const before = JSON.stringify(level);

    if (this.tool !== 'select') {
      const start = { x: snap(p.x), y: snap(p.y) };
      const size = this.tool === 'crate' || this.tool === 'hanging' ? 40 : 20;
      const item = this.add(this.tool, { ...start, w: this.tool === 'thin' ? 40 : size, h: this.tool === 'thin' ? THIN : size });
      if (!item) return;
      this.picked = item;
      this.drag = { from: start, before, rect: { ...start, w: 0, h: 0 }, corner: { sx: 1, sy: 1 }, drawing: true, moved: false };
      return this.show();
    }

    const reach = (14 * WIDTH) / this.arena.game.canvas.getBoundingClientRect().width;
    if (this.picked) {
      const r = this.rect(this.picked);
      const corner = this.corners(this.picked).find((c) => Math.hypot(r.x + c.sx * r.w - p.x, r.y + c.sy * r.h - p.y) < reach);
      if (corner) {
        this.drag = { from: p, before, rect: { ...r }, corner, drawing: false, moved: false };
        return;
      }
    }
    const inside = (r: Rect, slack: number) => p.x > r.x - slack && p.x < r.x + r.w + slack && p.y > r.y - slack && p.y < r.y + r.h + slack;
    // Thin platforms are hard to hit exactly, so a near miss counts when nothing else is there.
    this.picked = this.items().find((i) => inside(this.rect(i), 0)) ?? this.items().find((i) => inside(this.rect(i), 6)) ?? null;
    if (this.picked) this.drag = { from: p, before, rect: { ...this.rect(this.picked) }, corner: null, drawing: false, moved: false };
    this.show();
  }

  private move(e: PointerEvent) {
    const { drag, picked } = this;
    if (!drag || !picked) return;
    const p = this.at(e);
    if (!drag.moved && Math.hypot(p.x - drag.from.x, p.y - drag.from.y) < 4) return;
    drag.moved = true;
    const r = drag.rect;
    if (drag.corner) {
      const { sx, sy } = drag.corner;
      const fixedX = r.x + (1 - sx) * r.w;
      const fixedY = r.y + (1 - sy) * r.h;
      const edgeX = Math.max(INSIDE.left, Math.min(INSIDE.right, snap(p.x)));
      const edgeY = Math.max(INSIDE.top, Math.min(INSIDE.bottom, snap(p.y)));
      const thin = picked.kind === 'block' && level.blocks[picked.index].oneWay;
      let w = Math.abs(edgeX - fixedX);
      let h = thin ? THIN : Math.abs(edgeY - fixedY);
      if (picked.kind === 'crate') w = h = Math.max(20, Math.min(120, Math.max(w, h)));
      else if (picked.kind === 'goal') [w, h] = [Math.max(40, w), Math.max(50, h)];
      else if (thin) w = Math.max(40, w);
      else [w, h] = [Math.max(20, w), Math.max(20, h)];
      // The opposite corner stays where it is, also when the drag crosses over it.
      const left = edgeX < fixedX || (edgeX === fixedX && !sx);
      const up = edgeY < fixedY || (edgeY === fixedY && !sy);
      this.setRect(picked, { x: left ? fixedX - w : fixedX, y: thin ? r.y : up ? fixedY - h : fixedY, w, h });
    } else {
      const x = snap(r.x + p.x - drag.from.x);
      const y = r.y + p.y - drag.from.y;
      // Things that stand on a platform line up by their feet, platforms by their top.
      const stands = picked.kind !== 'block';
      this.setRect(picked, { ...r, x, y: stands ? snap(y + r.h) - r.h : snap(y) });
    }
    this.show();
  }

  private up() {
    const { drag, picked } = this;
    this.drag = null;
    if (!drag || !picked) return;
    // A click without dragging places something of a handy size.
    if (drag.drawing && !drag.moved && picked.kind === 'block') {
      const thin = level.blocks[picked.index].oneWay;
      this.setRect(picked, { ...drag.from, w: thin ? 160 : 120, h: thin ? THIN : 20 });
    }
    if (drag.drawing) this.pickTool('select', picked);
    this.remember(drag.before);
    this.show();
  }

  private key(e: KeyboardEvent) {
    if (!this.open || e.target instanceof HTMLTextAreaElement) return;
    const command = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const arrows: Record<string, Point> = {
      arrowleft: { x: -1, y: 0 }, arrowright: { x: 1, y: 0 }, arrowup: { x: 0, y: -1 }, arrowdown: { x: 0, y: 1 },
    };
    if (command && key === 'z') e.shiftKey ? this.redo() : this.undo();
    else if (command && key === 'y') this.redo();
    else if (command && key === 'd') this.duplicate();
    else if (command) return;
    else if (key === 'delete' || key === 'backspace') this.remove();
    else if (key === 'escape') {
      this.picked = null;
      this.pickTool('select');
    } else if (arrows[key] && this.picked && !(e.target as Element).matches?.('input')) {
      const before = JSON.stringify(level);
      const by = e.shiftKey ? 1 : GRID;
      const r = this.rect(this.picked);
      this.setRect(this.picked, { ...r, x: r.x + arrows[key].x * by, y: r.y + arrows[key].y * by });
      this.remember(before);
      this.show();
    } else return;
    e.preventDefault();
  }

  // ---- What the designer sees

  private pickTool(tool: Tool, keep: Item | null = null) {
    this.tool = tool;
    this.picked = keep;
    document.querySelectorAll<HTMLButtonElement>('#tools button').forEach((b) => (b.ariaPressed = String(b.value === tool)));
    $('stage').style.cursor = !this.open ? '' : tool === 'select' ? 'default' : 'crosshair';
    this.show();
  }

  private say(text: string) {
    $('level-message').textContent = text;
  }

  /** Starts that overlap something solid, which would throw the player or ball out. */
  private stuck(): { item: Item; name: string }[] {
    const solid = [...surfaces(), ...level.crates.map((c) => box(c, c.size, c.size))];
    const starts = [
      { item: { kind: 'spawn', index: 0 } as Item, name: 'Orange' },
      { item: { kind: 'spawn', index: 1 } as Item, name: 'Blue' },
      { item: { kind: 'ball', index: 0 } as Item, name: 'The ball' },
    ];
    return starts.filter(({ item }) => solid.some((s) => overlap(this.rect(item), s)));
  }

  private show() {
    this.arena.rebuild();
    const g = this.arena.sketch.clear();
    if (!this.open) return;
    g.lineStyle(1, 0xffffff, 0.05);
    for (let x = INSIDE.left; x <= INSIDE.right; x += 40) g.lineBetween(x, INSIDE.top, x, INSIDE.bottom);
    for (let y = INSIDE.top; y <= INSIDE.bottom; y += 40) g.lineBetween(INSIDE.left, y, INSIDE.right, y);

    const stuck = this.stuck();
    g.lineStyle(3, 0xff5a5a);
    for (const { item } of stuck) {
      const r = this.rect(item);
      g.strokeRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
    }
    this.say(stuck.length ? `${stuck.map((s) => s.name).join(' and ')} would start inside something solid.` : '');

    if (this.picked?.kind === 'goal') {
      const r = level.goals[1 - this.picked.index]; // it moves along
      g.lineStyle(2, 0xffffff, 0.5).strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    }
    if (this.picked) {
      const r = this.rect(this.picked);
      g.lineStyle(2, 0xffffff).strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
      g.fillStyle(0xffffff);
      for (const c of this.corners(this.picked)) g.fillRect(r.x + c.sx * r.w - 6, r.y + c.sy * r.h - (r.h === THIN ? 0 : 6), 12, 12);
    }
    document.querySelectorAll<HTMLButtonElement>('#sizes button').forEach((b) => (b.ariaPressed = String(b.value === level.size)));
    const removable = this.picked?.kind === 'block' || this.picked?.kind === 'crate';
    $<HTMLButtonElement>('delete').disabled = $<HTMLButtonElement>('duplicate').disabled = !removable;
    $<HTMLButtonElement>('undo').disabled = !this.done.length;
    $<HTMLButtonElement>('redo').disabled = !this.undone.length;
  }

  private async copy() {
    const text = JSON.stringify(level);
    try {
      await navigator.clipboard.writeText(text);
      this.say('Level copied.');
    } catch {
      const area = $<HTMLTextAreaElement>('level-text');
      area.value = text;
      area.select();
      this.say('Copy the selected text below.');
    }
  }
}
