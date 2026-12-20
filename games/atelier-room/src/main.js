import { Application, Assets, Container, Graphics, Text, TextureSource } from 'pixi.js';
import { BAND, STEP, VIEW } from './config.js';
import { Band } from './band.js';
import { Input } from './input.js';
import { fromTiled, PARALLAX, Room } from './room.js';
import { fit, goFullscreen, isIOS, pointerToGame, portrait, standalone } from './screen.js';
import { Tia } from './tia.js';

TextureSource.defaultOptions.scaleMode = 'nearest'; // pixel art: no smoothing

const app = new Application();
await app.init({ width: VIEW.width, height: VIEW.height, background: '#f7e3d4', antialias: false, roundPixels: true });
document.getElementById('game').appendChild(app.canvas);
globalThis.__PIXI_APP__ = app; // PixiJS DevTools extension finds the app here

// Tia's frames: packed spritesheets (studio/scripts/room_frames.py); anims.json lists the animations
const { pages, anims: list } = await fetch('tia/anims.json').then((r) => r.json());
const sheets = await Promise.all(Array.from({ length: pages }, (_, i) => Assets.load(`tia/atlas-${i}.json`)));
const textures = Object.assign({}, ...sheets.map((s) => s.textures));
const anims = {};
for (const [name, a] of Object.entries(list)) {
  anims[name] = { ...a, textures: Array.from({ length: a.frames }, (_, i) => textures[`${name}/${String(i).padStart(2, '0')}`]) };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const FOUND = ['Tia: Found one!', 'Tia: Ooh, a pretty one.', 'Tia: That one goes on a blouse.', 'Tia: Another button!'];

// the room: a Tiled map (public/maps/room.tmj); see room.js
const room = new Room(fromTiled(await fetch('maps/room.tmj').then((r) => r.json())), VIEW);
const tia = new Tia(anims, room);
const world = new Container(); // everything in the room; the camera moves it
world.addChild(room.view, tia.view);
const band = new Band(); // the UI band along the bottom: controls, count, messages
app.stage.addChild(room.back, world, band.view);

// the camera: her x in the middle of the screen, her y a bit below the middle of the room's part
// of the screen (above the band); clamped to the room; eases toward that
let camX = 0, camY = 0;
const camera = (snap) => {
  const roomH = VIEW.height - BAND;
  const wantX = Math.max(0, Math.min(room.width - VIEW.width, tia.x - VIEW.width / 2));
  const wantY = Math.max(0, Math.min(room.floor + 20 - roomH, tia.y - roomH * 0.7));
  camX = snap ? wantX : camX + (wantX - camX) * 0.12;
  camY = snap ? wantY : camY + (wantY - camY) * 0.1;
  world.position.set(-Math.round(camX), -Math.round(camY));
  room.back.position.set(-Math.round(camX * PARALLAX), -Math.round(camY * PARALLAX));
  input.camX = camX; input.camY = camY;
};

// the start screen, over the room
const shade = new Graphics().rect(0, 0, VIEW.maxWidth, VIEW.height).fill({ color: 0xf7e3d4, alpha: 0.8 });
const msg = new Text({ text: '', style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: 22, fill: 0x5a3d2b, align: 'center', lineHeight: 30 } });
msg.anchor.set(0.5);
app.stage.addChild(shade, msg);
const slideLabel = () => `wall slide: ${tia.slideStyle === 'away' ? 'back to wall' : 'facing wall'}`;
const layout = () => {
  band.setOption(slideLabel());
  band.layout(VIEW);
  msg.position.set(VIEW.width / 2, (VIEW.height - BAND) / 2);
};

const input = new Input(app.canvas, pointerToGame(app.canvas, VIEW), band);
input.onOption = (id) => {
  if (id === 'slide') { tia.slideStyle = tia.slideStyle === 'away' ? 'face' : 'away'; layout(); }
};
let started = false;
input.onFirst = () => { started = true; };
addEventListener('pointerup', () => { if (started) goFullscreen(); }); // phones: fullscreen needs a finger lift
addEventListener('keydown', (e) => {
  if (!started) { started = true; input.onFirst = null; }
  if (e.code === 'KeyH') tia.hitbox.visible = !tia.hitbox.visible; // H: show the hitbox
});
globalThis.__game = { app, room, tia, input, world, band }; // for the browser console and tests
fit(app, VIEW, () => { layout(); camera(true); });

const tip = isIOS && !standalone ? '\n\niPhone: Share › Add to Home Screen plays it fullscreen' : '';
let acc = 0, t = 0, sayUntil = 0;
const say = (text, secs = 2.5) => { band.say.text = text; sayUntil = t + secs; };
app.ticker.add((ticker) => {
  const paused = !started || portrait();
  if (!paused) {
    acc += Math.min(ticker.deltaMS / 1000, 0.1);
    while (acc >= STEP) {
      input.tia = { x: tia.x, top: tia.top };
      input.step(STEP);
      tia.update(input);
      const b = tia.box();
      for (const btn of room.buttons) { // collect on touch
        if (!btn.got && btn.x > b.x - 14 && btn.x < b.x + b.w + 14 && btn.y > b.y - 14 && btn.y < b.y + b.h + 14) {
          btn.got = true; btn.view.visible = false;
          const got = room.buttons.filter((x) => x.got).length;
          say(got === room.buttons.length ? 'Tia: All of them! Time to sew.' : pick(FOUND), 3);
        }
      }
      input.endStep();
      acc -= STEP; t += STEP;
    }
  }
  tia.render();
  camera(false);
  room.buttons.forEach((btn) => { if (!btn.got) btn.view.y = btn.y + Math.sin(t * 3 + btn.x) * 4; });
  const got = room.buttons.filter((x) => x.got).length;
  band.count.text = `🔘 ${got} / ${room.buttons.length} buttons`;
  if (t > sayUntil) band.say.text = got === room.buttons.length ? 'All buttons found!' : '';
  shade.visible = msg.visible = !started;
  msg.text = `Tia's atelier room\n\n◀ ▶ walk · keep holding to run · JUMP jumps (hold: higher)\njump at a wall: she slides; jump again to kick off${tip}\n\ntap to start`;
});
