import type { Intent, Motion } from './movement';
import type { Tuning } from './tuning';

/** Lets go of the rope without firing again when the shoot key is only tapped. */
const LET_GO_TAP_MS = 150;
const SHORTEST_ROPE = 20; // px
const LONGEST_ROPE = 600; // px
const SOFT_END = 40; // px over which the pull eases in, so that a hanging player does not rattle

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
  const endless = t.magazine === 0;
  if (!endless && !g.ammo && !g.reload) g.ammo = t.magazine;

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
  if (g.cooldown || (!endless && !g.ammo)) return false;
  g.cooldown = t.fireDelayMs;
  if (!endless && --g.ammo === 0) g.reload = Math.max(t.reloadMs, dt);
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

/** Moves a player who hangs from a wall or platform, before the rope pulls. */
export function stepSwing(m: Motion, input: Intent, t: Tuning, dt: number) {
  const s = dt / 1000;
  m.grounded = m.rising = false;
  m.coyote = m.buffer = m.wallLock = 0;
  m.fling = true;
  const keep = Math.exp((-t.swingDrag / 100) * s);
  m.vx = (m.vx + input.move * t.swingPush * s) * keep;
  m.vy = (m.vy + hangGravity(t) * s) * keep;
  if (input.move) m.facing = input.move > 0 ? 1 : -1;
}

/** Gravity on a player while a rope pulls, in px/s². */
export const hangGravity = (t: Tuning) => ((2 * t.jumpHeight) / (t.riseMs / 1000) ** 2) * t.ropeGravity;

/** Up shortens the rope, down lengthens it. */
export function changeLength(length: number, input: Intent, t: Tuning, dt: number): number {
  const change = ((input.down ? 1 : 0) - (input.jumpHeld ? 1 : 0)) * t.reelSpeed * (dt / 1000);
  return Math.max(SHORTEST_ROPE, Math.min(LONGEST_ROPE, length + change));
}

/**
 * The rope from Liero: not a stiff line, but a steady pull towards the hook for as
 * long as the rope is stretched past its length. Returns px/s² towards the hook.
 * `apart` is how fast the two ends move away from each other, in px/s.
 */
export function ropeTension(distance: number, length: number, apart: number, t: Tuning): number {
  const stretch = distance - length;
  if (stretch <= 0) return 0;
  const settle = Math.max(0, apart) * (1 - t.ropeBounce / 100) * 10;
  return t.ropePull * Math.min(1, stretch / SOFT_END) + settle;
}
