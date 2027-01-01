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
  aimAssist: number; // degrees either side that still find a target
  aimRemember: number; // 0 or 1, start from the last angle
  shotSpeed: number; // px/s
  shotDrop: number; // px/s²
  hooks: number; // per shot
  spread: number; // degrees
  range: number; // px, also the longest rope
  magazine: number; // shots before reloading, 0 never runs out
  fireDelayMs: number;
  reloadMs: number;
  hookSize: number; // px of leeway around players and the ball
  knockback: number; // px/s
  recoil: number; // px/s
  ropePull: number; // px/s², the same at any distance
  ropeLength: number; // px, the rope pulls until it is this short
  ropeLife: number; // s until it lets go by itself, 0 is never
  ropeBounce: number; // % of outward speed the rope gives back
  ropeGrip: number; // % of normal control while a rope drags the player
  swingPush: number; // px/s²
  ropeGravity: number; // x rising gravity
  swingDrag: number; // % of speed lost per second
  reelSpeed: number; // px/s
  releaseBoost: number; // % extra speed when letting go
  flingKeep: number; // % of air braking ignored while flying
}

/** Kicks, headers and what they do. */
export interface FightTuning {
  kickPower: number; // px/s at full charge
  kickTap: number; // % of that without charging
  kickChargeMs: number; // hold this long for full charge
  kickWalk: number; // % of top speed while charging
  headerPower: number; // px/s
  strikeReach: number; // px ahead of the player
  strikeDelayMs: number; // after a miss
  hitPush: number; // % of the power that the other player gets
  stunMs: number;
  guardPush: number; // % of a hit that comes through a block
  comboMs: number; // between two hits
  comboBoost: number; // % extra power for each hit
}

/** Everything that can be tuned while playing. */
export type Tuning = Movement & GunTuning & FightTuning;

/** The ball is the same for both players. */
export interface BallTuning {
  size: number; // px across
  weight: number; // % of a player
  bounce: number; // % of speed kept
  gravity: number; // px/s²
  roll: number; // % friction
  airDrag: number; // % of speed lost per second
  topSpeed: number; // px/s
  noRope: number; // px around each goal where ropes and shots are also banned
}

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

/** Placing objects during a match. */
export interface BuildTuning {
  startObjects: number; // per player, before the first kickoff
  placeEvery: number; // goals by both players together, then the one behind places
  redX: number; // % chance each time
}

export interface SharedControl<K> extends Omit<Control, 'key'> { key: K }

export const BUILD_CONTROLS: SharedControl<keyof BuildTuning>[] = [
  { key: 'startObjects', label: 'Objects at the start', hint: 'For each player, always mirrored', min: 0, max: 5, step: 1, unit: '' },
  { key: 'placeEvery', label: 'Goals between objects', hint: 'After this many goals in total, whoever is behind places one', min: 1, max: 20, step: 1, unit: '' },
  { key: 'redX', label: 'Red X chance', hint: 'For whoever is behind, when there is something to remove', min: 0, max: 100, step: 5, unit: '%' },
];

export const BUILD: BuildTuning = { startObjects: 1, placeEvery: 5, redX: 20 };

export const BALL_CONTROLS: SharedControl<keyof BallTuning>[] = [
  { key: 'size', label: 'Ball size', hint: '', min: 20, max: 90, step: 2, unit: ' px' },
  { key: 'weight', label: 'Ball weight', hint: 'Compared with a player. Heavy balls tug you along', min: 5, max: 300, step: 5, unit: '%' },
  { key: 'bounce', label: 'Ball bounce', hint: '', min: 0, max: 95, step: 5, unit: '%' },
  { key: 'gravity', label: 'Ball gravity', hint: 'Low makes it float', min: 0, max: 5000, step: 50, unit: ' px/s²' },
  { key: 'roll', label: 'Ball grip', hint: 'How much it grabs the ground', min: 0, max: 100, step: 5, unit: '%' },
  { key: 'airDrag', label: 'Ball slowdown', hint: 'Speed lost each second', min: 0, max: 300, step: 5, unit: '%' },
  { key: 'topSpeed', label: 'Top ball speed', hint: '', min: 400, max: 2600, step: 50, unit: ' px/s' },
  { key: 'noRope', label: 'Wider no-rope zone', hint: 'Extra room around each goal without ropes or shots', min: 0, max: 300, step: 10, unit: ' px' },
];

export const BALL: BallTuning = { size: 44, weight: 30, bounce: 85, gravity: 1600, roll: 10, airDrag: 15, topSpeed: 2000, noRope: 0 };

const GUN_GROUPS: Group[] = [
  {
    title: 'Aiming',
    controls: [
      { key: 'aimSpeed', label: 'Aim speed', hint: 'How fast up and down tilt the gun', min: 30, max: 720, step: 10, unit: '°/s' },
      { key: 'aimRampMs', label: 'Aim ease-in', hint: 'High makes short taps more precise', min: 0, max: 600, step: 10, unit: ' ms' },
      { key: 'aimStart', label: 'Starting angle', hint: '0 is straight ahead, 90 is straight up', min: 0, max: 90, step: 5, unit: '°' },
      { key: 'aimSnap', label: 'Angle steps', hint: '0 is smooth', min: 0, max: 45, step: 5, unit: '°' },
      { key: 'aimAssist', label: 'Auto aim', hint: 'Bends the shot to a ball, player or crate this close to your aim. 0 is off', min: 0, max: 45, step: 1, unit: '°' },
      { key: 'aimWalk', label: 'Walking while aiming', hint: 'Compared with top speed. 0 stands still', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'aimGuide', label: 'Aim guide length', hint: 'Dotted line that shows the flight path', min: 0, max: 1000, step: 20, unit: ' px' },
    ],
  },
  {
    title: 'Shots',
    controls: [
      { key: 'shotSpeed', label: 'Shot speed', hint: 'How fast a hook flies', min: 300, max: 4000, step: 50, unit: ' px/s' },
      { key: 'shotDrop', label: 'Bullet drop', hint: '0 flies perfectly straight', min: 0, max: 5000, step: 50, unit: ' px/s²' },
      { key: 'hooks', label: 'Hooks per shot', hint: 'They fan out. The first to hit holds', min: 1, max: 12, step: 1, unit: '' },
      { key: 'hookSize', label: 'Hook size', hint: 'Leeway when aiming at a player or the ball', min: 0, max: 40, step: 1, unit: ' px' },
      { key: 'spread', label: 'Spread', hint: 'With one hook, a random wobble', min: 0, max: 90, step: 1, unit: '°' },
      { key: 'range', label: 'Range', hint: 'How far a hook flies', min: 100, max: 1400, step: 20, unit: ' px' },
      { key: 'magazine', label: 'Shots before reloading', hint: '0 never runs out', min: 0, max: 30, step: 1, unit: '' },
      { key: 'fireDelayMs', label: 'Time between shots', hint: '', min: 0, max: 1500, step: 10, unit: ' ms' },
      { key: 'reloadMs', label: 'Reload time', hint: '', min: 0, max: 4000, step: 50, unit: ' ms' },
    ],
  },
  {
    title: 'Hook impact',
    controls: [
      { key: 'knockback', label: 'Hit push', hint: 'Push on a player the moment the hook hits', min: 0, max: 1500, step: 20, unit: ' px/s' },
      { key: 'recoil', label: 'Recoil', hint: 'Push back on the shooter', min: 0, max: 1500, step: 20, unit: ' px/s' },
    ],
  },
  {
    title: 'Rope',
    controls: [
      { key: 'ropePull', label: 'Rope pull', hint: 'How hard the rope drags both ends together', min: 0, max: 20000, step: 100, unit: ' px/s²' },
      { key: 'ropeLength', label: 'Rope length', hint: 'It pulls until you are this close', min: 20, max: 600, step: 10, unit: ' px' },
      { key: 'ropeLife', label: 'Rope lifetime', hint: 'Then it lets go by itself. 0 holds forever', min: 0, max: 10, step: 0.1, unit: ' s' },
      { key: 'ropeBounce', label: 'Rope bounce', hint: 'High is a bungee, low settles quickly', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'ropeGrip', label: 'Grip while dragged', hint: 'How well a player can run against a rope', min: 0, max: 100, step: 1, unit: '%' },
    ],
  },
  {
    title: 'Swinging',
    controls: [
      { key: 'swingPush', label: 'Swing strength', hint: 'How hard left and right pump the swing', min: 0, max: 4000, step: 50, unit: ' px/s²' },
      { key: 'ropeGravity', label: 'Swing weight', hint: 'Gravity while hanging', min: 0.1, max: 3, step: 0.1, unit: '×' },
      { key: 'swingDrag', label: 'Swing slowdown', hint: 'Speed lost each second', min: 0, max: 200, step: 5, unit: '%' },
      { key: 'reelSpeed', label: 'Rope change speed', hint: 'Up shortens the rope, down lengthens it', min: 0, max: 1500, step: 10, unit: ' px/s' },
      { key: 'releaseBoost', label: 'Let-go boost', hint: 'Extra speed when you let go', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'flingKeep', label: 'Keep momentum', hint: 'In the air after letting go or being hit', min: 0, max: 100, step: 5, unit: '%' },
    ],
  },
];

const FIGHT_GROUPS: Group[] = [
  {
    title: 'Kick',
    controls: [
      { key: 'kickPower', label: 'Kick power', hint: 'Speed of the ball at full charge', min: 0, max: 2400, step: 50, unit: ' px/s' },
      { key: 'kickTap', label: 'Power of a quick tap', hint: 'Compared with full charge', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'kickChargeMs', label: 'Charge time', hint: 'Hold the key this long for full power', min: 0, max: 2000, step: 50, unit: ' ms' },
      { key: 'kickWalk', label: 'Running while charging', hint: 'Compared with top speed', min: 0, max: 100, step: 5, unit: '%' },
    ],
  },
  {
    title: 'Header and reach',
    controls: [
      { key: 'headerPower', label: 'Header power', hint: 'Speed of the ball', min: 0, max: 2400, step: 50, unit: ' px/s' },
      { key: 'strikeReach', label: 'Reach', hint: 'How far kicks and headers hit', min: 10, max: 120, step: 2, unit: ' px' },
      { key: 'strikeDelayMs', label: 'Recovery after a miss', hint: 'A hit lets you follow up sooner', min: 0, max: 1000, step: 10, unit: ' ms' },
    ],
  },
  {
    title: 'Fighting',
    controls: [
      { key: 'hitPush', label: 'Push on players', hint: 'Compared with the ball', min: 0, max: 200, step: 5, unit: '%' },
      { key: 'stunMs', label: 'Stun', hint: 'No control after a hit. Trips and launches last longer', min: 0, max: 1500, step: 10, unit: ' ms' },
      { key: 'guardPush', label: 'Push through a block', hint: '', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'comboMs', label: 'Combo window', hint: 'The longest time between two hits. Twice as long for the ball', min: 100, max: 3000, step: 50, unit: ' ms' },
      { key: 'comboBoost', label: 'Combo bonus', hint: 'Extra power for each hit in a row', min: 0, max: 100, step: 5, unit: '%' },
    ],
  },
];

export const TABS: { id: string; groups: Group[] }[] = [
  { id: 'movement', groups: MOVEMENT_GROUPS },
  { id: 'gun', groups: GUN_GROUPS },
  { id: 'fight', groups: FIGHT_GROUPS },
];
export const CONTROLS = TABS.flatMap((t) => t.groups).flatMap((g) => g.controls);

// Michel's latest playtest settings, 2027-01-01, with a rope that pulls like the one in Liero.
export const GUN: GunTuning = {
  aimSpeed: 570, aimRampMs: 40, aimStart: 0, aimSnap: 0, aimWalk: 0, aimGuide: 160, aimAssist: 8, aimRemember: 0,
  shotSpeed: 4000, shotDrop: 600, hooks: 1, hookSize: 10, spread: 0, range: 1400,
  magazine: 0, fireDelayMs: 200, reloadMs: 800, knockback: 0, recoil: 60, 
  ropePull: 6500, ropeLength: 90, ropeLife: 3, ropeBounce: 60, ropeGrip: 10,
  swingPush: 2200, ropeGravity: 0.8, swingDrag: 30, reelSpeed: 380, releaseBoost: 15, flingKeep: 90,
};

export const FIGHT: FightTuning = {
  kickPower: 1700, kickTap: 45, kickChargeMs: 600, kickWalk: 70, headerPower: 950, strikeReach: 42, strikeDelayMs: 180,
  hitPush: 70, stunMs: 380, guardPush: 25, comboMs: 900, comboBoost: 15,
};

const balanced: Movement = {
  runSpeed: 340, accelMs: 90, stopMs: 70, turnBoost: 1.8, airControl: 70,
  jumpHeight: 135, riseMs: 340, fallGravity: 1.5, maxFall: 900, shortHop: 55,
  airJumps: 0, coyoteMs: 80, bufferMs: 100, wallJump: 0,
  slideSpeed: 130, slideBrakeMs: 0, wallPush: 100, wallLockMs: 130,
};

/** Balanced and Snappy change movement only. Ours also sets the grapple, the fighting and the ball. */
export const PRESETS = {
  Balanced: balanced,
  Snappy: { ...balanced, runSpeed: 420, accelMs: 40, stopMs: 30, turnBoost: 3, airControl: 100, jumpHeight: 140, riseMs: 270, fallGravity: 1.8, maxFall: 1100 },
  Ours: {
    runSpeed: 580, accelMs: 40, stopMs: 30, turnBoost: 3, airControl: 100,
    jumpHeight: 140, riseMs: 270, fallGravity: 1.8, maxFall: 2360, shortHop: 55,
    airJumps: 0, coyoteMs: 80, bufferMs: 100, wallJump: 1,
    slideSpeed: 800, slideBrakeMs: 1000, wallPush: 100, wallLockMs: 140, ...GUN, ...FIGHT,
  },
};
