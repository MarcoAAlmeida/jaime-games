import { Application, Assets, Container, Graphics, TextureSource } from 'pixi.js';
import { STEP, VIEW } from './config.js';
import { Input } from './input.js';
import { Level } from './level.js';
import { Music } from './music.js';
import { createPanel } from './panel.js';
import { Player } from './player.js';
import { goFullscreen, portrait, touch } from './screen.js';

TextureSource.defaultOptions.scaleMode = 'nearest'; // pixel art: no smoothing

const app = new Application();
await app.init({ width: VIEW.width, height: VIEW.height, background: '#6fa8d6', antialias: false, roundPixels: true });
document.getElementById('game').appendChild(app.canvas);
globalThis.__PIXI_APP__ = app; // PixiJS DevTools extension finds the app here
globalThis.__PIXI_DEVTOOLS__ = { app };

const music = new Music();
const [sheet, levelData] = await Promise.all([
  Assets.load('atlas/jah.json'),
  fetch('levels/level1.json').then((r) => r.json()),
  music.loadList(),
]);

const level = new Level(levelData);
const world = new Container(); // everything that scrolls
app.stage.addChild(world);

// a simple far background: stripes that scroll slower (parallax)
const far = new Graphics();
for (let i = 0; i < 40; i++) far.rect(i * 60, 330 + (i % 3) * 40, 40, 300).fill(0x5b8fbf);
app.stage.addChildAt(far, 0);

world.addChild(level.view);
const input = new Input();
if (touch) {
  // phones: buttons over the game, the panel folded away behind ☰ (index.html styles body.touch)
  document.body.classList.add('touch');
  input.bindTouch([...document.querySelectorAll('#pad [data-action]')]);
  const panel = document.getElementById('panel');
  document.getElementById('menu').addEventListener('click', () => panel.classList.toggle('open'));
  addEventListener('pointerup', () => goFullscreen());
}
const player = new Player(sheet, level);
world.addChild(player.view);

const debug = { hitboxes: false };
createPanel({ music, player, debug });
globalThis.__game = { app, level, player, input, music }; // for the browser console and tests

let acc = 0;
app.ticker.add((ticker) => {
  acc += portrait() ? 0 : Math.min(ticker.deltaMS / 1000, 0.1); // held upright: paused
  while (acc >= STEP) {
    if (input.pressed('debug')) player.hitbox.visible = debug.hitboxes = !debug.hitboxes;
    player.update(input);
    if (player.y > level.heightPx + 200) player.respawn(); // fell into a pit
    input.endStep();
    acc -= STEP;
  }
  player.render();
  // camera: follow the player, clamp to the level
  const cx = Math.max(0, Math.min(level.widthPx - VIEW.width, player.x - VIEW.width / 2));
  const cy = Math.max(0, Math.min(level.heightPx - VIEW.height, player.y - VIEW.height * 0.6));
  world.position.set(-Math.round(cx), -Math.round(cy));
  far.x = -Math.round(cx * 0.3);
});
