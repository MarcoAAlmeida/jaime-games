// One action: tap. A touch or click anywhere, or Space / Up / W on a keyboard.
// "pressed" is true for one physics step after the tap starts; "held" while it lasts.
const KEYS = ['Space', 'ArrowUp', 'KeyW'];

export class Input {
  constructor(target) {
    this.held = false;
    this.pressed = false;
    this.pointers = new Set();
    this.keys = new Set();
    const update = () => { this.held = this.pointers.size > 0 || this.keys.size > 0; };
    target.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pointers.add(e.pointerId); this.pressed = true; update(); });
    const up = (e) => { this.pointers.delete(e.pointerId); update(); };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) this.pressed = true;
      this.keys.add(e.code); update();
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); update(); });
    addEventListener('blur', () => { this.pointers.clear(); this.keys.clear(); update(); });
  }

  // call once at the end of each physics step
  endStep() { this.pressed = false; }
}
