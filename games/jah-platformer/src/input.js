// Keyboard and touch state: held keys plus "pressed this step" edges. Actions, not keys, so
// remapping only touches this file. A touch button acts as a key of its own ('Touch' + action).
const BINDINGS = {
  left: ['ArrowLeft', 'KeyA', 'Touchleft'],
  right: ['ArrowRight', 'KeyD', 'Touchright'],
  jump: ['Space', 'KeyW', 'ArrowUp', 'Touchjump'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyX', 'Touchdash'],
  debug: ['F2'],
};

export class Input {
  constructor() {
    this.held = new Set();
    this.pressedKeys = new Set();
    addEventListener('keydown', (e) => {
      if (Object.values(BINDINGS).some((k) => k.includes(e.code))) e.preventDefault();
      if (!e.repeat) this.pressedKeys.add(e.code);
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
  }

  // On-screen buttons with data-action="left|right|jump|dash". Each finger is followed while it
  // stays down, so sliding from one button to the next (left to right) switches between them.
  bindTouch(buttons) {
    const fingers = new Map(); // pointerId -> key
    const at = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-action]');
    const set = (id, el) => {
      const before = fingers.get(id);
      const key = el ? 'Touch' + el.dataset.action : undefined;
      if (key === before) return;
      if (before) {
        fingers.delete(id);
        if (![...fingers.values()].includes(before)) this.held.delete(before);
      }
      if (key) {
        fingers.set(id, key);
        this.held.add(key);
        this.pressedKeys.add(key);
      }
      for (const b of buttons) b.classList.toggle('down', [...fingers.values()].includes('Touch' + b.dataset.action));
    };
    for (const b of buttons) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.releasePointerCapture?.(e.pointerId); // so pointermove reports the button under the finger
        set(e.pointerId, b);
      });
    }
    addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) set(e.pointerId, at(e)); });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => set(e.pointerId, undefined));
    addEventListener('blur', () => { for (const id of [...fingers.keys()]) set(id, undefined); });
  }

  down(action) {
    return BINDINGS[action].some((k) => this.held.has(k));
  }

  pressed(action) {
    return BINDINGS[action].some((k) => this.pressedKeys.has(k));
  }

  // call once at the end of each physics step
  endStep() {
    this.pressedKeys.clear();
  }
}
