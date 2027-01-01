import type { Rect } from './level';
import type { Intent } from './movement';
import type { Tuning } from './tuning';

export type MoveName = 'kick' | 'highKick' | 'sweep' | 'diveKick' | 'header' | 'highHeader' | 'downHeader';

interface Move {
  angle: number; // degrees from straight ahead that things fly, up is positive
  /** The area it hits, from the player's centre. `to` is ahead of the player and grows with the reach slider. */
  from: number; to: number; top: number; bottom: number;
  hit: number; // x the speed that a player gets
  least: number; // px/s a player gets at least
  stun: number; // x the stun slider
}

export const MOVES: Record<MoveName, Move> = {
  kick: { angle: 18, from: -8, to: 15, top: -24, bottom: 36, hit: 1, least: 0, stun: 0.7 },
  highKick: { angle: 86, from: -14, to: 12, top: -66, bottom: 30, hit: 1, least: 900, stun: 1.6 },
  sweep: { angle: 4, from: -8, to: 25, top: 4, bottom: 36, hit: 0.25, least: 0, stun: 1.4 },
  diveKick: { angle: -55, from: -14, to: 12, top: -6, bottom: 66, hit: 1.1, least: 900, stun: 1.2 },
  header: { angle: 35, from: -10, to: 10, top: -66, bottom: 6, hit: 0.35, least: 0, stun: 1 },
  highHeader: { angle: 86, from: -24, to: -20, top: -78, bottom: 0, hit: 0.7, least: 700, stun: 1 },
  downHeader: { angle: -45, from: -12, to: 12, top: -56, bottom: 20, hit: 0.8, least: 700, stun: 1 },
};

/** Two moves in a row that do more together. They chain on, so trip, launch and slam is three hits. */
const COMBOS: { first: MoveName[]; then: MoveName[]; name: string }[] = [
  { first: ['header'], then: ['kick'], name: 'Headbutt kick!' },
  { first: ['sweep'], then: ['highKick'], name: 'Trip and launch!' },
  { first: ['highKick', 'highHeader'], then: ['diveKick', 'downHeader'], name: 'Slam!' },
  { first: ['highKick', 'highHeader'], then: ['kick', 'header'], name: 'Volley!' },
];
const COMBO_BONUS = 1.35;
const MOST_HITS = 4; // then the other player gets a moment of rest

const STRIKE_MS = 100; // how long a move can hit
const CANCEL_MS = 90; // after a hit the next move can follow this soon
const PARRY_MS = 180; // a block this fresh throws the attacker off
const PARRY_REST_MS = 450; // without blocking, before another parry
const SLIP_MS = 80; // both buttons count as together within this time
const REST_MS = 1000;

export interface Strike {
  move: MoveName;
  charge: number; // 0 to 1
  ms: number; // since it started
  hit: Set<unknown>;
}

export interface Fighter {
  charging: boolean;
  heldMs: number;
  strike: Strike | null;
  next: Strike | null; // asked for while the last one was not over yet
  wait: number; // ms until the next move
  stun: number; // ms without control
  rest: number; // ms that nothing can hit this player
  guard: number; // ms that the block has been up, 0 is not blocking
  guardRest: number; // ms since the last block
  chain: { target: unknown; move: MoveName; hits: number; left: number } | null;
}

export const newFighter = (): Fighter => ({
  charging: false, heldMs: 0, strike: null, next: null, wait: 0, stun: 0, rest: 0, guard: 0, guardRest: PARRY_REST_MS, chain: null,
});

export const charge = (f: Fighter, t: Tuning) => (t.kickChargeMs ? Math.min(1, f.heldMs / t.kickChargeMs) : 1);
export const parries = (f: Fighter) => f.guard > 0 && f.guard <= PARRY_MS;
export const busy = (f: Fighter) => f.charging || f.guard > 0;

/** Hold the kick button to charge and let go to kick. Headers go off at once. Both buttons together block. */
export function stepFighter(f: Fighter, input: Intent, grounded: boolean, t: Tuning, dt: number): Strike | null {
  f.wait = Math.max(0, f.wait - dt);
  f.rest = Math.max(0, f.rest - dt);
  if (f.chain && (f.chain.left -= dt) <= 0) f.chain = null;
  if (f.strike && (f.strike.ms += dt) > STRIKE_MS) f.strike = null;
  if (f.stun > 0) {
    f.stun = Math.max(0, f.stun - dt);
    f.charging = false;
    f.strike = f.next = null;
    f.guard = 0;
    return null;
  }

  const fresh = !f.strike || (f.strike.ms <= SLIP_MS && !f.strike.hit.size);
  if (input.kickHeld && input.headerHeld && (f.guard || fresh)) {
    // Blocking again and again is not a parry every time.
    if (!f.guard && f.guardRest < PARRY_REST_MS) f.guard = PARRY_MS;
    f.guard += dt;
    f.guardRest = 0;
    f.charging = false;
    f.strike = f.next = null;
    return null;
  }
  f.guard = 0;
  f.guardRest += dt;

  // Down wins, because up is often still held from the jump.
  const way = input.down ? -1 : input.jumpHeld ? 1 : 0;
  const ask = (move: MoveName, power: number) => (f.next = { move, charge: power, ms: 0, hit: new Set() });
  if (input.headerPressed) {
    f.charging = false;
    ask(way > 0 ? 'highHeader' : way < 0 && !grounded ? 'downHeader' : 'header', 0);
  } else if (input.kickPressed) {
    f.charging = true;
    f.heldMs = 0;
  }
  if (f.charging) {
    if (input.kickHeld) f.heldMs += dt;
    else {
      f.charging = false;
      ask(way > 0 ? 'highKick' : way < 0 ? (grounded ? 'sweep' : 'diveKick') : 'kick', charge(f, t));
    }
  }
  if (!f.next || f.wait) return null;
  f.strike = f.next;
  f.next = null;
  f.wait = STRIKE_MS + t.strikeDelayMs;
  return f.strike;
}

/** Where a move hits for a player at x, y. */
export function strikeBox(s: Strike, facing: number, x: number, y: number, t: Tuning): Rect {
  const m = MOVES[s.move];
  const to = m.to + t.strikeReach;
  return { x: facing === 1 ? x + m.from : x - to, y: y + m.top, w: to - m.from, h: m.bottom - m.top };
}

export interface Hit { vx: number; vy: number; stun: number; hits: number; combo: string; last: boolean }

/** Works out one landed hit, and moves the combo along. */
export function land(f: Fighter, s: Strike, target: unknown, facing: number, isPlayer: boolean, t: Tuning): Hit {
  const before = f.chain?.target === target ? f.chain : null;
  const combo = before && COMBOS.find((c) => c.first.includes(before.move) && c.then.includes(s.move));
  const hits = (before?.hits ?? 0) + 1;
  const last = isPlayer && hits >= MOST_HITS;
  f.chain = last ? null : { target, move: s.move, hits, left: t.comboMs * (isPlayer ? 1 : 2) }; // the ball takes longer to come down
  f.wait = Math.min(f.wait, CANCEL_MS);

  const m = MOVES[s.move];
  const kicks = s.move === 'kick' || s.move === 'highKick' || s.move === 'sweep' || s.move === 'diveKick';
  let speed = kicks ? t.kickPower * (t.kickTap / 100 + (1 - t.kickTap / 100) * s.charge) : t.headerPower;
  speed *= (1 + ((hits - 1) * t.comboBoost) / 100) * (combo ? COMBO_BONUS : 1);
  if (isPlayer) speed = Math.max(m.least, (speed * m.hit * t.hitPush) / 100);
  const angle = (m.angle * Math.PI) / 180;
  return {
    vx: Math.cos(angle) * speed * facing, vy: -Math.sin(angle) * speed,
    stun: t.stunMs * m.stun * (combo ? 1.2 : 1), hits, combo: combo ? combo.name : '', last,
  };
}

export const giveRest = (f: Fighter) => (f.rest = REST_MS);
