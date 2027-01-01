import * as Phaser from 'phaser';
import { listen } from './keyboard';
import { HEIGHT, WIDTH } from './level';
import { buildPanel } from './panel';
import { Arena } from './scene';
import { load } from './settings';
import './style.css';

load();
const arena = new Arena('arena');
const reset = () => arena.reset();
buildPanel(reset);
listen(reset);

arena.onJump = ({ player, height, ms }) => {
  document.getElementById(`jump-${player}`)!.textContent = `${Math.round(height)} px high, ${(ms / 1000).toFixed(2)} s`;
};

arena.onCrash = ({ player, speed, damage }) => {
  const hurt = damage ? `${Math.ceil(damage)} damage` : 'no damage';
  document.getElementById(`crash-${player}`)!.textContent = `${Math.round(speed)} px/s, ${hurt}`;
};

arena.onWins = (wins) => wins.forEach((n, i) => (document.getElementById(`wins-${i}`)!.textContent = String(n)));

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
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY },
  physics: { default: 'matter', matter: { autoUpdate: false, gravity: { x: 0, y: 1.6 } } },
  scene: arena,
});

if (import.meta.env.DEV) Object.assign(window, { ep: { game, arena } });
