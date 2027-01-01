import * as Phaser from 'phaser';
import { holdRope, launch, newGun, reel, shotAngle, stepGun, stepSwing, type Gun, type Rope } from './gun';
import { readIntent } from './keyboard';
import { BLOCKS, CRATES, HEIGHT, SPAWNS, WIDTH, type Block } from './level';
import { newMotion, stepMotion, type Intent, type Motion } from './movement';
import { settings } from './settings';

const STEP = 1000 / 120; // ms. Physics always advances in equal steps.
const PER_SECOND = 60; // Matter measures velocity in px per 1/60 s
const PLAYER_W = 30;
const PLAYER_H = 56;
const COLORS = [0xff9a3c, 0x45d0df];
const TRAIL_DOTS = 160;
const SHOULDER = 10; // px above the player's centre
const GUN_LENGTH = 26;
const HEALTH = 100;
const SAFE_MS = 1000; // after coming back
const CRATE_PULL = 900; // px/s at most
const CRASH_REST_MS = 250; // one crash into a pile of crates counts once
const REPORT_SPEED = 400; // px/s, slower bumps are not worth showing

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
  gun: Gun;
  hook: Hook | null;
  /** Velocity asked of Matter on the rope, and the one to carry on with if nothing got in the way. */
  swing: { move: Velocity; after: Velocity } | null;
  health: number;
  flash: number; // ms
  safe: number; // ms
  landed: number; // px/s of the last touchdown on a platform
  crash: { speed: number; damage: number } | null; // the worst one this step
  crashRest: number; // ms
}

interface Velocity { vx: number; vy: number }

/** A rope's far end, fixed to a point on a body so that it follows crates. */
interface Hook extends Rope { body: any; x: number; y: number; angle: number; volley: number }

interface Shot extends Velocity { owner: number; volley: number; x: number; y: number; lastX: number; lastY: number; flown: number }

/** `player` is the one who got hurt, or would have been at a higher speed. */
export interface CrashReport { player: number; speed: number; damage: number }

export interface JumpReport { player: number; height: number; ms: number }

const oneWays = BLOCKS.filter((b) => b.oneWay);
const oneWayBit = (b: Block) => 1 << (4 + oneWays.indexOf(b));

export class Arena extends Phaser.Scene {
  players: Player[] = [];
  crates: Mover[] = [];
  onJump: (r: JumpReport) => void = () => {};
  onCrash: (r: CrashReport) => void = () => {};
  onWins: (wins: number[]) => void = () => {};
  wins = [0, 0];
  shots: Shot[] = [];
  private volleys = 0;
  private overlay!: Phaser.GameObjects.Graphics;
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
        gun: newGun(settings.tunings[i]), hook: null, swing: null, health: HEALTH, flash: 0, safe: 0, landed: 0, crash: null, crashRest: 0,
      });
    });
    this.overlay = this.add.graphics();
    this.matter.world.on('collisionstart', (event: any) => {
      for (const pair of event.pairs) this.collide(pair.bodyA, pair.bodyB, pair.collision.normal);
    });
  }

  reset() {
    this.wins = [0, 0];
    this.onWins(this.wins);
    this.players.forEach((_, i) => this.spawn(i, i));
    this.shots = [];
    this.crates.forEach((c, i) => {
      this.place(c, CRATES[i].x, CRATES[i].y);
      Body.setAngle(c.body, 0);
      Body.setAngularVelocity(c.body, 0);
      c.lastAngle = 0;
    });
  }

  private place(m: Mover, x: number, y: number) {
    Body.setPosition(m.body, { x, y });
    Body.setVelocity(m.body, { x: 0, y: 0 });
    m.lastX = x;
    m.lastY = y;
  }

  private spawn(index: number, side: number) {
    const p = this.players[index];
    this.place(p, SPAWNS[side].x, SPAWNS[side].y);
    p.motion = newMotion(side ? -1 : 1);
    p.gun = newGun(settings.tunings[index]);
    p.supported.clear();
    p.dropping = p.jump = p.hook = p.swing = null;
    p.trail = [];
    p.health = HEALTH;
    p.flash = p.safe = p.landed = p.crashRest = 0;
    p.crash = null;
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
    this.moveShots();
    this.matter.world.step(STEP);
    for (const p of this.players) {
      // Read back what the collisions did, such as a bumped head or a heavy crate.
      p.motion.vx = p.body.velocity.x * PER_SECOND;
      p.motion.vy = p.body.velocity.y * PER_SECOND;
      if (p.landed) p.motion.vy = 0; // it stopped exactly on the platform
      if (p.swing && p.hook) {
        const { move, after } = p.swing;
        if (Math.hypot(p.motion.vx - move.vx, p.motion.vy - move.vy) < 1) Object.assign(p.motion, after);
        // Something blocked the way, so the rope must not wind up like a spring.
        const end = this.anchor(p.hook);
        p.hook.length = Math.max(p.hook.length, Math.hypot(end.x - p.body.position.x, end.y - p.body.position.y) - 4);
      }
    }
    this.players.forEach((p, i) => this.settleCrash(p, i));
    const lost = ({ body: { position: p } }: Mover) => p.x < -60 || p.x > WIDTH + 60 || p.y < -60 || p.y > HEIGHT + 60;
    this.players.forEach((p, i) => lost(p) && this.spawn(i, i));
    this.crates.forEach((c, i) => lost(c) && this.place(c, CRATES[i].x, CRATES[i].y));
  }

  private movePlayer(p: Player, index: number) {
    const t = settings.tunings[index];
    const m = p.motion;
    const { x, y } = p.body.position;
    const input = this.useGun(p, index, readIntent(index));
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
    const fallSpeed = Math.max(m.vy, p.landed);
    p.landed = 0;
    // Crates come to the player. Everything else holds the player up.
    const hanging = p.hook !== null && p.hook.body.isStatic;
    let jumped = false;
    if (hanging && (!ground || m.vy < 0)) stepSwing(m, input, t, STEP);
    else jumped = stepMotion(m, input, { ground, wall }, t, STEP);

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
    let { vx, vy } = m;
    p.swing = null;
    if (p.hook && hanging) {
      reel(p.hook, input, t, STEP);
      p.swing = holdRope(x, y, m, this.anchor(p.hook), p.hook.length, STEP);
      ({ vx, vy } = p.swing.move);
    } else if (p.hook) this.pullCrate(p.hook, x, y, t.reelSpeed);
    if (vy > 0) {
      for (const b of BLOCKS) {
        if (b.oneWay && !p.supported.has(b)) continue;
        if (!this.above(b, x) || feet > b.y + 1) continue;
        const room = Math.max(0, (b.y - feet) / (STEP / 1000));
        if (room >= vy) continue;
        p.landed = Math.max(p.landed, vy);
        vy = room;
      }
    }
    if (p.landed) this.crash(p, p.landed, t.landSpeed, t.crashDamage);
    Body.setVelocity(p.body, { x: vx / PER_SECOND, y: vy / PER_SECOND });
  }

  /** Aims, fires and lets go of the rope. Returns what is left of the input for moving. */
  private useGun(p: Player, index: number, input: Intent): Intent {
    const t = settings.tunings[index];
    const m = p.motion;
    p.flash = Math.max(0, p.flash - STEP);
    p.safe = Math.max(0, p.safe - STEP);

    const onRope = p.hook !== null;
    if (input.shootPressed && p.hook) this.letGo(p, t.releaseBoost);
    const fired = stepGun(p.gun, input, onRope, t, STEP);
    if (fired) {
      const angle = shotAngle(p.gun, m.facing, t);
      const { x, y } = p.body.position;
      const volley = ++this.volleys;
      for (const v of launch(angle, t)) {
        this.shots.push({ ...v, owner: index, volley, x, y: y - SHOULDER, lastX: x, lastY: y - SHOULDER, flown: 0 });
      }
      if (t.recoil) this.push(p, -Math.cos(angle) * t.recoil, -Math.sin(angle) * t.recoil);
    }
    if (!p.gun.aiming) return input;

    // While aiming, the direction keys point the gun instead of moving the player.
    if (input.move) m.facing = input.move > 0 ? 1 : -1;
    if (!m.grounded) m.fling = true;
    return { ...input, move: (input.move * t.aimWalk) / 100, jumpHeld: m.rising, jumpPressed: false, down: false, downPressed: false };
  }

  private push(p: Player, vx: number, vy: number) {
    p.motion.vx += vx;
    p.motion.vy += vy;
    p.motion.fling = true;
  }

  private letGo(p: Player, boost: number) {
    if (p.hook?.body.isStatic && !p.motion.grounded) {
      p.motion.vx *= 1 + boost / 100;
      p.motion.vy *= 1 + boost / 100;
    }
    p.hook = p.swing = null;
  }

  private anchor(h: Hook) {
    const turn = h.body.angle - h.angle;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return { x: h.body.position.x + h.x * cos - h.y * sin, y: h.body.position.y + h.x * sin + h.y * cos };
  }

  private pullCrate(h: Hook, x: number, y: number, speed: number) {
    const end = this.anchor(h);
    const far = Math.hypot(x - end.x, y - end.y);
    h.length = Math.max(Math.min(h.length, 60), h.length - (speed * STEP) / 1000);
    if (far <= h.length) return;
    const pull = Math.min((far - h.length) / (STEP / 1000), CRATE_PULL) / PER_SECOND;
    Body.setVelocity(h.body, { x: ((x - end.x) / far) * pull, y: ((y - end.y) / far) * pull });
  }

  private moveShots() {
    const solids = [...this.blocks, ...this.crates.map((c) => c.body)];
    this.shots = this.shots.filter((shot) => {
      const t = settings.tunings[shot.owner];
      const enemy = this.players[1 - shot.owner];
      shot.lastX = shot.x;
      shot.lastY = shot.y;
      shot.vy += (t.shotDrop * STEP) / 1000;
      // Look every few pixels, so that fast shots cannot skip over anything.
      const dx = (shot.vx * STEP) / 1000;
      const dy = (shot.vy * STEP) / 1000;
      const looks = Math.ceil(Math.hypot(dx, dy) / 4);
      for (let i = 0; i < looks; i++) {
        const next = { x: shot.x + dx / looks, y: shot.y + dy / looks };
        if (Query.point([enemy.body], next).length) {
          this.hit(shot, enemy);
          return false;
        }
        const body = Query.point(solids, next)[0];
        if (body) {
          this.attach(shot, body);
          return false;
        }
        Object.assign(shot, next);
      }
      shot.flown += Math.hypot(dx, dy);
      return shot.flown < t.range;
    });
  }

  private attach(shot: Shot, body: any) {
    const p = this.players[shot.owner];
    if (p.hook?.volley === shot.volley) return; // one rope, even with many bullets
    const length = Math.hypot(shot.x - p.body.position.x, shot.y - p.body.position.y);
    p.hook = {
      body, x: shot.x - body.position.x, y: shot.y - body.position.y, angle: body.angle,
      volley: shot.volley, length, pull: (length * settings.tunings[shot.owner].hookPull) / 100,
    };
  }

  private hit(shot: Shot, enemy: Player) {
    if (enemy.safe) return;
    const t = settings.tunings[shot.owner];
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    enemy.hook = enemy.swing = null;
    this.push(enemy, (shot.vx / speed) * t.knockback, (shot.vy / speed) * t.knockback - t.knockback * 0.3);
    this.hurt(1 - shot.owner, t.damage);
  }

  private hurt(index: number, damage: number) {
    const p = this.players[index];
    if (p.safe || damage <= 0) return;
    p.flash = 120;
    p.health -= damage;
    if (p.health > 0) return;
    this.wins[1 - index]++;
    this.onWins(this.wins);
    // Come back on the side away from the other player.
    this.spawn(index, this.players[1 - index].body.position.x < WIDTH / 2 ? 1 : 0);
    p.safe = SAFE_MS;
  }

  /** Called when two bodies first touch, while they still have the speed they met at. */
  private collide(a: any, b: any, normal: { x: number; y: number }) {
    const [one, two] = this.players;
    if ((a === one.body && b === two.body) || (a === two.body && b === one.body)) return this.ram(normal);
    for (const [p, other] of [[a, b], [b, a]]) {
      const index = this.players.findIndex((q) => q.body === p);
      if (index < 0) continue;
      const t = settings.tunings[index];
      // body.velocity is not per 1/60 s until the step is over. getVelocity always is.
      const from = Body.getVelocity(p);
      const to = Body.getVelocity(other);
      const vx = (from.x - to.x) * PER_SECOND;
      const vy = (from.y - to.y) * PER_SECOND;
      const speed = Math.abs(vx * normal.x + vy * normal.y);
      const onFeet = Math.abs(normal.y) > 0.7 && vy > 0 && p.position.y < other.position.y;
      this.crash(this.players[index], speed, onFeet ? t.landSpeed : t.crashSpeed, t.crashDamage);
    }
  }

  /** Each player is hurt by the speed the other one brought along. */
  private ram(normal: { x: number; y: number }) {
    const [one, two] = this.players;
    const towards = (two.body.position.x - one.body.position.x) * normal.x + (two.body.position.y - one.body.position.y) * normal.y < 0 ? -1 : 1;
    const speed = (p: Player, way: number) => {
      const v = Body.getVelocity(p.body);
      return (v.x * normal.x + v.y * normal.y) * way * PER_SECOND;
    };
    const own = [speed(one, towards), speed(two, -towards)];
    const closing = own[0] + own[1];
    const pushing = Math.max(0, own[0]) + Math.max(0, own[1]);
    if (closing <= 0 || !pushing) return;
    this.players.forEach((victim, i) => {
      const t = settings.tunings[1 - i];
      const share = Math.max(0, own[1 - i]) / pushing;
      if (!share) return;
      this.crash(victim, closing, t.ramSpeed, t.crashDamage * share);
      if (closing > t.ramSpeed) victim.motion.fling = true;
    });
  }

  private crash(p: Player, speed: number, limit: number, per100: number) {
    const damage = (Math.max(0, speed - limit) / 100) * per100;
    if (!p.crash || damage > p.crash.damage || (damage === p.crash.damage && speed > p.crash.speed)) p.crash = { speed, damage };
  }

  /** Applies the worst crash of this step, once the physics engine is done. */
  private settleCrash(p: Player, index: number) {
    const { crash } = p;
    p.crash = null;
    p.crashRest = Math.max(0, p.crashRest - STEP);
    if (!crash || crash.speed < REPORT_SPEED || p.crashRest || p.safe) return;
    if (crash.damage) p.crashRest = CRASH_REST_MS;
    this.onCrash({ player: index, ...crash });
    this.hurt(index, crash.damage);
  }

  private above(b: Block, x: number) {
    return x + PLAYER_W / 2 - 3 > b.x && x - PLAYER_W / 2 + 3 < b.x + b.w;
  }

  /** A jump-through platform only holds players who came from above and did not press down. */
  private updateOneWays(p: Player, feet: number) {
    let mask = SOLID | CRATE | (settings.bump ? PLAYER[0] | PLAYER[1] : 0);
    // A swing passes through them, so that it does not stop halfway.
    const swinging = p.hook?.body.isStatic && !p.motion.grounded;
    for (const b of oneWays) {
      if (p.dropping === b && feet > b.y + 16) p.dropping = null;
      const holds = p.dropping !== b && !swinging && (feet <= b.y + 1 || (p.supported.has(b) && feet < b.y + 12));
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
    this.overlay.clear();
    this.players.forEach((p, i) => {
      const x = mix(p.lastX, p.body.position.x);
      const y = mix(p.lastY, p.body.position.y);
      const squash = settings.squash ? p.squash : 0;
      const tall = 1 - squash;
      p.box.setPosition(x, y + PLAYER_H / 2).setScale(1 / tall, tall);
      p.eye.setPosition(x + p.motion.facing * 7, y + PLAYER_H / 2 - PLAYER_H * 0.76 * tall);
      p.box.setFillStyle(p.flash ? 0xffffff : COLORS[i]).setAlpha(p.safe ? 0.5 : 1);
      this.drawGun(p, i, x, y - SHOULDER);
      const g = this.overlay;
      g.fillStyle(0x120c16).fillRect(x - 20, y - PLAYER_H / 2 - 16, 40, 5);
      g.fillStyle(p.health > 30 ? 0xf4ecf2 : 0xff5a5a).fillRect(x - 20, y - PLAYER_H / 2 - 16, (40 * p.health) / HEALTH, 5);
      if (settings.trails) {
        this.trails.fillStyle(COLORS[i], 0.45);
        p.trail.forEach((d, n) => n % 4 || this.trails.fillCircle(d.x, d.y, 2.5));
      }
    });
  }

  private drawGun(p: Player, index: number, x: number, y: number) {
    const g = this.overlay;
    const t = settings.tunings[index];
    let angle = p.motion.facing === 1 ? 0 : Math.PI;
    if (p.hook) {
      const end = this.anchor(p.hook);
      angle = Math.atan2(end.y - y, end.x - x);
      g.lineStyle(3, 0xf4ecf2).lineBetween(x, y, end.x, end.y);
      g.fillStyle(COLORS[index]).fillRect(end.x - 5, end.y - 5, 10, 10);
    } else if (p.gun.aiming) {
      angle = shotAngle(p.gun, p.motion.facing, t);
      g.fillStyle(0xf4ecf2, p.gun.ammo && !p.gun.cooldown ? 0.9 : 0.3);
      // The same flight path the shot will take, one dot every 16 px.
      for (let far = GUN_LENGTH + 10; far < t.aimGuide; far += 16) {
        const s = far / t.shotSpeed;
        g.fillRect(x + Math.cos(angle) * far - 1.5, y + Math.sin(angle) * far + (t.shotDrop * s * s) / 2 - 1.5, 3, 3);
      }
    }
    g.lineStyle(8, 0xf4ecf2).lineBetween(x, y, x + Math.cos(angle) * GUN_LENGTH, y + Math.sin(angle) * GUN_LENGTH);
    for (const shot of this.shots) {
      if (shot.owner !== index) continue;
      g.lineStyle(1.5, 0xf4ecf2, 0.5).lineBetween(x, y, shot.x, shot.y);
      g.fillStyle(COLORS[index]).fillRect(shot.x - 4, shot.y - 4, 8, 8);
    }
    // Shots left, or how far the reload is
    const top = y + SHOULDER - PLAYER_H / 2 - 9;
    g.fillStyle(COLORS[index]);
    if (p.gun.reload) g.fillRect(x - 20, top, 40 * (1 - p.gun.reload / Math.max(t.reloadMs, 1)), 2);
    else g.fillRect(x - 20, top, (40 * p.gun.ammo) / t.magazine, 4);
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
