// Keyboard state: held keys plus "pressed this step" edges. Actions, not keys, so remapping and
// gamepad/touch support later only touch this file.
const BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyX'],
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
