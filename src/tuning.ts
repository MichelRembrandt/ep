/** How a player moves. */
export interface Movement {
  runSpeed: number; // px/s
  accelMs: number; // standstill to full speed
  stopMs: number; // full speed to standstill
  turnBoost: number; // x acceleration while reversing
  airControl: number; // % of ground acceleration
  jumpHeight: number; // px, holding jump
  riseMs: number; // take-off to highest point
  fallGravity: number; // x rising gravity
  maxFall: number; // px/s
  shortHop: number; // % of upward speed lost on early release
  airJumps: number;
  coyoteMs: number;
  bufferMs: number;
  fastFall: number; // x falling gravity while holding down
  wallJump: number; // 0 or 1, turns on wall slides and wall jumps
  slideSpeed: number; // px/s
  slideBrakeMs: number; // top fall speed to standstill on a wall
  wallPush: number; // % of top speed, sideways
  wallLockMs: number; // no steering after a wall jump
}

/** How the grapple gun aims, shoots and swings. */
export interface GunTuning {
  aimSpeed: number; // degrees/s
  aimRampMs: number; // until the aim tilts at full speed
  aimStart: number; // degrees above straight ahead
  aimSnap: number; // degrees between steps, 0 is smooth
  aimWalk: number; // % of top speed while aiming
  aimGuide: number; // px of dotted line
  aimRemember: number; // 0 or 1, start from the last angle
  shotSpeed: number; // px/s
  shotDrop: number; // px/s²
  hooks: number; // per shot
  spread: number; // degrees
  range: number; // px, also the longest rope
  magazine: number; // shots before reloading
  fireDelayMs: number;
  reloadMs: number;
  damage: number; // per hook, players have 100 health
  knockback: number; // px/s
  recoil: number; // px/s
  swingPush: number; // px/s²
  ropeGravity: number; // x rising gravity
  swingDrag: number; // % of speed lost per second
  reelSpeed: number; // px/s
  hookPull: number; // % of the rope reeled in when it hooks
  releaseBoost: number; // % extra speed when letting go
  flingKeep: number; // % of air braking ignored while flying
}

/** When hitting something at speed hurts. */
export interface CrashTuning {
  crashSpeed: number; // px/s into walls, ceilings and crates
  landSpeed: number; // px/s onto your feet
  ramSpeed: number; // px/s into the other player
  crashDamage: number; // per 100 px/s above the limit
}

/** Everything that can be tuned while playing. */
export type Tuning = Movement & GunTuning & CrashTuning;

export interface Control {
  key: keyof Tuning;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface Group { title: string; controls: Control[] }

const MOVEMENT_GROUPS: Group[] = [
  {
    title: 'Running',
    controls: [
      { key: 'runSpeed', label: 'Top speed', hint: 'How fast a player runs', min: 100, max: 1400, step: 10, unit: ' px/s' },
      { key: 'accelMs', label: 'Time to top speed', hint: 'Low is instant, high is sluggish', min: 0, max: 600, step: 10, unit: ' ms' },
      { key: 'stopMs', label: 'Time to stop', hint: 'High feels like ice', min: 0, max: 800, step: 10, unit: ' ms' },
      { key: 'turnBoost', label: 'Turn sharpness', hint: 'Extra push when reversing', min: 1, max: 5, step: 0.1, unit: '×' },
    ],
  },
  {
    title: 'Jumping',
    controls: [
      { key: 'jumpHeight', label: 'Jump height', hint: 'With the jump key held down', min: 40, max: 320, step: 5, unit: ' px' },
      { key: 'riseMs', label: 'Time to peak', hint: 'Low is snappy, high is floaty', min: 150, max: 800, step: 10, unit: ' ms' },
      { key: 'shortHop', label: 'Short hop cut', hint: 'How much a quick tap shortens the jump', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'airJumps', label: 'Extra jumps in the air', hint: '1 is a double jump', min: 0, max: 3, step: 1, unit: '' },
    ],
  },
  {
    title: 'In the air',
    controls: [
      { key: 'airControl', label: 'Air control', hint: 'Steering compared with the ground', min: 0, max: 150, step: 5, unit: '%' },
      { key: 'fallGravity', label: 'Fall weight', hint: 'Gravity on the way down', min: 0.5, max: 4, step: 0.1, unit: '×' },
      { key: 'fastFall', label: 'Fast fall', hint: 'Extra gravity while holding down', min: 1, max: 10, step: 0.1, unit: '×' },
      { key: 'maxFall', label: 'Top fall speed', hint: 'Falling never gets faster than this', min: 200, max: 2600, step: 20, unit: ' px/s' },
    ],
  },
  {
    title: 'Walls',
    controls: [
      { key: 'slideSpeed', label: 'Wall slide speed', hint: 'While pushing into a wall. 0 clings to it', min: 0, max: 800, step: 10, unit: ' px/s' },
      { key: 'slideBrakeMs', label: 'Wall slide braking', hint: 'Low grabs at once, high skids down first', min: 0, max: 1000, step: 10, unit: ' ms' },
      { key: 'wallPush', label: 'Wall jump push', hint: 'Sideways kick compared with top speed', min: 0, max: 200, step: 5, unit: '%' },
      { key: 'wallLockMs', label: 'Wall jump commitment', hint: 'Time before you can steer back', min: 0, max: 500, step: 10, unit: ' ms' },
    ],
  },
  {
    title: 'Forgiveness',
    controls: [
      { key: 'coyoteMs', label: 'Late jump window', hint: 'Jump just after leaving a ledge', min: 0, max: 300, step: 10, unit: ' ms' },
      { key: 'bufferMs', label: 'Early jump window', hint: 'Jump pressed just before landing', min: 0, max: 300, step: 10, unit: ' ms' },
    ],
  },
];

const GUN_GROUPS: Group[] = [
  {
    title: 'Aiming',
    controls: [
      { key: 'aimSpeed', label: 'Aim speed', hint: 'How fast up and down tilt the gun', min: 30, max: 720, step: 10, unit: '°/s' },
      { key: 'aimRampMs', label: 'Aim ease-in', hint: 'High makes short taps more precise', min: 0, max: 600, step: 10, unit: ' ms' },
      { key: 'aimStart', label: 'Starting angle', hint: '0 is straight ahead, 90 is straight up', min: 0, max: 90, step: 5, unit: '°' },
      { key: 'aimSnap', label: 'Angle steps', hint: '0 is smooth', min: 0, max: 45, step: 5, unit: '°' },
      { key: 'aimWalk', label: 'Walking while aiming', hint: 'Compared with top speed. 0 stands still', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'aimGuide', label: 'Aim guide length', hint: 'Dotted line that shows the flight path', min: 0, max: 1000, step: 20, unit: ' px' },
    ],
  },
  {
    title: 'Shots',
    controls: [
      { key: 'shotSpeed', label: 'Shot speed', hint: 'How fast a hook flies', min: 300, max: 4000, step: 50, unit: ' px/s' },
      { key: 'shotDrop', label: 'Bullet drop', hint: '0 flies perfectly straight', min: 0, max: 5000, step: 50, unit: ' px/s²' },
      { key: 'hooks', label: 'Bullets per shot', hint: 'They fan out over the spread', min: 1, max: 12, step: 1, unit: '' },
      { key: 'spread', label: 'Spread', hint: 'With one bullet, a random wobble', min: 0, max: 90, step: 1, unit: '°' },
      { key: 'range', label: 'Range', hint: 'Also the longest rope', min: 100, max: 1400, step: 20, unit: ' px' },
      { key: 'magazine', label: 'Shots before reloading', hint: '', min: 1, max: 30, step: 1, unit: '' },
      { key: 'fireDelayMs', label: 'Time between shots', hint: '', min: 0, max: 1500, step: 10, unit: ' ms' },
      { key: 'reloadMs', label: 'Reload time', hint: '', min: 0, max: 4000, step: 50, unit: ' ms' },
    ],
  },
  {
    title: 'Hits',
    controls: [
      { key: 'damage', label: 'Damage', hint: 'Per bullet. Players have 100 health', min: 0, max: 100, step: 1, unit: '' },
      { key: 'knockback', label: 'Knockback', hint: 'Push on the player who is hit', min: 0, max: 1500, step: 20, unit: ' px/s' },
      { key: 'recoil', label: 'Recoil', hint: 'Push back on the shooter', min: 0, max: 1500, step: 20, unit: ' px/s' },
    ],
  },
  {
    title: 'Swinging',
    controls: [
      { key: 'swingPush', label: 'Swing strength', hint: 'How hard left and right pump the swing', min: 0, max: 4000, step: 50, unit: ' px/s²' },
      { key: 'ropeGravity', label: 'Swing weight', hint: 'Gravity while hanging', min: 0.1, max: 3, step: 0.1, unit: '×' },
      { key: 'swingDrag', label: 'Swing slowdown', hint: 'Speed lost each second', min: 0, max: 200, step: 5, unit: '%' },
      { key: 'reelSpeed', label: 'Climbing speed', hint: 'Up and down shorten and lengthen the rope', min: 0, max: 1500, step: 10, unit: ' px/s' },
      { key: 'hookPull', label: 'Pull when it hooks', hint: 'How much of the rope reels in by itself', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'releaseBoost', label: 'Let-go boost', hint: 'Extra speed when you let go', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'flingKeep', label: 'Keep momentum', hint: 'In the air after letting go or being hit', min: 0, max: 100, step: 5, unit: '%' },
    ],
  },
];

const CRASH_GROUPS: Group[] = [
  {
    title: 'Crashes',
    controls: [
      { key: 'crashSpeed', label: 'Safe speed into walls', hint: 'Also ceilings and crates. Faster hurts', min: 200, max: 3000, step: 50, unit: ' px/s' },
      { key: 'landSpeed', label: 'Safe landing speed', hint: 'Falling onto your feet faster than this hurts', min: 200, max: 3000, step: 50, unit: ' px/s' },
      { key: 'ramSpeed', label: 'Safe speed into a player', hint: 'Faster than this hurts the one who is rammed', min: 200, max: 3000, step: 50, unit: ' px/s' },
      { key: 'crashDamage', label: 'Crash damage', hint: 'For every 100 px/s above the safe speed', min: 0, max: 50, step: 1, unit: '' },
    ],
  },
];

export const TABS: { id: string; groups: Group[] }[] = [
  { id: 'movement', groups: MOVEMENT_GROUPS },
  { id: 'gun', groups: GUN_GROUPS },
  { id: 'crash', groups: CRASH_GROUPS },
];
export const CONTROLS = TABS.flatMap((t) => t.groups).flatMap((g) => g.controls);

export const GUN: GunTuning = {
  aimSpeed: 220, aimRampMs: 150, aimStart: 0, aimSnap: 0, aimWalk: 0, aimGuide: 160, aimRemember: 0,
  shotSpeed: 1600, shotDrop: 600, hooks: 1, spread: 0, range: 560,
  magazine: 6, fireDelayMs: 200, reloadMs: 800,
  damage: 20, knockback: 380, recoil: 60,
  swingPush: 1100, ropeGravity: 0.8, swingDrag: 10, reelSpeed: 380, hookPull: 20, releaseBoost: 15, flingKeep: 90,
};

// Above the run, jump and fall speeds of every preset, so only real crashes hurt.
export const CRASH: CrashTuning = { crashSpeed: 1100, landSpeed: 1700, ramSpeed: 900, crashDamage: 6 };

const balanced: Movement = {
  runSpeed: 340, accelMs: 90, stopMs: 70, turnBoost: 1.8, airControl: 70,
  jumpHeight: 135, riseMs: 340, fallGravity: 1.5, maxFall: 900, shortHop: 55,
  airJumps: 0, coyoteMs: 80, bufferMs: 100, fastFall: 1.8, wallJump: 0,
  slideSpeed: 130, slideBrakeMs: 0, wallPush: 100, wallLockMs: 130,
};

/** Presets change movement only and leave the gun and crashes alone. */
export const PRESETS: Record<string, Movement> = {
  Balanced: balanced,
  Snappy: { ...balanced, runSpeed: 420, accelMs: 40, stopMs: 30, turnBoost: 3, airControl: 100, jumpHeight: 140, riseMs: 270, fallGravity: 1.8, maxFall: 1100 },
  // Michel's playtest settings, 2027-01-01
  Ours: {
    ...balanced, runSpeed: 800, accelMs: 80, stopMs: 90, turnBoost: 2, airControl: 30,
    jumpHeight: 140, riseMs: 320, fallGravity: 1.8, maxFall: 1600, shortHop: 65, fastFall: 5, wallJump: 1,
  },
};
