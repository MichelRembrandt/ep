import { save, settings } from './settings';
import { GROUPS, PRESETS, type Control, type Tuning } from './tuning';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let target: 'both' | 0 | 1 = 'both';
const shown = () => settings.tunings[target === 1 ? 1 : 0];

function change(values: Partial<Tuning>) {
  if (target === 'both') settings.tunings.forEach((t) => Object.assign(t, values));
  else Object.assign(settings.tunings[target], values);
  save();
  refresh();
}

const sliderHtml = (c: Control) => `
  <label for="${c.key}">${c.label}<output id="${c.key}-value" for="${c.key}"></output></label>
  <input type="range" id="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" aria-describedby="${c.key}-hint">
  <small id="${c.key}-hint">${c.hint}</small>`;

function refresh() {
  const t = shown();
  const other = settings.tunings[1];
  for (const c of GROUPS.flatMap((g) => g.controls)) {
    $<HTMLInputElement>(c.key).value = String(t[c.key]);
    const differs = target === 'both' && t[c.key] !== other[c.key];
    $(`${c.key}-value`).textContent = differs ? `${t[c.key]} / ${other[c.key]}${c.unit}` : `${t[c.key]}${c.unit}`;
  }
  $<HTMLInputElement>('wallJump').checked = !!t.wallJump;
  for (const key of ['bump', 'trails', 'squash'] as const) $<HTMLInputElement>(key).checked = settings[key];
  const matches = (p: Tuning, q: Tuning) => (Object.keys(p) as (keyof Tuning)[]).every((k) => p[k] === q[k]);
  document.querySelectorAll<HTMLButtonElement>('#presets button').forEach((b) => {
    const p = PRESETS[b.textContent!];
    b.ariaPressed = String(matches(p, t) && (target !== 'both' || matches(p, other)));
  });
  document.querySelectorAll<HTMLButtonElement>('#target button').forEach((b) => {
    b.ariaPressed = String(b.value === String(target));
  });
}

export function buildPanel(onReset: () => void) {
  $('sliders').innerHTML = GROUPS.map(
    (g) => `<fieldset><legend>${g.title}</legend>${g.controls.map((c) => `<div>${sliderHtml(c)}</div>`).join('')}</fieldset>`,
  ).join('');
  $('presets').innerHTML = Object.keys(PRESETS).map((n) => `<button>${n}</button>`).join('');

  for (const c of GROUPS.flatMap((g) => g.controls)) {
    $(c.key).addEventListener('input', (e) => change({ [c.key]: Number((e.target as HTMLInputElement).value) }));
  }
  $('wallJump').addEventListener('change', (e) => change({ wallJump: (e.target as HTMLInputElement).checked ? 1 : 0 }));
  for (const key of ['bump', 'trails', 'squash'] as const) {
    $(key).addEventListener('change', (e) => {
      settings[key] = (e.target as HTMLInputElement).checked;
      save();
    });
  }
  $('presets').addEventListener('click', (e) => {
    const preset = PRESETS[(e.target as HTMLElement).closest('button')?.textContent ?? ''];
    if (preset) change(preset);
  });
  $('target').addEventListener('click', (e) => {
    const value = (e.target as HTMLElement).closest('button')?.value;
    if (value === undefined) return;
    target = value === 'both' ? 'both' : value === '1' ? 1 : 0;
    refresh();
  });
  $('reset').addEventListener('click', onReset);
  $('copy').addEventListener('click', async () => {
    const [orange, blue] = settings.tunings;
    const text = JSON.stringify({ orange, blue }, null, 2);
    const button = $('copy');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      $('export').hidden = false;
      $('export').textContent = text;
      button.textContent = 'Select the text below';
    }
    setTimeout(() => (button.textContent = 'Copy settings'), 2000);
  });
  // Dragging a slider must not leave it holding the arrow keys.
  addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur());
  refresh();
}
