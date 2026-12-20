import { TAP } from './config.js';

// Three ways to play, all at once:
// - Touch: the buttons in the band at the bottom (band.js). Hold ◀ or ▶ to walk; keep holding to
//   run (or double-tap and hold); JUMP jumps, hold it for a higher jump. Several fingers work
//   together (walk and jump).
// - Keyboard: arrows or A/D walk, with Shift run, Space / Up / W jump.
// - Mouse in the room: click a spot to walk there, double-click to run, click above her head to
//   jump (handy on desktop; on touch screens taps in the room do nothing, to avoid stray moves).
// The game reads it once per physics step: dir(x), run, jump (one step), jumpHeld.
export class Input {
  constructor(canvas, toScreen, band) {
    this.toScreen = toScreen; // (clientX, clientY) -> {x, y} in screen pixels
    this.band = band;
    this.camX = 0; this.camY = 0; // set by main: the camera's top-left corner in the room
    this.tia = null; // set by main: {x, top} so a mouse click knows if it is above her
    this.target = null; // x she walks or runs to (mouse)
    this.run = false;
    this.jump = false; // true for one step
    this.jumpHeld = false;
    this.any = false; // any input this step (wakes her from an idle extra)
    this.keys = new Set();
    this.pad = new Map(); // pointerId -> band button id, for every finger on a band button
    this.padSince = { left: 0, right: 0 }; // when each walk button was pressed
    this.padRun = false; // double-tap on a walk button: run straight away
    this.lastPad = { id: null, t: -1 };
    this.mouse = null; // a held mouse button in the room: {id, t, sx}
    this.jumpId = null;
    this.lastTap = { t: -1, x: 0 };
    this.time = 0;
    this.onFirst = null; // called by the first tap instead of anything else ("tap to start")
    this.onOption = null; // called when an option button in the band is tapped

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.moveTo(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
    addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space', 'ArrowUp', 'KeyW'].includes(e.code)) return;
      e.preventDefault();
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code) && !e.repeat) this.jump = true;
      this.keys.add(e.code);
      this.any = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.releaseAll());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // long press on a button
  }

  releaseAll() {
    this.keys.clear(); this.mouse = null; this.jumpId = null;
    for (const id of this.pad.values()) this.band.press(id, false);
    this.pad.clear();
  }

  down(e) {
    e.preventDefault();
    if (this.onFirst) { const f = this.onFirst; this.onFirst = null; f(); return; }
    const sp = this.toScreen(e.clientX, e.clientY);
    this.any = true;
    if (sp.y >= this.band.top) { // the band: a button, or nothing
      const b = this.band.hit(sp);
      if (!b) return;
      if (b.option) { this.onOption?.(b.id); return; }
      this.pad.set(e.pointerId, b.id);
      this.band.press(b.id, true);
      if (b.id === 'jump') { this.jump = true; this.jumpId = e.pointerId; return; }
      this.padRun = this.lastPad.id === b.id && this.time - this.lastPad.t < TAP.double;
      this.lastPad = { id: b.id, t: this.time };
      this.padSince[b.id] = this.time;
      this.target = null;
      return;
    }
    if (e.pointerType !== 'mouse') return; // touch: the room itself isn't a control
    const p = { x: sp.x + this.camX, y: sp.y + this.camY }; // the spot in the room
    const t = this.tia;
    if (t && Math.abs(p.x - t.x) < TAP.aboveX && p.y < t.top - TAP.aboveY) { // above her head: jump
      this.jump = true;
      this.jumpId = e.pointerId;
      return;
    }
    const double = this.time - this.lastTap.t < TAP.double && Math.abs(p.x - this.lastTap.x) < 120;
    this.lastTap = { t: this.time, x: p.x };
    this.mouse = { id: e.pointerId, t: this.time, sx: sp.x };
    this.target = p.x;
    this.run = double;
  }

  moveTo(e) {
    if (this.mouse && e.pointerId === this.mouse.id) this.mouse.sx = this.toScreen(e.clientX, e.clientY).x;
    const id = this.pad.get(e.pointerId);
    if (id && id !== 'jump') { // a thumb sliding from ◀ to ▶ (or off the button) switches with it
      const b = this.band.hit(this.toScreen(e.clientX, e.clientY));
      const now = b && !b.option && b.id !== 'jump' ? b.id : null;
      if (now !== id) {
        this.band.press(id, false);
        if (now) { this.pad.set(e.pointerId, now); this.band.press(now, true); this.padSince[now] = this.time; }
        else this.pad.delete(e.pointerId);
      }
    }
  }

  up(e) {
    if (e.pointerId === this.jumpId) this.jumpId = null;
    if (this.mouse && e.pointerId === this.mouse.id) this.mouse = null; // the target stays: she finishes the trip
    const id = this.pad.get(e.pointerId);
    if (id) { this.band.press(id, false); this.pad.delete(e.pointerId); }
  }

  // called once per physics step, before the game reads the input
  step(dt) {
    this.time += dt;
    if (this.mouse) {
      if (this.time - this.mouse.t > TAP.hold) this.run = true; // held: run, following the pointer
      this.target = this.mouse.sx + this.camX;
    }
    const held = new Set(this.pad.values());
    const padDir = held.has('right') - held.has('left');
    if (padDir) {
      const since = this.padSince[padDir > 0 ? 'right' : 'left'];
      this.run = this.padRun || this.time - since > TAP.holdRun;
    }
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const keyDir = right - left;
    if (keyDir) this.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.heldDir = keyDir || padDir;
    if (this.heldDir) this.target = null;
    this.jumpHeld = this.jumpId !== null || this.keys.has('Space') || this.keys.has('ArrowUp') || this.keys.has('KeyW');
  }

  // where she wants to go: -1, 0 or 1, given her x
  dir(x, arrive) {
    if (this.heldDir) return this.heldDir;
    if (this.target === null) return 0;
    const d = this.target - x;
    if (Math.abs(d) <= arrive) { if (!this.mouse) this.target = null; return 0; }
    return Math.sign(d);
  }

  // after a bump: forget the trip and let go of a held mouse button (held keys and band buttons
  // stay held: the player is pressing them)
  stop() { this.target = null; this.run = false; this.mouse = null; }

  endStep() { this.jump = false; this.any = false; }
}
