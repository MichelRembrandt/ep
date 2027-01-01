import * as Phaser from 'phaser';
import { listen } from './keyboard';
import { Editor } from './editor';
import { HEIGHT, pickSize, WIDTH } from './level';
import { buildPanel } from './panel';
import { Arena } from './scene';
import { load, settings } from './settings';
import './style.css';

load();
if (settings.randomSize) pickSize(true);
const arena = new Arena('arena');
const reset = () => {
  if (settings.randomSize) pickSize();
  arena.reset();
};
buildPanel(reset);
listen(reset);

arena.onJump = ({ player, height, ms }) => {
  document.getElementById(`jump-${player}`)!.textContent = `${Math.round(height)} px high, ${(ms / 1000).toFixed(2)} s`;
};

arena.onGoals = (goals) => goals.forEach((n, i) => (document.getElementById(`goals-${i}`)!.textContent = String(n)));

// Keys only arrive while the page has focus, so say so when it does not.
const focus = document.getElementById('focus')!;
const showFocus = () => (focus.hidden = document.hasFocus());
addEventListener('focus', showFocus);
addEventListener('blur', showFocus);
focus.addEventListener('click', () => {
  window.focus();
  focus.hidden = true;
});
showFocus();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#33263b',
  banner: false,
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false },
  scale: { mode: Phaser.Scale.NONE }, // the stylesheet sizes the canvas
  physics: { default: 'matter', matter: { autoUpdate: false, gravity: { x: 0, y: 1.6 } } },
  scene: arena,
});

const editor = new Editor(arena);
const show = (id: string, on: boolean) => (document.getElementById(id)!.hidden = !on);

document.getElementById('open-settings')!.addEventListener('click', (e) => {
  const open = document.querySelector('aside')!.hidden;
  document.querySelector('aside')!.hidden = !open;
  (e.currentTarget as HTMLElement).ariaExpanded = String(open);
});

document.getElementById('open-designer')!.addEventListener('click', (e) => {
  editor.toggle();
  (e.currentTarget as HTMLElement).textContent = editor.open ? 'Play this level' : 'Design level';
  show('designer', editor.open);
  show('designer-more', editor.open);
  show('help', !editor.open);
  show('reset', !editor.open);
});

if (import.meta.env.DEV) Object.assign(window, { ep: { game, arena, editor } });
