import * as Phaser from 'phaser';
import { readIntent } from './keyboard';
import { BLOCKS, CRATES, HEIGHT, SPAWNS, WIDTH, type Block } from './level';
import { newMotion, stepMotion, type Motion } from './movement';
import { settings } from './settings';

const STEP = 1000 / 120; // ms. Physics always advances in equal steps.
const PER_SECOND = 60; // Matter measures velocity in px per 1/60 s
const PLAYER_W = 30;
const PLAYER_H = 56;
const COLORS = [0xff9a3c, 0x45d0df];
const TRAIL_DOTS = 160;

// Collision categories. Each jump-through platform also gets its own, from bit 4 up.
const SOLID = 1;
const CRATE = 2;
const PLAYER = [4, 8];

// Phaser's types leave out the bundled Matter library.
const { Body, Bodies, Query } = (Phaser.Physics.Matter as any).Matter;

interface Mover {
  body: any;
  box: Phaser.GameObjects.Rectangle;
  lastX: number;
  lastY: number;
  lastAngle: number;
}

interface Player extends Mover {
  motion: Motion;
  eye: Phaser.GameObjects.Rectangle;
  supported: Set<Block>; // jump-through platforms currently holding the player up
  dropping: Block | null;
  squash: number; // above 0 is flat, below 0 is stretched
  trail: { x: number; y: number }[];
  jump: { fromY: number; peakY: number; ms: number } | null;
}

export interface JumpReport { player: number; height: number; ms: number }

const oneWays = BLOCKS.filter((b) => b.oneWay);
const oneWayBit = (b: Block) => 1 << (4 + oneWays.indexOf(b));

export class Arena extends Phaser.Scene {
  players: Player[] = [];
  crates: Mover[] = [];
  onJump: (r: JumpReport) => void = () => {};
  private blocks: any[] = [];
  private trails!: Phaser.GameObjects.Graphics;
  private behind = 0;

  create() {
    this.drawRuler();
    for (const b of BLOCKS) {
      const body = this.matter.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, {
        isStatic: true,
        friction: 0.6,
        collisionFilter: { category: b.oneWay ? oneWayBit(b) : SOLID, mask: -1, group: 0 },
      });
      this.blocks.push(body);
      this.add.rectangle(b.x, b.y, b.w, b.h, b.oneWay ? 0x9a86a8 : 0x5d4a66).setOrigin(0);
    }
    this.trails = this.add.graphics();

    for (const c of CRATES) {
      const body = this.matter.add.rectangle(c.x, c.y, c.size, c.size, {
        density: 0.00015, friction: 0.35, restitution: 0.05,
        collisionFilter: { category: CRATE, mask: -1, group: 0 },
      });
      const box = this.add.rectangle(c.x, c.y, c.size, c.size, 0xa9835a).setStrokeStyle(3, 0x7d5d3c);
      this.crates.push({ body, box, lastX: c.x, lastY: c.y, lastAngle: 0 });
    }

    SPAWNS.forEach((s, i) => {
      const body = this.matter.add.rectangle(s.x, s.y, PLAYER_W, PLAYER_H, {
        inertia: Infinity, friction: 0, frictionStatic: 0, frictionAir: 0, restitution: 0,
        collisionFilter: { category: PLAYER[i], mask: -1, group: 0 },
      }) as any;
      body.ignoreGravity = true; // stepMotion applies each player's own gravity
      this.players.push({
        body,
        box: this.add.rectangle(s.x, s.y, PLAYER_W, PLAYER_H, COLORS[i]).setOrigin(0.5, 1),
        eye: this.add.rectangle(s.x, s.y, 7, 9, 0x241a2b),
        lastX: s.x, lastY: s.y, lastAngle: 0,
        motion: newMotion(i ? -1 : 1),
        supported: new Set(), dropping: null, squash: 0, trail: [], jump: null,
      });
    });
  }

  reset() {
    const place = (m: Mover, x: number, y: number) => {
      Body.setPosition(m.body, { x, y });
      Body.setVelocity(m.body, { x: 0, y: 0 });
      m.lastX = x;
      m.lastY = y;
    };
    this.players.forEach((p, i) => {
      place(p, SPAWNS[i].x, SPAWNS[i].y);
      p.motion = newMotion(i ? -1 : 1);
      p.supported.clear();
      p.dropping = p.jump = null;
      p.trail = [];
    });
    this.crates.forEach((c, i) => {
      place(c, CRATES[i].x, CRATES[i].y);
      Body.setAngle(c.body, 0);
      Body.setAngularVelocity(c.body, 0);
      c.lastAngle = 0;
    });
  }

  update(_time: number, delta: number) {
    // After a hiccup, or a hidden tab, skip time instead of racing to catch up.
    this.behind += Math.min(delta, 100);
    while (this.behind >= STEP) {
      this.behind -= STEP;
      this.step();
    }
    this.draw(this.behind / STEP);
  }

  private step() {
    for (const m of [...this.players, ...this.crates]) {
      m.lastX = m.body.position.x;
      m.lastY = m.body.position.y;
      m.lastAngle = m.body.angle;
    }
    this.players.forEach((p, i) => this.movePlayer(p, i));
    this.matter.world.step(STEP);
    for (const p of this.players) {
      // Read back what the collisions did, such as a bumped head or a heavy crate.
      p.motion.vx = p.body.velocity.x * PER_SECOND;
      p.motion.vy = p.body.velocity.y * PER_SECOND;
    }
    const lost = [...this.players, ...this.crates].some(
      ({ body: { position: p } }) => p.x < -60 || p.x > WIDTH + 60 || p.y < -60 || p.y > HEIGHT + 60,
    );
    if (lost) this.reset();
  }

  private movePlayer(p: Player, index: number) {
    const input = readIntent(index);
    const m = p.motion;
    const { x, y } = p.body.position;
    const feet = y + PLAYER_H / 2;

    if (input.downPressed && m.grounded) p.dropping = [...p.supported].find((b) => this.above(b, x)) ?? null;
    this.updateOneWays(p, feet);

    // Thin probes just outside the body see what the player stands on or leans against.
    const solids = [...this.blocks, ...this.crates.map((c) => c.body), this.players[1 - index].body].filter(
      (b) => b.collisionFilter.category & p.body.collisionFilter.mask,
    );
    const ground = Query.collides(Bodies.rectangle(x, feet + 1, PLAYER_W - 4, 4), solids).length > 0;
    const wallAt = (side: number) =>
      Query.collides(
        Bodies.rectangle(x + side * (PLAYER_W / 2 + 1), y, 4, PLAYER_H - 16),
        this.blocks.filter((b) => b.collisionFilter.category === SOLID),
      ).length > 0;
    const wall = wallAt(-1) ? -1 : wallAt(1) ? 1 : 0;

    const wasGrounded = m.grounded;
    const fallSpeed = m.vy;
    const jumped = stepMotion(m, input, { ground, wall }, settings.tunings[index], STEP);

    if (jumped) {
      p.squash = -0.28;
      p.trail = [];
      p.jump = { fromY: y, peakY: y, ms: 0 };
    } else if (m.grounded && !wasGrounded) {
      p.squash = Math.min(0.4, Math.max(p.squash, fallSpeed / 2200));
      if (p.jump) this.onJump({ player: index, height: p.jump.fromY - p.jump.peakY, ms: p.jump.ms });
      p.jump = null;
    }
    if (p.jump) {
      p.jump.ms += STEP;
      p.jump.peakY = Math.min(p.jump.peakY, y);
    }
    if (!m.grounded && p.trail.length < TRAIL_DOTS) p.trail.push({ x, y: feet });
    p.squash *= 0.93;

    // Stop exactly on top of a platform instead of sinking in and being pushed out.
    let vy = m.vy;
    if (vy > 0) {
      for (const b of BLOCKS) {
        if (b.oneWay && !p.supported.has(b)) continue;
        if (!this.above(b, x) || feet > b.y + 1) continue;
        vy = Math.min(vy, Math.max(0, (b.y - feet) / (STEP / 1000)));
      }
    }
    Body.setVelocity(p.body, { x: m.vx / PER_SECOND, y: vy / PER_SECOND });
  }

  private above(b: Block, x: number) {
    return x + PLAYER_W / 2 - 3 > b.x && x - PLAYER_W / 2 + 3 < b.x + b.w;
  }

  /** A jump-through platform only holds players who came from above and did not press down. */
  private updateOneWays(p: Player, feet: number) {
    let mask = SOLID | CRATE | (settings.bump ? PLAYER[0] | PLAYER[1] : 0);
    for (const b of oneWays) {
      if (p.dropping === b && feet > b.y + 16) p.dropping = null;
      const holds = p.dropping !== b && (feet <= b.y + 1 || (p.supported.has(b) && feet < b.y + 12));
      if (holds) {
        p.supported.add(b);
        mask |= oneWayBit(b);
      } else p.supported.delete(b);
    }
    p.body.collisionFilter.mask = mask;
  }

  private draw(part: number) {
    const mix = (a: number, b: number) => a + (b - a) * part;
    for (const c of this.crates) {
      c.box.setPosition(mix(c.lastX, c.body.position.x), mix(c.lastY, c.body.position.y));
      c.box.rotation = mix(c.lastAngle, c.body.angle);
    }
    this.trails.clear();
    this.players.forEach((p, i) => {
      const x = mix(p.lastX, p.body.position.x);
      const y = mix(p.lastY, p.body.position.y);
      const squash = settings.squash ? p.squash : 0;
      const tall = 1 - squash;
      p.box.setPosition(x, y + PLAYER_H / 2).setScale(1 / tall, tall);
      p.eye.setPosition(x + p.motion.facing * 7, y + PLAYER_H / 2 - PLAYER_H * 0.76 * tall);
      if (settings.trails) {
        this.trails.fillStyle(COLORS[i], 0.45);
        p.trail.forEach((d, n) => n % 4 || this.trails.fillCircle(d.x, d.y, 2.5));
      }
    });
  }

  /** Faint height lines above the floor, to judge jumps by. */
  private drawRuler() {
    const g = this.add.graphics().lineStyle(1, 0xffffff, 0.07);
    for (let h = 100; h <= 600; h += 100) {
      g.lineBetween(20, 680 - h, WIDTH - 20, 680 - h);
      this.add.text(WIDTH / 2, 680 - h, `${h} px`, { fontSize: '13px', color: '#a894b3' }).setOrigin(0.5, 1).setResolution(2);
    }
  }
}
