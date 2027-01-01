import type { Intent, Motion } from './movement';
import type { Tuning } from './tuning';

/** Lets go of the rope without firing again when the shoot key is only tapped. */
const LET_GO_TAP_MS = 150;
const SHORTEST_ROPE = 40; // px
const MAX_SWING = 2400; // px/s

export interface Gun {
  aiming: boolean;
  angle: number; // degrees from straight ahead, up is negative
  heldMs: number;
  tiltMs: number; // how long the aim has been moving one way
  tilt: number;
  fromRope: boolean; // this key press also let go of a rope
  cooldown: number; // ms
  ammo: number;
  reload: number; // ms left, 0 when not reloading
}

export const newGun = (t: Tuning): Gun => ({
  aiming: false, angle: -t.aimStart, heldMs: 0, tiltMs: 0, tilt: 0,
  fromRope: false, cooldown: 0, ammo: t.magazine, reload: 0,
});

/** The angle a shot would leave at, in radians, for the way the player faces. */
export function shotAngle(g: Gun, facing: number, t: Tuning): number {
  const degrees = t.aimSnap > 0 ? Math.round(g.angle / t.aimSnap) * t.aimSnap : g.angle;
  const a = (Math.max(-90, Math.min(90, degrees)) * Math.PI) / 180;
  return facing === 1 ? a : Math.PI - a;
}

/** Hold to aim, up and down to tilt, release to fire. Returns true when a shot goes off. */
export function stepGun(g: Gun, input: Intent, onRope: boolean, t: Tuning, dt: number): boolean {
  g.cooldown = Math.max(0, g.cooldown - dt);
  if (g.reload > 0) {
    g.reload = Math.max(0, g.reload - dt);
    if (!g.reload) g.ammo = t.magazine;
  }
  g.ammo = Math.min(g.ammo, t.magazine);

  if (input.shootPressed) {
    g.aiming = true;
    g.fromRope = onRope;
    g.heldMs = g.tiltMs = g.tilt = 0;
    if (!t.aimRemember) g.angle = -t.aimStart;
  }
  if (!g.aiming) return false;

  if (input.shootHeld) {
    g.heldMs += dt;
    const tilt = (input.down ? 1 : 0) - (input.jumpHeld ? 1 : 0);
    g.tiltMs = tilt && tilt === g.tilt ? g.tiltMs + dt : 0;
    g.tilt = tilt;
    const ramp = t.aimRampMs > 0 ? Math.min(1, (g.tiltMs + dt) / t.aimRampMs) : 1;
    g.angle = Math.max(-90, Math.min(90, g.angle + (tilt * t.aimSpeed * ramp * dt) / 1000));
    return false;
  }

  g.aiming = false;
  if (g.fromRope && g.heldMs < LET_GO_TAP_MS) return false;
  if (g.cooldown || !g.ammo) return false;
  g.cooldown = t.fireDelayMs;
  if (--g.ammo === 0) g.reload = Math.max(t.reloadMs, dt);
  return true;
}

/** Start velocities for every hook in one shot, fanned out evenly over the spread. */
export function launch(angle: number, t: Tuning): { vx: number; vy: number }[] {
  const spread = (t.spread * Math.PI) / 180;
  return Array.from({ length: t.hooks }, (_, i) => {
    const offset = t.hooks > 1 ? (i / (t.hooks - 1) - 0.5) * spread : (Math.random() - 0.5) * spread;
    return { vx: Math.cos(angle + offset) * t.shotSpeed, vy: Math.sin(angle + offset) * t.shotSpeed };
  });
}

/** Moves a player who hangs from a rope. The rope itself is held by `holdRope`. */
export function stepSwing(m: Motion, input: Intent, t: Tuning, dt: number) {
  const s = dt / 1000;
  const gravity = (2 * t.jumpHeight) / (t.riseMs / 1000) ** 2;
  m.grounded = m.rising = false;
  m.coyote = m.buffer = m.wallLock = 0;
  m.fling = true;
  const keep = Math.exp((-t.swingDrag / 100) * s);
  m.vx = (m.vx + input.move * t.swingPush * s) * keep;
  m.vy = (m.vy + gravity * t.ropeGravity * s) * keep;
  const speed = Math.hypot(m.vx, m.vy);
  if (speed > MAX_SWING) {
    m.vx *= MAX_SWING / speed;
    m.vy *= MAX_SWING / speed;
  }
  if (input.move) m.facing = input.move > 0 ? 1 : -1;
}

export interface Rope { length: number; pull: number } // pull: px still to reel in by itself

export function reel(rope: Rope, input: Intent, t: Tuning, dt: number) {
  const step = (t.reelSpeed * dt) / 1000;
  const auto = Math.min(rope.pull, step);
  rope.pull -= auto;
  const wanted = rope.length - auto + (input.down ? step : 0) - (input.jumpHeld ? step : 0);
  rope.length = Math.max(Math.min(rope.length, SHORTEST_ROPE), Math.min(wanted, Math.max(t.range, rope.length)));
}

/**
 * Keeps a player within the rope's length of its anchor.
 * `move` is the velocity that lands exactly on the circle this step. `after` is the
 * velocity to carry on with, pointing along the circle, so swings do not lose speed.
 */
export function holdRope(x: number, y: number, m: Motion, anchor: { x: number; y: number }, length: number, dt: number) {
  const s = dt / 1000;
  const nx = x + m.vx * s - anchor.x;
  const ny = y + m.vy * s - anchor.y;
  const far = Math.hypot(nx, ny);
  const free = { vx: m.vx, vy: m.vy };
  if (far <= length || far === 0) return { move: free, after: free };

  const ox = x - anchor.x;
  const oy = y - anchor.y;
  const now = Math.hypot(ox, oy) || 1;
  const along = (-oy * m.vx + ox * m.vy) / now; // speed along the circle
  const ux = nx / far;
  const uy = ny / far;
  return {
    move: { vx: (anchor.x + ux * length - x) / s, vy: (anchor.y + uy * length - y) / s },
    after: { vx: -uy * along, vy: ux * along },
  };
}
