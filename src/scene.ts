import * as Phaser from 'phaser';
import { changeLength, hangGravity, launch, newGun, ropeTension, shotAngle, stepGun, stepSwing, type Gun } from './gun';
import { busy, charge, giveRest, land, MOVES, newFighter, parries, stepFighter, strikeBox, type Fighter, type Strike } from './fight';
import { Builder, NAMES, rectOfBuilt, type Turn } from './build';
import { readIntent } from './keyboard';
import { allCrates, built, crosses, fitPoint, HEIGHT, INSIDE, level, PLAYER_H, PLAYER_W, ropeTop, surfaces, WIDTH, type Block } from './level';
import { newMotion, stepMotion, type Intent, type Motion } from './movement';
import { settings } from './settings';

const STEP = 1000 / 120; // ms. Physics always advances in equal steps.
const PER_SECOND = 60; // Matter measures velocity in px per 1/60 s
const COLORS = [0xff9a3c, 0x45d0df];
const TRAIL_DOTS = 160;
const SHOULDER = 10; // px above the player's centre
const GUN_LENGTH = 26;
const TOP_SPEED = 2400; // px/s, fast enough and still safe from passing through walls
const ROPE_WARNING_MS = 700; // blinks this long before it lets go
const HIT_LIFT = 300; // px/s upward for a player who is hit while standing, or the floor would stop them at once
const PUFF_MS = 260; // the burst where a hit lands
const SHOUT_MS = 900; // combo names
const DIVE = 800; // px/s down during a dive kick
const BOUNCE = 560; // px/s up after a dive kick lands
const CHEER_MS = 1400; // between a goal and the next kickoff

// Collision categories. Each jump-through platform also gets its own, from bit 5 up.
const SOLID = 1;
const CRATE = 2;
const PLAYER = [4, 8];
const BALL = 16;

// Phaser's types leave out the bundled Matter library.
const { Body, Bodies, Query } = (Phaser.Physics.Matter as any).Matter;

interface Mover {
  body: any;
  lastX: number;
  lastY: number;
  lastAngle: number;
}

interface Crate extends Mover {
  home: { x: number; y: number }; // where it starts at every kickoff
  box: Phaser.GameObjects.Rectangle;
  rope: { tie: any; length: number } | null; // for hanging crates
}

interface Player extends Mover {
  box: Phaser.GameObjects.Rectangle;
  motion: Motion;
  eye: Phaser.GameObjects.Rectangle;
  supported: Set<Block>; // jump-through platforms currently holding the player up
  dropping: Block | null;
  squash: number; // above 0 is flat, below 0 is stretched
  trail: { x: number; y: number }[];
  jump: { fromY: number; peakY: number; ms: number } | null;
  gun: Gun;
  fight: Fighter;
  hook: Hook | null;
  pull: Velocity; // px/s² from every rope on this player
  dragged: boolean; // a rope to a wall or a player is pulling
  landed: number; // px/s of the last touchdown on a platform
}

interface Velocity { vx: number; vy: number }

/** A rope's far end, fixed to a point on a body so that it follows whatever it hit. */
interface Hook { length: number; age: number; body: any; x: number; y: number; angle: number; volley: number }

interface Shot extends Velocity { owner: number; volley: number; x: number; y: number; lastX: number; lastY: number; flown: number }

export interface JumpReport { player: number; height: number; ms: number }

export class Arena extends Phaser.Scene {
  players: Player[] = [];
  crates: Crate[] = [];
  onJump: (r: JumpReport) => void = () => {};
  onGoals: (goals: number[]) => void = () => {};
  goals = [0, 0];
  ball!: Mover;
  private disc!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Text;
  /** While someone has an object to place, the match stands still. */
  builder = new Builder(() => this.buildLevel());
  private labels: Phaser.GameObjects.Text[] = [];
  private ruler!: Phaser.GameObjects.Container;
  private sized = ''; // the level size that the canvas has now
  private cheer = 0; // ms until the next kickoff, 0 while playing
  shots: Shot[] = [];
  private puffs: { x: number; y: number; age: number; color: number; size: number }[] = [];
  private shouts: { text: Phaser.GameObjects.Text; ms: number }[] = [];
  private freeze = 0; // ms that everything stands still to make a hit land
  private volleys = 0;
  private overlay!: Phaser.GameObjects.Graphics;
  /** The designer draws its handles on this. */
  sketch!: Phaser.GameObjects.Graphics;
  editing = false; // everything stands still in the designer
  private blocks: any[] = [];
  private surfaces: Block[] = [];
  private oneWays: Block[] = [];
  private scenery!: Phaser.GameObjects.Graphics;
  private trails!: Phaser.GameObjects.Graphics;
  private behind = 0;

  create() {
    this.ruler = this.add.container().setDepth(-3);
    this.scenery = this.add.graphics().setDepth(-2);
    this.trails = this.add.graphics();
    this.buildLevel();

    level.spawns.forEach((s, i) => {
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
        gun: newGun(settings.tunings[i]), fight: newFighter(), hook: null, pull: { vx: 0, vy: 0 }, dragged: false, landed: 0,
      });
    });
    this.overlay = this.add.graphics();
    this.disc = this.add.graphics();
    this.makeBall();
    this.banner = this.add.text(WIDTH / 2, 62, '', { fontSize: '40px', fontStyle: 'bold', color: '#f4ecf2' }).setOrigin(0.5).setResolution(2);
    this.sketch = this.add.graphics();
    this.shouts = COLORS.map((_, i) => ({
      text: this.add.text(0, 0, '', { fontSize: '24px', fontStyle: 'bold', align: 'center', color: i ? '#45d0df' : '#ff9a3c', stroke: '#241a2b', strokeThickness: 6 }).setOrigin(0.5, 1).setResolution(2),
      ms: 0,
    }));
    this.labels = COLORS.map((_, i) =>
      this.add.text(i ? WIDTH - 40 : 40, 34, '', { fontSize: '18px', color: i ? '#45d0df' : '#ff9a3c', align: i ? 'right' : 'left', lineSpacing: 4, backgroundColor: '#241a2b', padding: { x: 8, y: 6 } })
        .setOrigin(i, 0).setResolution(2).setVisible(false),
    );
    this.reset();
  }

  /** Call this after the level changed. It also restarts the match. */
  rebuild() {
    this.reset();
  }

  private oneWayBit(b: Block) {
    return 1 << (5 + this.oneWays.indexOf(b));
  }

  private buildLevel() {
    for (const body of [...this.blocks, ...this.crates.map((c) => c.body)]) this.matter.world.remove(body);
    for (const c of this.crates) {
      c.box.destroy();
      if (c.rope) this.matter.world.remove(c.rope.tie);
    }
    this.surfaces = surfaces();
    this.oneWays = this.surfaces.filter((b) => b.oneWay);

    this.scenery.clear();
    this.drawGoals(this.scenery);
    this.blocks = this.surfaces.map((b) => {
      this.scenery.fillStyle(b.oneWay ? 0x9a86a8 : 0x5d4a66).fillRect(b.x, b.y, b.w, b.h);
      return this.matter.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, {
        isStatic: true,
        friction: 0.6,
        collisionFilter: { category: b.oneWay ? this.oneWayBit(b) : SOLID, mask: -1, group: 0 },
      });
    });
    // Objects that players placed have their owner's colour around them, because a red X can remove them.
    for (const b of built) {
      const r = rectOfBuilt(b);
      if (b.block) this.scenery.lineStyle(2, COLORS[b.owner], 0.8).strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    }
    this.crates = allCrates().map((c) => {
      const body = this.matter.add.rectangle(c.x, c.y, c.size, c.size, {
        density: 0.00015, friction: 0.35, restitution: 0.05,
        collisionFilter: { category: CRATE, mask: -1, group: 0 },
      });
      const box = this.add.rectangle(c.x, c.y, c.size, c.size, 0xa9835a).setStrokeStyle(3, COLORS[built.find((b) => b.crate === c)?.owner ?? -1] ?? 0x7d5d3c);
      box.setDepth(-1); // behind the players, also when it was added later
      let rope = null;
      if (c.hangs) {
        const top = ropeTop(c);
        const length = Math.max(1, c.y - c.size / 2 - top);
        const tie = this.matter.add.worldConstraint(body as any, length, 0.9, { pointA: { x: c.x, y: top }, pointB: { x: 0, y: -c.size / 2 } });
        rope = { tie, length };
      }
      return { body, box, rope, home: { x: c.x, y: c.y }, lastX: c.x, lastY: c.y, lastAngle: 0 };
    });
  }

  reset() {
    this.goals = [0, 0];
    this.builder.clear();
    if (this.sized !== level.size) this.resize();
    this.sized = level.size;
    this.buildLevel();
    this.kickoff();
    if (settings.building && !this.editing) this.builder.start();
  }

  private kickoff() {
    this.cheer = 0;
    this.showScore();
    this.players.forEach((_, i) => this.spawn(i));
    const spot = this.ballStart();
    this.place(this.ball, spot.x, spot.y);
    Body.setAngularVelocity(this.ball.body, 0);
    this.shots = [];
    this.puffs = [];
    this.freeze = 0;
    for (const q of this.shouts) q.ms = 0;
    this.crates.forEach((c) => {
      this.place(c, c.home.x, c.home.y);
      Body.setAngle(c.body, 0);
      Body.setAngularVelocity(c.body, 0);
      c.lastAngle = 0;
    });
  }

  private ballStart() {
    const { size } = settings.ball;
    return fitPoint(level.ball, size, size);
  }

  private showScore() {
    this.onGoals(this.goals);
    this.banner.setText(`${this.goals[0]} : ${this.goals[1]}`).setColor('#f4ecf2');
  }

  /** Also runs when the size slider moves, because a body cannot change its radius cleanly. */
  private makeBall() {
    const { x, y } = this.ball ? this.ball.body.position : level.ball;
    if (this.ball) this.matter.world.remove(this.ball.body);
    const body = this.matter.add.circle(x, y, settings.ball.size / 2, {
      frictionStatic: 0, collisionFilter: { category: BALL, mask: -1, group: 0 },
    }) as any;
    body.ignoreGravity = true; // it has its own gravity slider
    for (const p of this.players) if (this.ball && p.hook?.body === this.ball.body) p.hook = null;
    this.ball = { body, lastX: x, lastY: y, lastAngle: 0 };
  }

  private place(m: Mover, x: number, y: number) {
    Body.setPosition(m.body, { x, y });
    Body.setVelocity(m.body, { x: 0, y: 0 });
    m.lastX = x;
    m.lastY = y;
  }

  private spawn(index: number) {
    const p = this.players[index];
    this.place(p, level.spawns[index].x, level.spawns[index].y);
    p.motion = newMotion(index ? -1 : 1);
    p.gun = newGun(settings.tunings[index]);
    p.fight = newFighter();
    p.supported.clear();
    p.dropping = p.jump = p.hook = null;
    p.trail = [];
    p.landed = 0;
  }

  update(_time: number, delta: number) {
    for (const s of this.shouts) {
      s.ms = this.editing ? 0 : Math.max(0, s.ms - delta);
      s.text.setAlpha(Math.min(1, s.ms / 250));
    }
    // After a hiccup, or a hidden tab, skip time instead of racing to catch up.
    if (this.editing) {
      this.behind = 0;
      return this.draw(1);
    }
    this.behind += Math.min(delta, 100);
    while (this.behind >= STEP) {
      this.behind -= STEP;
      this.step();
    }
    this.draw(this.behind / STEP);
  }

  private step() {
    if (this.builder.busy) {
      this.players.forEach((_, i) => this.builder.step(i, readIntent(i), STEP));
      return;
    }
    if (this.freeze > 0) {
      this.freeze -= STEP;
      return;
    }
    for (const m of [...this.players, ...this.crates, this.ball]) {
      m.lastX = m.body.position.x;
      m.lastY = m.body.position.y;
      m.lastAngle = m.body.angle;
    }
    this.moveBall();
    this.pullRopes();
    this.slackRopes();
    this.players.forEach((p, i) => this.movePlayer(p, i));
    this.players.forEach((p, i) => this.landStrike(p, i));
    this.moveShots();
    this.puffs = this.puffs.filter((q) => (q.age += STEP) < PUFF_MS);
    this.matter.world.step(STEP);
    for (const p of this.players) {
      // Read back what the collisions did, such as a bumped head or a heavy crate.
      p.motion.vx = p.body.velocity.x * PER_SECOND;
      p.motion.vy = p.body.velocity.y * PER_SECOND;
      if (p.landed) p.motion.vy = 0; // it stopped exactly on the platform
    }
    const lost = ({ body: { position: p } }: Mover) => p.x < -60 || p.x > WIDTH + 60 || p.y < -60 || p.y > HEIGHT + 60;
    this.players.forEach((p, i) => lost(p) && this.spawn(i));
    this.crates.forEach((c) => lost(c) && this.place(c, c.home.x, c.home.y));
    if (lost(this.ball)) this.place(this.ball, this.ballStart().x, this.ballStart().y);
    this.checkGoal();
  }

  private moveBall() {
    const b = settings.ball;
    if (Math.abs(this.ball.body.circleRadius - b.size / 2) > 0.5) this.makeBall();
    const { body } = this.ball;
    const mass = (this.players[0].body.mass * b.weight) / 100;
    if (Math.abs(body.mass - mass) > 1e-6) Body.setMass(body, mass);
    body.restitution = b.bounce / 100;
    body.friction = b.roll / 100;
    body.frictionAir = b.airDrag / 100 / PER_SECOND;
    this.accelerate(body, 0, b.gravity);
    const speed = body.speed * PER_SECOND;
    if (speed > b.topSpeed) {
      const k = b.topSpeed / speed;
      Body.setVelocity(body, { x: body.velocity.x * k, y: body.velocity.y * k });
    }
    // Like players, the ball passes up through thin platforms. A rope also drags it down through them.
    const low = body.position.y + b.size / 2;
    const roped = this.players.some((p) => p.hook?.body === body);
    let mask = SOLID | CRATE | PLAYER[0] | PLAYER[1];
    for (const o of this.oneWays) if (!roped && low <= o.y + (body.velocity.y >= 0 ? 8 : 1)) mask |= this.oneWayBit(o);
    body.collisionFilter.mask = mask;
  }

  /** Adds px/s² to a body that Matter moves by itself. */
  private accelerate(body: any, x: number, y: number) {
    body.force.x += (body.mass * x) / 1e6;
    body.force.y += (body.mass * y) / 1e6;
  }

  /** Every stretched rope pulls its two ends together. */
  private pullRopes() {
    for (const p of this.players) {
      p.pull = { vx: 0, vy: 0 };
      p.dragged = false;
    }
    for (const [i, p] of this.players.entries()) {
      if (!p.hook) continue;
      const end = this.anchor(p.hook);
      const dx = end.x - p.body.position.x;
      const dy = end.y - p.body.position.y;
      const far = Math.hypot(dx, dy) || 1;
      const other = p.hook.body;
      const apart = (((other.velocity.x - p.body.velocity.x) * dx + (other.velocity.y - p.body.velocity.y) * dy) / far) * PER_SECOND;
      const tension = ropeTension(far, p.hook.length, apart, settings.tunings[i]);
      if (!tension) continue;
      const x = (dx / far) * tension;
      const y = (dy / far) * tension;
      // Light things come to the player and hardly pull back.
      const heavy = this.holds(other) ? 1 : Math.min(1, other.mass / p.body.mass);
      p.pull.vx += x * heavy;
      p.pull.vy += y * heavy;
      const enemy = this.players.find((q) => q.body === other);
      if (enemy) {
        enemy.pull.vx -= x;
        enemy.pull.vy -= y;
        enemy.dragged = true;
      } else if (!other.isStatic) this.accelerate(other, -x, -y);
      if (enemy || this.holds(other)) p.dragged = true;
    }
  }

  /** Matter's constraint is a stiff rod. Shortening it while it is slack makes it a rope. */
  private slackRopes() {
    for (const { body, rope } of this.crates) {
      if (!rope) continue;
      const end = this.knot(body, body.position.x, body.position.y, body.angle);
      const far = Math.hypot(end.x - rope.tie.pointA.x, end.y - rope.tie.pointA.y);
      rope.tie.length = Math.max(0.01, Math.min(rope.length, far));
    }
  }

  /** Where the rope is tied to a hanging crate: the middle of its top side. */
  private knot(body: any, x: number, y: number, angle: number) {
    const half = Math.sqrt(body.area) / 2;
    return { x: x + Math.sin(angle) * half, y: y - Math.cos(angle) * half };
  }

  /** Things that hold a player up. A hanging crate does, because its own rope carries the load. */
  private holds(body: any): boolean {
    return body.isStatic || this.crates.some((c) => c.body === body && c.rope !== null);
  }

  /** Each goal area, with the extra room from its slider. */
  private noRopeZones() {
    const d = settings.ball.noRope;
    return level.goals.map((g) => ({ x: g.x - d, y: g.y - d, w: g.w + 2 * d, h: g.h + 2 * d }));
  }

  private inGoal(p: Player): boolean {
    const { x, y } = p.body.position;
    return this.noRopeZones().some(
      (g) => x + PLAYER_W / 2 > g.x && x - PLAYER_W / 2 < g.x + g.w && y + PLAYER_H / 2 > g.y && y - PLAYER_H / 2 < g.y + g.h,
    );
  }

  private checkGoal() {
    if (this.cheer) {
      this.cheer = Math.max(0, this.cheer - STEP);
      if (this.cheer) return;
      this.kickoff();
      const [orange, blue] = this.goals;
      const due = (orange + blue) % settings.build.placeEvery === 0;
      if (settings.building && due && orange !== blue) this.builder.catchUp(orange < blue ? 0 : 1);
      return;
    }
    const { x, y } = this.ball.body.position;
    const side = level.goals.findIndex((g) => x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h);
    if (side < 0) return;
    const scorer = 1 - side;
    this.goals[scorer]++;
    this.showScore();
    this.banner.setText(scorer ? 'Blue scores!' : 'Orange scores!').setColor(scorer ? '#45d0df' : '#ff9a3c');
    this.cheer = CHEER_MS;
  }

  private movePlayer(p: Player, index: number) {
    const t = settings.tunings[index];
    const m = p.motion;
    const { x, y } = p.body.position;
    const input = this.useGun(p, index, this.fight(p, index, readIntent(index)));
    const feet = y + PLAYER_H / 2;

    if (input.downPressed && m.grounded) p.dropping = [...p.supported].find((b) => this.above(b, x)) ?? null;
    this.updateOneWays(p, feet);

    // Thin probes just outside the body see what the player stands on or leans against.
    const solids = [...this.blocks, ...this.crates.map((c) => c.body), this.ball.body, this.players[1 - index].body].filter(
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
    const held = p.hook !== null && this.holds(p.hook.body);
    const lifted = p.pull.vy < -hangGravity(t);
    let jumped = false;
    if (held && (!ground || m.vy < 0 || lifted)) stepSwing(m, input, t, STEP);
    else jumped = stepMotion(m, input, { ground, wall }, t, STEP, p.dragged ? { grip: t.ropeGrip / 100, gravity: t.ropeGravity } : undefined);
    if (p.hook && held) p.hook.length = changeLength(p.hook.length, input, t, STEP);
    m.vx += (p.pull.vx * STEP) / 1000;
    m.vy += (p.pull.vy * STEP) / 1000;
    if (p.dragged && !m.grounded) m.fling = true;
    const speed = Math.hypot(m.vx, m.vy);
    if (speed > TOP_SPEED) {
      m.vx *= TOP_SPEED / speed;
      m.vy *= TOP_SPEED / speed;
    }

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
    let { vy } = m;
    if (vy > 0) {
      for (const b of this.surfaces) {
        if (b.oneWay && !p.supported.has(b)) continue;
        if (!this.above(b, x) || feet > b.y + 1) continue;
        const room = Math.max(0, (b.y - feet) / (STEP / 1000));
        if (room >= vy) continue;
        p.landed = Math.max(p.landed, vy);
        vy = room;
      }
    }
    Body.setVelocity(p.body, { x: m.vx / PER_SECOND, y: vy / PER_SECOND });
  }

  /** Aims, fires and lets go of the rope. Returns what is left of the input for moving. */
  private useGun(p: Player, index: number, input: Intent): Intent {
    const t = settings.tunings[index];
    const m = p.motion;
    if (p.hook) {
      p.hook.age += STEP;
      if (t.ropeLife && p.hook.age >= t.ropeLife * 1000) this.letGo(p, 0);
    }
    if (this.inGoal(p)) {
      // No dragging the ball in from behind: the goal areas are free of ropes and shots.
      if (p.hook) this.letGo(p, 0);
      p.gun.aiming = false;
      return input;
    }
    // The same for a rope that reaches through a goal, for example from on top of the crossbar.
    if (p.hook?.body === this.ball.body && level.goals.some((g) => crosses(g, p.body.position, this.ball.body.position))) this.letGo(p, 0);
    const onRope = p.hook !== null;
    if (input.shootPressed && p.hook) this.letGo(p, t.releaseBoost);
    const fired = stepGun(p.gun, input, onRope, t, STEP);
    if (fired) {
      const angle = this.aim(p, index);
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

  /** The angle a shot would take, bent to the target nearest to the player's own aim. */
  private aim(p: Player, index: number): number {
    const t = settings.tunings[index];
    const own = shotAngle(p.gun, p.motion.facing, t);
    const from = { x: p.body.position.x, y: p.body.position.y - SHOULDER };
    let best = own;
    let nearest = (t.aimAssist * Math.PI) / 180;
    if (!nearest) return best;
    for (const body of [this.ball.body, this.players[1 - index].body, ...this.crates.map((c) => c.body)]) {
      const { x, y } = body.position;
      const far = Math.hypot(x - from.x, y - from.y);
      if (far > t.range) continue;
      // Aim at where it will be when the hook arrives, and a little higher to make up for the drop.
      const s = far / t.shotSpeed;
      const dx = x + body.velocity.x * PER_SECOND * s - from.x;
      const dy = y + body.velocity.y * PER_SECOND * s - (t.shotDrop * s * s) / 2 - from.y;
      const angle = Math.atan2(dy, dx);
      const off = Math.abs(Math.atan2(Math.sin(angle - own), Math.cos(angle - own)));
      if (off >= nearest || this.surfaces.some((b) => !b.oneWay && crosses(b, from, body.position))) continue;
      nearest = off;
      best = angle;
    }
    return best;
  }

  private push(p: Player, vx: number, vy: number) {
    p.motion.vx += vx;
    p.motion.vy += vy;
    p.motion.fling = true;
  }

  /** Kicks, headers and blocks. Returns what is left of the input for the gun and for moving. */
  private fight(p: Player, index: number, input: Intent): Intent {
    const t = settings.tunings[index];
    const m = p.motion;
    const f = p.fight;
    const stunned = f.stun > 0;
    // The button pressed last counts.
    if (input.kickPressed || input.headerPressed) p.gun.aiming = false;
    else if (input.shootPressed) f.charging = false;
    const strike = stepFighter(f, input, m.grounded, t, STEP);
    if (stunned) {
      p.gun.aiming = false;
      if (!m.grounded) m.fling = true;
      return {
        move: 0, jumpHeld: false, jumpPressed: false, down: false, downPressed: false, shootHeld: false, shootPressed: false,
        kickHeld: false, kickPressed: false, headerHeld: false, headerPressed: false,
      };
    }
    if (strike?.move === 'diveKick') {
      m.vy = Math.max(m.vy, DIVE);
      m.rising = false;
    } else if (strike?.move === 'header') {
      m.vx = m.facing * Math.max(Math.abs(m.vx), 420); // a short lunge
    }
    if (!busy(f)) return input;
    // Up and down choose the kick now, so they do not jump or drop.
    if (input.move) m.facing = input.move > 0 ? 1 : -1;
    const walk = f.guard ? 0.25 : t.kickWalk / 100;
    return { ...input, move: input.move * walk, jumpHeld: m.rising, jumpPressed: false, down: false, downPressed: false };
  }

  /** Hits everything in front of a player who is in the middle of a kick or header, once each. */
  private landStrike(p: Player, index: number) {
    const f = p.fight;
    const s = f.strike;
    if (!s || this.cheer) return;
    const t = settings.tunings[index];
    const enemy = this.players[1 - index];
    const from = p.body.position;
    const box = strikeBox(s, p.motion.facing, from.x, from.y, t);
    for (const { body } of [enemy, this.ball, ...this.crates]) {
      const { min, max } = body.bounds;
      if (s.hit.has(body) || max.x < box.x || min.x > box.x + box.w || max.y < box.y || min.y > box.y + box.h) continue;
      if (this.surfaces.some((b) => !b.oneWay && crosses(b, from, body.position))) continue;
      s.hit.add(body);
      if (body === enemy.body) {
        if (enemy.fight.rest) continue;
        if (enemy.fight.guard && s.move !== 'sweep') {
          this.blocked(p, enemy, index, s);
          continue;
        }
      }
      this.strike(p, enemy, index, s, body);
      if (!f.strike) return; // it was parried
    }
  }

  private strike(p: Player, enemy: Player, index: number, s: Strike, body: any) {
    const t = settings.tunings[index];
    const onPlayer = body === enemy.body;
    const hit = land(p.fight, s, body, p.motion.facing, onPlayer, t);
    const { x, y } = body.position;
    const run = onPlayer ? 0 : p.motion.vx * 0.3; // a run-up helps
    if (onPlayer) {
      const standing = enemy.motion.grounded;
      this.launch(body, hit.vx, standing ? Math.min(hit.vy, -HIT_LIFT) : hit.vy);
      enemy.fight.stun = Math.max(enemy.fight.stun, hit.stun);
      if (hit.last) giveRest(enemy.fight);
      this.letGo(enemy, 0);
    } else {
      this.launch(body, hit.vx + run, hit.vy);
      if (enemy.hook?.body === body) this.letGo(enemy, 0);
      if (p.hook?.body === body) this.letGo(p, 0); // or the rope would pull it straight back
    }
    // A dive kick bounces off what it hits, which sets up the next move.
    if (s.move === 'diveKick') {
      p.motion.vy = -BOUNCE;
      p.motion.grounded = false;
      p.landed = 0;
      Body.setVelocity(p.body, { x: p.body.velocity.x, y: -BOUNCE / PER_SECOND });
    }
    const weight = Math.max(s.charge, hit.combo ? 0.8 : 0.2);
    this.puffs.push({ x: (x + p.body.position.x) / 2, y, age: 0, color: COLORS[index], size: 26 + 44 * weight });
    if (onPlayer || weight > 0.6) this.freeze = 25 + 55 * weight;
    if (weight > 0.6) this.cameras.main.shake(90, 0.004 * weight);
    if (hit.combo || hit.hits > 1) this.shout(index, x, y - 50, `${hit.combo}${hit.combo ? '\n' : ''}${hit.hits > 1 ? `${hit.hits} hits` : ''}`);
  }

  private blocked(p: Player, enemy: Player, index: number, s: Strike) {
    const way = p.motion.facing;
    const { x, y } = enemy.body.position;
    this.puffs.push({ x: (x + p.body.position.x) / 2, y, age: 0, color: 0xffffff, size: 30 });
    if (parries(enemy.fight)) {
      p.fight.stun = settings.tunings[1 - index].stunMs * 1.6;
      p.fight.strike = null;
      p.fight.chain = null;
      this.launch(p.body, -way * 350, -HIT_LIFT);
      this.letGo(p, 0);
      this.freeze = 70;
      this.shout(1 - index, x, y - 50, 'Parry!');
      return;
    }
    const power = settings.tunings[index].kickPower * (0.4 + 0.6 * s.charge) * (settings.tunings[1 - index].guardPush / 100);
    this.launch(enemy.body, way * power, enemy.motion.grounded ? -150 : enemy.motion.vy);
  }

  /** Sends something off at this speed, whatever it was doing before. */
  private launch(body: any, vx: number, vy: number) {
    // Nothing may get fast enough to pass through a wall.
    const slow = Math.min(1, TOP_SPEED / (Math.hypot(vx, vy) || 1));
    const p = this.players.find((q) => q.body === body);
    if (p) {
      Object.assign(p.motion, { vx: vx * slow, vy: vy * slow, fling: true, rising: false, grounded: p.motion.grounded && vy >= 0 });
      p.landed = 0;
    }
    Body.setVelocity(body, { x: (vx * slow) / PER_SECOND, y: (vy * slow) / PER_SECOND });
  }

  private shout(index: number, x: number, y: number, text: string) {
    const s = this.shouts[index];
    s.ms = SHOUT_MS;
    const k = WIDTH / 1280;
    s.text.setText(text).setScale(k).setPosition(Phaser.Math.Clamp(x, 110 * k, WIDTH - 110 * k), Math.max(70 * k, y));
  }

  private letGo(p: Player, boost: number) {
    if (p.hook && this.holds(p.hook.body) && !p.motion.grounded) {
      p.motion.vx *= 1 + boost / 100;
      p.motion.vy *= 1 + boost / 100;
    }
    p.hook = null;
  }

  private anchor(h: Hook) {
    const turn = h.body.angle - h.angle;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return { x: h.body.position.x + h.x * cos - h.y * sin, y: h.body.position.y + h.x * sin + h.y * cos };
  }

  private moveShots() {
    // Hooks fly through jump-through platforms.
    const walls = this.blocks.filter((b) => b.collisionFilter.category === SOLID);
    const solids = [...walls, ...this.crates.map((c) => c.body)];
    const ball = this.ball.body;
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
        const { x, y } = enemy.body.position;
        const hitEnemy = Math.abs(next.x - x) < PLAYER_W / 2 + t.hookSize && Math.abs(next.y - y) < PLAYER_H / 2 + t.hookSize;
        const hitBall = Math.hypot(next.x - ball.position.x, next.y - ball.position.y) < ball.circleRadius + t.hookSize;
        if (hitEnemy || hitBall) {
          if (hitEnemy && t.knockback) this.push(enemy, (shot.vx / t.shotSpeed) * t.knockback, (shot.vy / t.shotSpeed) * t.knockback);
          // Hold the middle, so that the rope does not hang in the air beside it.
          const body = hitBall ? ball : enemy.body;
          this.attach({ ...shot, ...{ x: body.position.x, y: body.position.y } }, body);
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
    p.hook = {
      body, x: shot.x - body.position.x, y: shot.y - body.position.y, angle: body.angle,
      volley: shot.volley, age: 0, length: settings.tunings[shot.owner].ropeLength,
    };
  }

  private above(b: Block, x: number) {
    return x + PLAYER_W / 2 - 3 > b.x && x - PLAYER_W / 2 + 3 < b.x + b.w;
  }

  /** A jump-through platform only holds players who came from above and did not press down. */
  private updateOneWays(p: Player, feet: number) {
    let mask = SOLID | CRATE | BALL | (settings.bump ? PLAYER[0] | PLAYER[1] : 0);
    // A swing passes through them, so that it does not stop halfway.
    const swinging = p.hook && this.holds(p.hook.body) && !p.motion.grounded;
    for (const b of this.oneWays) {
      if (p.dropping === b && feet > b.y + 16) p.dropping = null;
      const holds = p.dropping !== b && !swinging && (feet <= b.y + 1 || (p.supported.has(b) && feet < b.y + 12));
      if (holds) {
        p.supported.add(b);
        mask |= this.oneWayBit(b);
      } else p.supported.delete(b);
    }
    p.body.collisionFilter.mask = mask;
  }

  private draw(part: number) {
    const mix = (a: number, b: number) => a + (b - a) * part;
    this.trails.clear();
    this.overlay.clear();
    if (settings.ball.noRope) {
      this.overlay.lineStyle(2, 0xf4ecf2, 0.3);
      for (const z of this.noRopeZones()) this.overlay.strokeRect(z.x, z.y, z.w, z.h);
    }
    for (const c of this.crates) {
      const x = mix(c.lastX, c.body.position.x);
      const y = mix(c.lastY, c.body.position.y);
      c.box.setPosition(x, y);
      c.box.rotation = mix(c.lastAngle, c.body.angle);
      if (!c.rope) continue;
      const end = this.knot(c.body, x, y, c.box.rotation);
      this.overlay.lineStyle(3, 0xc9a06f).lineBetween(c.rope.tie.pointA.x, c.rope.tie.pointA.y, end.x, end.y);
    }
    this.disc.clear();
    const bx = mix(this.ball.lastX, this.ball.body.position.x);
    const by = mix(this.ball.lastY, this.ball.body.position.y);
    const turn = mix(this.ball.lastAngle, this.ball.body.angle);
    const radius = settings.ball.size / 2;
    this.disc.fillStyle(0xf4ecf2).fillCircle(bx, by, radius);
    this.disc.lineStyle(4, 0x241a2b).lineBetween(
      bx - Math.cos(turn) * radius * 0.7, by - Math.sin(turn) * radius * 0.7,
      bx + Math.cos(turn) * radius * 0.7, by + Math.sin(turn) * radius * 0.7,
    );
    this.players.forEach((p, i) => {
      const x = mix(p.lastX, p.body.position.x);
      const y = mix(p.lastY, p.body.position.y);
      const squash = settings.squash ? p.squash : 0;
      const tall = 1 - squash;
      p.box.setPosition(x, y + PLAYER_H / 2).setScale(1 / tall, tall);
      p.eye.setPosition(x + p.motion.facing * 7, y + PLAYER_H / 2 - PLAYER_H * 0.76 * tall);
      this.drawGun(p, i, x, y - SHOULDER);
      this.drawFight(p, i, x, y);
      if (settings.trails) {
        this.trails.fillStyle(COLORS[i], 0.45);
        p.trail.forEach((d, n) => n % 4 || this.trails.fillCircle(d.x, d.y, 2.5));
      }
    });
    for (const q of this.puffs) {
      const done = q.age / PUFF_MS;
      const wide = q.size * (1 - (1 - done) ** 3); // bursts out, then slows down
      this.overlay.fillStyle(q.color, 0.25 * (1 - done)).fillCircle(q.x, q.y, wide);
      this.overlay.lineStyle(6 * (1 - done) + 1, q.color, 1 - done).strokeCircle(q.x, q.y, wide);
    }
    this.drawBuild();
  }

  /** What both players are placing. */
  private drawBuild() {
    const g = this.overlay;
    this.builder.turns.forEach((turn, i) => {
      const label = this.labels[i].setVisible(turn !== null);
      if (!turn) return;
      const [piece] = turn.pieces;
      const count = turn.total > 1 ? ` (${turn.total - turn.pieces.length + 1} of ${turn.total})` : '';
      const keys = i ? 'Arrow keys move, M places' : 'A D W S move, 2 places';
      label.setText(`${NAMES[piece.kind]}${count}\n${turn.why || (piece.kind === 'x' ? keys.replace('places', 'removes') : keys)}`);
      if (piece.kind === 'x') return this.drawX(turn);
      const shake = turn.nudge ? Math.sin(turn.nudge / 12) * 4 : 0;
      this.builder.ghosts(turn).forEach((r, n) => {
        const color = turn.why ? 0xff5a5a : COLORS[i];
        g.fillStyle(color, n ? 0.25 : 0.6).fillRect(r.x + shake, r.y, r.w, r.h);
        g.lineStyle(2, color, n ? 0.6 : 1).strokeRect(r.x + shake, r.y, r.w, r.h);
        if (piece.kind === 'hanging') g.lineStyle(2, color, 0.6).lineBetween(r.x + r.w / 2, ropeTop({ x: r.x + r.w / 2, y: r.y + r.h / 2, size: r.h }), r.x + r.w / 2, r.y);
      });
    });
  }

  private drawX(turn: Turn) {
    const g = this.overlay;
    const gone = built.filter((b) => b === turn.target || (this.builder.mirror && b.pair === turn.target?.pair));
    for (const b of gone) {
      const r = rectOfBuilt(b);
      g.fillStyle(0xff3b3b, 0.4).fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
      g.lineStyle(3, 0xff3b3b).strokeRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
    }
    const { x, y } = turn.at;
    g.lineStyle(9, 0xff3b3b).lineBetween(x - 18, y - 18, x + 18, y + 18).lineBetween(x + 18, y - 18, x - 18, y + 18);
  }

  private drawFight(p: Player, index: number, x: number, y: number) {
    const g = this.overlay;
    const f = p.fight;
    const { facing } = p.motion;
    const now = this.time.now;
    p.box.setAlpha(f.rest && Math.floor(now / 70) % 2 ? 0.45 : 1);
    const foot = (angle: number, length: number, size: number, color = 0xf4ecf2) => {
      const end = { x: x + Math.cos(angle) * length * facing, y: y + 14 - Math.sin(angle) * length };
      g.lineStyle(9, COLORS[index]).lineBetween(x, y + 14, end.x, end.y);
      g.fillStyle(color).fillCircle(end.x, end.y, size);
    };
    if (f.strike) {
      const { move, ms } = f.strike;
      const out = Math.sin(Math.min(1, ms / 60) * (Math.PI / 2));
      const angle = (MOVES[move].angle * Math.PI) / 180;
      if (move === 'header' || move === 'highHeader' || move === 'downHeader') {
        const far = 16 + 18 * out;
        g.fillStyle(COLORS[index]).fillCircle(x + Math.cos(angle) * far * facing, y - 18 - Math.sin(angle) * far, 15);
      } else foot(angle, 20 + 30 * out, 8);
    } else if (f.charging) {
      // The leg swings back, and the foot turns white at full power.
      const c = charge(f, settings.tunings[index]);
      foot(Math.PI + 0.5 - 0.5 * c, 22 + 8 * c, 5 + 7 * c, c < 1 ? COLORS[index] : 0xffffff);
    }
    if (f.guard) g.lineStyle(parries(f) ? 6 : 3, 0xf4ecf2, parries(f) ? 1 : 0.6).strokeCircle(x, y, 38);
    if (f.stun) {
      g.fillStyle(0xffe27a);
      for (let i = 0; i < 3; i++) g.fillCircle(x + Math.cos(now / 110 + i * 2.1) * 20, y - 40 + Math.sin(now / 110 + i * 2.1) * 5, 3.5);
    }
  }

  private drawGun(p: Player, index: number, x: number, y: number) {
    const g = this.overlay;
    const t = settings.tunings[index];
    let angle = p.motion.facing === 1 ? 0 : Math.PI;
    const { gun } = p;
    if (p.hook) {
      const end = this.anchor(p.hook);
      angle = Math.atan2(end.y - y, end.x - x);
      const left = t.ropeLife ? t.ropeLife * 1000 - p.hook.age : Infinity;
      const blink = left < ROPE_WARNING_MS && Math.floor(left / 90) % 2 === 0;
      g.lineStyle(3, blink ? 0xff5a5a : 0xf4ecf2).lineBetween(x, y, end.x, end.y);
      g.fillStyle(COLORS[index]).fillRect(end.x - 5, end.y - 5, 10, 10);
    }
    if (gun.aiming) {
      // The player's own aim. That auto aim may bend the shot stays hidden.
      angle = shotAngle(gun, p.motion.facing, t);
      g.fillStyle(0xf4ecf2, !gun.reload && !gun.cooldown ? 0.9 : 0.3);
      for (let far = GUN_LENGTH + 10; far < t.aimGuide; far += 16) {
        const s = far / t.shotSpeed;
        g.fillRect(x + Math.cos(angle) * far - 1.5, y + Math.sin(angle) * far + (t.shotDrop * s * s) / 2 - 1.5, 3, 3);
      }
    }
    g.lineStyle(8, 0xf4ecf2, this.inGoal(p) ? 0.25 : 1).lineBetween(x, y, x + Math.cos(angle) * GUN_LENGTH, y + Math.sin(angle) * GUN_LENGTH);
    for (const shot of this.shots) {
      if (shot.owner !== index) continue;
      g.lineStyle(1.5, 0xf4ecf2, 0.5).lineBetween(x, y, shot.x, shot.y);
      g.fillStyle(COLORS[index]).fillRect(shot.x - 4, shot.y - 4, 8, 8);
    }
    if (!t.magazine) return;
    // Shots left, or how far the reload is
    const top = y + SHOULDER - PLAYER_H / 2 - 9;
    g.fillStyle(COLORS[index]);
    if (p.gun.reload) g.fillRect(x - 20, top, 40 * (1 - p.gun.reload / Math.max(t.reloadMs, 1)), 2);
    else g.fillRect(x - 20, top, (40 * p.gun.ammo) / t.magazine, 4);
  }

  private drawGoals(g: Phaser.GameObjects.Graphics) {
    level.goals.forEach(({ x, y, w, h }, i) => {
      g.fillStyle(COLORS[i], 0.25).fillRect(x, y, w, h);
      g.lineStyle(1, 0xf4ecf2, 0.25);
      for (let d = 14; d < w; d += 14) g.lineBetween(x + d, y, x + d, y + h);
      for (let d = 14; d < h; d += 14) g.lineBetween(x, y + d, x + w, y + d);
      g.fillStyle(COLORS[i]).fillRect(i ? x : x + w - 4, y, 4, h);
    });
  }

  /** Fits the canvas and everything that hangs on the screen to the level's size. */
  private resize() {
    this.scale.resize(WIDTH, HEIGHT);
    const k = WIDTH / 1280; // text keeps the same size on the page
    this.banner.setPosition(WIDTH / 2, 62 * k).setScale(k);
    this.labels.forEach((l, i) => l.setPosition(i ? WIDTH - 40 * k : 40 * k, 34 * k).setScale(k));

    // Faint height lines above the floor, to judge jumps by.
    this.ruler.removeAll(true);
    const g = this.add.graphics().lineStyle(1, 0xffffff, 0.07);
    this.ruler.add(g);
    for (let h = 100; h < INSIDE.bottom - INSIDE.top; h += 100) {
      g.lineBetween(INSIDE.left, INSIDE.bottom - h, INSIDE.right, INSIDE.bottom - h);
      this.ruler.add(this.add.text(WIDTH * 0.7, INSIDE.bottom - h, `${h} px`, { fontSize: '13px', color: '#a894b3' }).setOrigin(0.5, 1).setResolution(2));
    }
  }
}
