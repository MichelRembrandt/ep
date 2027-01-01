import type { Tuning } from './tuning';

/** What a player wants to do this step. Keyboard today, gamepads later. */
export interface Intent {
  move: number; // -1 is full speed left, 1 full speed right
  jumpHeld: boolean;
  jumpPressed: boolean;
  down: boolean;
  downPressed: boolean;
  shootHeld: boolean;
  shootPressed: boolean;
  kickHeld: boolean;
  kickPressed: boolean;
  headerHeld: boolean;
  headerPressed: boolean;
}

/** What the physics world tells us about the player's surroundings. */
export interface Contacts {
  ground: boolean;
  wall: -1 | 0 | 1;
}

export interface Motion {
  vx: number; // px/s
  vy: number; // px/s, down is positive
  facing: -1 | 1;
  grounded: boolean;
  rising: boolean; // in a jump that can still be cut short
  coyote: number; // ms left
  buffer: number; // ms left
  airJumpsLeft: number;
  wallLock: number; // ms left without steering after a wall jump
  fling: boolean; // thrown by a rope, hit or recoil, so keep the speed until landing
}

export const newMotion = (facing: -1 | 1): Motion => ({
  vx: 0, vy: 0, facing, grounded: false, rising: false,
  coyote: 0, buffer: 0, airJumpsLeft: 0, wallLock: 0, fling: false,
});

const approach = (from: number, to: number, by: number) =>
  from < to ? Math.min(from + by, to) : Math.max(from - by, to);

/** What a rope does to a player's own control. */
export interface Drag { grip: number; gravity: number | null }
const FREE: Drag = { grip: 1, gravity: null };

/** Advances one fixed step of `dt` ms. Returns true when a jump started. */
export function stepMotion(m: Motion, input: Intent, touch: Contacts, t: Tuning, dt: number, drag = FREE): boolean {
  const s = dt / 1000;
  const rise = t.riseMs / 1000;
  const gravity = (2 * t.jumpHeight) / (rise * rise);

  // Still touching the floor on the first steps of a jump does not count.
  m.grounded = touch.ground && !((m.rising || m.fling) && m.vy < 0);
  if (m.grounded) {
    m.rising = false;
    m.coyote = t.coyoteMs;
    m.airJumpsLeft = t.airJumps;
    m.wallLock = 0;
    m.fling = false;
  }
  const wall = t.wallJump && !m.grounded ? touch.wall : 0;

  // Running
  m.wallLock = Math.max(0, m.wallLock - dt);
  if (!m.wallLock) {
    const target = input.move * t.runSpeed;
    const reversing = input.move !== 0 && m.vx * input.move < 0;
    const ms = input.move ? t.accelMs / (reversing ? t.turnBoost : 1) : t.stopMs;
    let control = (m.grounded ? 1 : t.airControl / 100) * drag.grip;
    const slowing = !reversing && Math.abs(m.vx) > Math.abs(target);
    if (m.fling && slowing) control *= 1 - t.flingKeep / 100;
    const change = ms > 0 ? (t.runSpeed / ms) * dt * control : control > 0 ? Infinity : 0;
    m.vx = approach(m.vx, target, change);
    if (input.move) m.facing = input.move > 0 ? 1 : -1;
  }

  // Jumping. A press is remembered for the early jump window.
  if (input.jumpPressed) m.buffer = Math.max(t.bufferMs, dt);
  let jumped = false;
  if (m.buffer > 0) {
    const fromGround = m.grounded || m.coyote > 0;
    if (fromGround || wall || m.airJumpsLeft > 0) {
      if (!fromGround && wall) {
        m.vx = (-wall * t.runSpeed * t.wallPush) / 100;
        m.facing = wall === 1 ? -1 : 1;
        m.wallLock = t.wallLockMs;
      } else if (!fromGround) {
        m.airJumpsLeft--;
      }
      // The half step makes the peak land exactly on jumpHeight.
      m.vy = -gravity * (rise + s / 2);
      m.rising = true;
      m.grounded = false;
      m.fling = false;
      m.coyote = 0;
      m.buffer = 0;
      jumped = true;
    }
  }
  m.buffer = Math.max(0, m.buffer - dt);
  if (!m.grounded) m.coyote = Math.max(0, m.coyote - dt);

  if (m.rising && m.vy < 0 && !input.jumpHeld) {
    m.vy *= 1 - t.shortHop / 100;
    m.rising = false;
  }

  // Falling
  let pull = gravity;
  if (drag.gravity !== null) pull *= drag.gravity;
  else if (m.vy >= 0) pull *= t.fallGravity;
  const sliding = wall !== 0 && Math.sign(input.move) === wall && !input.down;
  if (sliding && m.vy > t.slideSpeed) {
    const brake = t.slideBrakeMs > 0 ? (t.maxFall / t.slideBrakeMs) * dt : Infinity;
    m.vy = approach(m.vy, t.slideSpeed, brake);
  } else {
    m.vy = Math.min(m.vy + pull * s, sliding ? t.slideSpeed : t.maxFall);
  }

  return jumped;
}
