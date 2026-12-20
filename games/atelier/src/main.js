import { Application, Assets, Container, Graphics, Text, TextureSource } from 'pixi.js';
import { STEP, TIA, VIEW } from './config.js';
import { Input } from './input.js';
import { Room, ROOM1 } from './room.js';
import { fit, goFullscreen, portrait } from './screen.js';
import { Tia } from './tia.js';

TextureSource.defaultOptions.scaleMode = 'nearest'; // pixel art: no smoothing

const app = new Application();
await app.init({ width: VIEW.width, height: VIEW.height, background: '#f7e3d4', antialias: false, roundPixels: true });
document.getElementById('game').appendChild(app.canvas);
globalThis.__PIXI_APP__ = app; // PixiJS DevTools extension finds the app here
fit(app, VIEW); // fill the window (phones: fullscreen and landscape, see screen.js)
addEventListener('pointerup', () => goFullscreen()); // phones: fullscreen needs a finger lift

// Tia's frames: public/tia/anims.json lists each animation; frames are public/tia/<name>/NN.png
const list = await fetch('tia/anims.json').then((r) => r.json());
const anims = {};
for (const [name, a] of Object.entries(list)) {
  const urls = Array.from({ length: a.frames }, (_, i) => `tia/${name}/${String(i).padStart(2, '0')}.png`);
  const loaded = await Assets.load(urls);
  anims[name] = { textures: urls.map((u) => loaded[u]), fps: a.fps, loop: a.loop };
}

const room = new Room(ROOM1);
const world = new Container(); // everything that scrolls with the camera
app.stage.addChild(room.back, world);
world.addChild(room.view);
const tia = new Tia(anims, room);
world.addChild(tia.view);

// HUD
const hud = new Container();
const pill = new Graphics().roundRect(16, 14, 120, 40, 12).fill({ color: 0x000000, alpha: 0.3 });
const count = new Text({ text: '', style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: 20, fill: 0xffffff } });
count.position.set(32, 22);
const msg = new Text({ text: '', style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: 30, fill: 0x5a3d2b, align: 'center' } });
msg.anchor.set(0.5); msg.position.set(VIEW.width / 2, 120);
hud.addChild(pill, count, msg);
app.stage.addChild(hud);

const input = new Input(app.canvas);
globalThis.__game = { app, room, tia, input }; // for the browser console and tests

function restart() {
  tia.reset();
  room.buttons.forEach((b) => { b.got = false; b.view.visible = true; });
}

let acc = 0, t = 0;
app.ticker.add((ticker) => {
  if (!portrait()) acc += Math.min(ticker.deltaMS / 1000, 0.1); // held upright: paused behind the rotate notice
  while (acc >= STEP) {
    if (tia.done && input.pressed) restart();
    else tia.update(input);
    // buttons: collect on touch
    const b = tia.box();
    for (const btn of room.buttons) {
      if (!btn.got && btn.x > b.x - 14 && btn.x < b.x + b.w + 14 && btn.y > b.y - 14 && btn.y < b.y + b.h + 14) {
        btn.got = true; btn.view.visible = false;
      }
    }
    if (!tia.done && tia.x >= room.goal.x) { tia.done = true; tia.running = false; }
    if (tia.y > room.floor + 400) restart();
    input.endStep();
    acc -= STEP; t += STEP;
  }
  tia.render();
  room.buttons.forEach((btn) => { if (!btn.got) btn.view.y = btn.y + Math.sin(t * 3 + btn.x) * 4; });
  // camera: keep her at a fixed share of the screen width, clamped to the room
  const cx = Math.max(0, Math.min(room.width - VIEW.width, tia.x - VIEW.width * TIA.cameraLead));
  world.x = -Math.round(cx);
  room.back.x = -Math.round(cx * 0.6); // the wall scrolls slower: parallax
  const got = room.buttons.filter((x) => x.got).length;
  count.text = `🔘 ${got}/${room.buttons.length}`;
  msg.text = tia.done ? (got === room.buttons.length ? 'Room done! All buttons found.\ntap to play again' : `Room done! ${got} of ${room.buttons.length} buttons.\ntap to try again`)
    : !tia.running ? 'tap to start\n(tap = hop, hold = big jump)' : '';
});
