import { CONTROLS, CRASH, GUN, PRESETS, type Tuning } from './tuning';

const KEY = 'ep-movement';

export const settings = {
  tunings: [PRESETS.Balanced, PRESETS.Balanced].map((m) => ({ ...m, ...GUN, ...CRASH })) as [Tuning, Tuning],
  bump: true, // players block each other
  trails: true,
  squash: true,
};

const limits = new Map(CONTROLS.map((c) => [c.key, c]));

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
    settings.tunings.forEach((t, i) => {
      for (const key of Object.keys(t) as (keyof Tuning)[]) {
        const value = saved.tunings?.[i]?.[key];
        const c = limits.get(key) ?? { min: 0, max: 1 };
        if (typeof value === 'number' && value >= c.min && value <= c.max) t[key] = value;
      }
    });
    for (const key of ['bump', 'trails', 'squash'] as const) {
      if (typeof saved[key] === 'boolean') settings[key] = saved[key];
    }
  } catch {
    // Unreadable settings: keep the defaults.
  }
}
