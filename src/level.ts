export const WIDTH = 1280;
export const HEIGHT = 720;

/** Top-left corner and size. One-way platforms can be jumped through from below. */
export interface Block { x: number; y: number; w: number; h: number; oneWay?: boolean }

export const BLOCKS: Block[] = [
  // Floor, ceiling and walls
  { x: 0, y: 680, w: 1280, h: 40 },
  { x: 0, y: -40, w: 1280, h: 60 },
  { x: -40, y: -40, w: 60, h: 760 },
  { x: 1260, y: -40, w: 60, h: 760 },
  // Solid ledges
  { x: 20, y: 560, w: 180, h: 120 },
  { x: 1080, y: 560, w: 180, h: 120 },
  { x: 120, y: 340, w: 220, h: 24 },
  { x: 940, y: 340, w: 220, h: 24 },
  // Crossbars
  { x: 20, y: 424, w: 80, h: 12 },
  { x: 1180, y: 424, w: 80, h: 12 },
  // Jump-through platforms
  { x: 270, y: 565, w: 190, h: 12, oneWay: true },
  { x: 820, y: 565, w: 190, h: 12, oneWay: true },
  { x: 420, y: 450, w: 440, h: 12, oneWay: true },
  { x: 520, y: 230, w: 240, h: 12, oneWay: true },
];

/** The ball scores once its centre is inside. Each player defends the goal at their own index. */
export const GOALS = [{ x: 20, y: 436, w: 72, h: 124 }, { x: 1188, y: 436, w: 72, h: 124 }];

export const KICKOFF = { x: 640, y: 420 };

export const SPAWNS = [{ x: 130, y: 520 }, { x: 1150, y: 520 }];

/** Loose crates, by centre. */
export const CRATES = [
  { x: 596, y: 658, size: 44 },
  { x: 642, y: 658, size: 44 },
  { x: 688, y: 658, size: 44 },
  { x: 619, y: 614, size: 44 },
  { x: 665, y: 614, size: 44 },
  { x: 1050, y: 322, size: 36 },
  { x: 230, y: 322, size: 36 },
];
