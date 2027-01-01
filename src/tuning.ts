/** Everything about how a player moves that can be tuned while playing. */
export interface Tuning {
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

export interface Control {
  key: keyof Tuning;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export const GROUPS: { title: string; controls: Control[] }[] = [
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

const balanced: Tuning = {
  runSpeed: 340, accelMs: 90, stopMs: 70, turnBoost: 1.8, airControl: 70,
  jumpHeight: 135, riseMs: 340, fallGravity: 1.5, maxFall: 900, shortHop: 55,
  airJumps: 0, coyoteMs: 80, bufferMs: 100, fastFall: 1.8, wallJump: 0,
  slideSpeed: 130, slideBrakeMs: 0, wallPush: 100, wallLockMs: 130,
};

export const PRESETS: Record<string, Tuning> = {
  Balanced: balanced,
  Snappy: { ...balanced, runSpeed: 420, accelMs: 40, stopMs: 30, turnBoost: 3, airControl: 100, jumpHeight: 140, riseMs: 270, fallGravity: 1.8, maxFall: 1100 },
  // Michel's playtest settings, 2027-01-01
  Ours: {
    ...balanced, runSpeed: 800, accelMs: 80, stopMs: 90, turnBoost: 2, airControl: 30,
    jumpHeight: 140, riseMs: 320, fallGravity: 1.8, maxFall: 1600, shortHop: 65, fastFall: 5, wallJump: 1,
  },
};
