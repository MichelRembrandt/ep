import { save, settings, SWITCHES } from './settings';
import { BALL, BALL_CONTROLS, BUILD, BUILD_CONTROLS, CONTROLS, FIGHT, GUN, PRESETS, TABS, type Control, type SharedControl, type Tuning } from './tuning';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Sliders that are the same for both players. */
const SHARED: { id: string; title: string; values: Record<string, number>; start: object; controls: SharedControl<string>[] }[] = [
  { id: 'ball', title: 'Ball', values: settings.ball as any, start: BALL, controls: BALL_CONTROLS },
  { id: 'build', title: 'Building', values: settings.build as any, start: BUILD, controls: BUILD_CONTROLS },
];

let target: 'both' | 0 | 1 = 'both';
const TOGGLES = ['wallJump', 'aimRemember'] as const; // per player
const shown = () => settings.tunings[target === 1 ? 1 : 0];

function change(values: Partial<Tuning>) {
  if (target === 'both') settings.tunings.forEach((t) => Object.assign(t, values));
  else Object.assign(settings.tunings[target], values);
  save();
  refresh();
}

const sliderHtml = (c: Control | SharedControl<string>) => `
  <label for="${c.key}">${c.label}<output id="${c.key}-value" for="${c.key}"></output></label>
  <input type="range" id="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" aria-describedby="${c.key}-hint">
  <small id="${c.key}-hint"${c.hint ? '' : ' hidden'}>${c.hint}</small>`;

function refresh() {
  const t = shown();
  const other = settings.tunings[1];
  for (const c of CONTROLS) {
    $<HTMLInputElement>(c.key).value = String(t[c.key]);
    const differs = target === 'both' && t[c.key] !== other[c.key];
    $(`${c.key}-value`).textContent = differs ? `${t[c.key]} / ${other[c.key]}${c.unit}` : `${t[c.key]}${c.unit}`;
  }
  for (const { values, controls } of SHARED) {
    for (const c of controls) {
      $<HTMLInputElement>(c.key).value = String(values[c.key]);
      $(`${c.key}-value`).textContent = `${values[c.key]}${c.unit}`;
    }
  }
  for (const key of TOGGLES) $<HTMLInputElement>(key).checked = !!t[key];
  for (const key of SWITCHES) $<HTMLInputElement>(key).checked = settings[key];
  const matches = (p: Partial<Tuning>, q: Tuning) => (Object.keys(p) as (keyof Tuning)[]).every((k) => p[k] === q[k]);
  document.querySelectorAll<HTMLButtonElement>('#presets button').forEach((b) => {
    const p = PRESETS[b.textContent as keyof typeof PRESETS];
    b.ariaPressed = String(matches(p, t) && (target !== 'both' || matches(p, other)));
  });
  document.querySelectorAll<HTMLButtonElement>('#target button').forEach((b) => {
    b.ariaPressed = String(b.value === String(target));
  });
}

export function buildPanel(onReset: () => void) {
  for (const tab of TABS) {
    $(`${tab.id}-sliders`).innerHTML = tab.groups
      .map((g) => `<fieldset><legend>${g.title}</legend>${g.controls.map((c) => `<div>${sliderHtml(c)}</div>`).join('')}</fieldset>`)
      .join('');
  }
  $('tabs').addEventListener('click', (e) => {
    const open = (e.target as HTMLElement).closest('button')?.value;
    if (!open) return;
    for (const id of ['movement', 'gun', 'fight', 'ball', 'build']) $(id).hidden = id !== open;
    document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => (b.ariaPressed = String(b.value === open)));
  });
  $('presets').innerHTML = Object.keys(PRESETS).map((n) => `<button>${n}</button>`).join('');

  for (const c of CONTROLS) {
    $(c.key).addEventListener('input', (e) => change({ [c.key]: Number((e.target as HTMLInputElement).value) }));
  }
  for (const { id, title, values, start, controls } of SHARED) {
    $(`${id}-sliders`).innerHTML = `<fieldset><legend>${title}</legend>${controls.map((c) => `<div>${sliderHtml(c)}</div>`).join('')}</fieldset>`;
    for (const c of controls) {
      $(c.key).addEventListener('input', (e) => {
        values[c.key] = Number((e.target as HTMLInputElement).value);
        save();
        refresh();
      });
    }
    $(`reset-${id}`).addEventListener('click', () => {
      Object.assign(values, start);
      save();
      refresh();
    });
  }
  for (const key of TOGGLES) {
    $(key).addEventListener('change', (e) => change({ [key]: (e.target as HTMLInputElement).checked ? 1 : 0 }));
  }
  $('reset-gun').addEventListener('click', () => change(GUN));
  $('reset-fight').addEventListener('click', () => change(FIGHT));
  for (const key of SWITCHES) {
    $(key).addEventListener('change', (e) => {
      settings[key] = (e.target as HTMLInputElement).checked;
      save();
    });
  }
  $('presets').addEventListener('click', (e) => {
    const name = (e.target as HTMLElement).closest('button')?.textContent;
    if (name === 'Ours') Object.assign(settings.ball, BALL);
    const preset = PRESETS[name as keyof typeof PRESETS];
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
    const text = JSON.stringify({ orange, blue, ball: settings.ball }, null, 2);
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
  addEventListener('pointerup', () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && !(active instanceof HTMLTextAreaElement)) active.blur();
  });
  refresh();
}
