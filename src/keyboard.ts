import type { Intent } from './movement';

interface Keys { left: string; right: string; up: string; down: string; shoot: string; kick: string; header: string }

// Physical key positions, so WASD is ZQSD on an AZERTY keyboard.
// The shoot keys are the ones Superfighters uses, with kick and header next to them.
const LAYOUT: Keys[] = [
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', shoot: 'Digit2', kick: 'Digit3', header: 'Digit4' },
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', shoot: 'KeyM', kick: 'KeyN', header: 'KeyB' },
];
const GAME_KEYS = new Set(LAYOUT.flatMap((k) => Object.values(k) as string[]));

const held = new Set<string>();
// Presses stay here until a physics step reads them, so quick taps are never lost.
const pressed = new Set<string>();
// The most recent direction wins when both are held.
const lastDirection: string[] = ['', ''];

let playing = true;

/** The level designer needs the same keys for itself. */
export function setPlaying(on: boolean) {
  playing = on;
  held.clear();
  pressed.clear();
}

export function listen(onReset: () => void) {
  addEventListener('keydown', (e) => {
    if (!playing || e.target instanceof HTMLTextAreaElement) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Someone adjusting a slider with the keyboard keeps their arrow keys.
    if (e.code.startsWith('Arrow') && (e.target as Element).matches?.('input:focus-visible')) return;
    if (e.code === 'KeyR' && !e.repeat) onReset();
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    pressed.add(e.code);
    LAYOUT.forEach((k, i) => {
      if (e.code === k.left || e.code === k.right) lastDirection[i] = e.code;
    });
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
}

export function readIntent(player: number): Intent {
  const k = LAYOUT[player];
  const left = held.has(k.left);
  const right = held.has(k.right);
  const move = left && right ? (lastDirection[player] === k.left ? -1 : 1) : left ? -1 : right ? 1 : 0;
  return {
    move,
    jumpHeld: held.has(k.up),
    jumpPressed: pressed.delete(k.up),
    down: held.has(k.down),
    downPressed: pressed.delete(k.down),
    shootHeld: held.has(k.shoot),
    shootPressed: pressed.delete(k.shoot),
    kickHeld: held.has(k.kick),
    kickPressed: pressed.delete(k.kick),
    headerHeld: held.has(k.header),
    headerPressed: pressed.delete(k.header),
  };
}
