import { BALL, BALL_CONTROLS, BUILD, BUILD_CONTROLS, CONTROLS, PRESETS, type Tuning } from './tuning';

const KEY = 'ep-movement';
const VERSION = 5; // 2: soccer, with a rope that pulls. 3: slower running, less bounce. 4: one start object.
// 5: a push shot that charges

export const settings = {
  version: VERSION,
  tunings: [{ ...PRESETS.Ours }, { ...PRESETS.Ours }] as [Tuning, Tuning],
  ball: { ...BALL },
  build: { ...BUILD },
  building: true, // players place objects during the match
  mirrorAfter: false, // also mirror what is placed between goals
  randomSize: true, // another level size for every match
  bump: true, // players block each other
  trails: true,
  squash: true,
};

export const SWITCHES = ['bump', 'trails', 'squash', 'building', 'mirrorAfter', 'randomSize'] as const;

// These meant something else before version 2, so an older save does not bring them back.
const CHANGED = new Set(['knockback', 'magazine', 'swingPush', 'swingDrag']);

// Old defaults and the version that replaced them. Someone who never moved these sliders gets the new values.
const REPLACED: Record<string, { was: number; until: number }> = {
  runSpeed: { was: 790, until: 3 }, bounce: { was: 95, until: 3 }, startObjects: { was: 2, until: 4 },
  pushPower: { was: 900, until: 5 }, pushDelayMs: { was: 500, until: 5 },
};

/** Copies every saved number that still exists and is within its slider's limits. */
function restore(into: object, saved: any, controls: { key: string; min: number; max: number }[], version: number) {
  const values = into as Record<string, number>;
  for (const key of Object.keys(values)) {
    const value = saved?.[key];
    const { min, max } = controls.find((c) => c.key === key) ?? { min: 0, max: 1 };
    if (version < 2 && CHANGED.has(key)) continue;
    const old = REPLACED[key];
    if (old && old.was === value && version < old.until) continue;
    if (typeof value === 'number' && value >= min && value <= max) values[key] = value;
  }
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows can refuse storage. The game works without it.
  }
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const version = saved.version ?? 1;
    settings.tunings.forEach((t, i) => restore(t, saved.tunings?.[i], CONTROLS, version));
    restore(settings.ball, saved.ball, BALL_CONTROLS, version);
    restore(settings.build, saved.build, BUILD_CONTROLS, version);
    for (const key of SWITCHES) {
      if (typeof saved[key] === 'boolean') settings[key] = saved[key];
    }
  } catch {
    // Unreadable settings: keep the defaults.
  }
}
