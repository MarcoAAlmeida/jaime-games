import { Container, Graphics, Text } from 'pixi.js';
import { BAND } from './config.js';

// The UI band along the bottom of the screen: the front of the sewing table's drawer. The room
// is drawn above it and never covered. Left: walk buttons. Right: jump. Middle: the button count,
// a message line (later: dialogue and choices) and small option buttons.
// Buttons are fabric buttons; each has a hit box in screen pixels, so input.js can tell which
// one a finger is on (several fingers at once: walk and jump together).
const WOOD = 0xa86f48, WOOD_DARK = 0x8f5c3a, WOOD_LIGHT = 0xc99068;

export class Band {
  constructor() {
    this.view = new Container();
    this.bg = new Graphics();
    this.view.addChild(this.bg);
    this.buttons = {}; // id -> { box, g, pressed }
    this.add('left', 42, '◀');
    this.add('right', 42, '▶');
    this.add('jump', 46, 'jump');
    this.count = this.text(20, 0xfff6e0);
    this.say = this.text(17, 0xfff6e0);
    this.option = this.addOption('slide', '');
  }

  text(size, fill) {
    const t = new Text({ text: '', style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: size, fill } });
    this.view.addChild(t);
    return t;
  }

  add(id, r, label) {
    const g = new Container();
    const disc = new Graphics();
    const t = new Text({ text: label, style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: label.length > 1 ? 20 : 30, fill: 0x5a3d2b } });
    t.anchor.set(0.5);
    g.addChild(disc, t);
    this.view.addChild(g);
    this.buttons[id] = { id, r, g, disc, label: t, box: null, pressed: false };
  }

  addOption(id, label) {
    const g = new Container();
    const pill = new Graphics();
    const t = new Text({ text: label, style: { fontFamily: 'system-ui', fontWeight: 'bold', fontSize: 14, fill: 0x5a3d2b } });
    g.addChild(pill, t);
    this.view.addChild(g);
    const b = { id, g, pill, label: t, box: null, pressed: false, option: true };
    this.buttons[id] = b;
    return b;
  }

  drawDisc(b) {
    const { r } = b, d = b.disc, p = b.pressed;
    d.clear();
    d.circle(0, 4, r).fill(WOOD_DARK); // shadow under the button
    d.circle(0, p ? 3 : 0, r).fill(p ? 0xe7889f : 0xf39ab0); // a pink fabric-covered button
    d.circle(0, p ? 3 : 0, r - 7).stroke({ color: 0xd66e8c, width: 3 });
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) d.circle(dx * r * 0.62, dy * r * 0.62 + (p ? 3 : 0), 3).fill({ color: 0x96465f, alpha: 0.5 });
    b.label.y = p ? 3 : 0;
  }

  drawOption(b) {
    const w = b.label.width + 24, h = 30;
    b.pill.clear().roundRect(0, b.pressed ? 2 : 0, w, h, 10).fill(0xfff6e0).stroke({ color: WOOD_DARK, width: 2 });
    b.label.position.set(12, (b.pressed ? 2 : 0) + 7);
    b.box = { x: b.g.x - 6, y: b.g.y - 6, w: w + 12, h: h + 12 };
  }

  // lay out for the current view width; the band covers y = height - BAND .. height
  layout(view) {
    const top = view.height - BAND, w = view.width;
    this.top = top;
    const g = this.bg.clear();
    g.rect(0, top, w, BAND).fill(WOOD);
    g.rect(0, top, w, 5).fill(WOOD_LIGHT); // the table's edge
    g.rect(0, top + 5, w, 3).fill(WOOD_DARK);
    for (let y = top + 30; y < view.height; y += 26) g.rect(0, y, w, 2).fill({ color: WOOD_DARK, alpha: 0.5 }); // grain
    // the drawer: a recessed panel in the middle with a brass pull
    const px = 260, pw = w - 2 * px;
    g.roundRect(px, top + 14, pw, BAND - 26, 8).fill(0x9a6340).stroke({ color: WOOD_DARK, width: 3 });
    g.roundRect(w / 2 - 22, view.height - 18, 44, 7, 3).fill(0xd9b36b);
    const cy = top + BAND / 2 + 2;
    const place = (b, x) => {
      b.g.position.set(x, cy);
      b.box = { x: x - b.r - 14, y: top, w: 2 * b.r + 28, h: BAND }; // generous: the whole band height
      this.drawDisc(b);
    };
    place(this.buttons.left, 70);
    place(this.buttons.right, 180);
    place(this.buttons.jump, w - 90);
    this.count.position.set(px + 18, top + 22);
    this.say.position.set(px + 18, top + 56);
    this.option.g.position.set(px + pw - this.option.label.width - 42, top + 20);
    this.drawOption(this.option);
  }

  hit(p) {
    return Object.values(this.buttons).find((b) => b.box && p.x >= b.box.x && p.x <= b.box.x + b.box.w && p.y >= b.box.y && p.y <= b.box.y + b.box.h);
  }

  press(id, on) {
    const b = this.buttons[id];
    if (!b || b.pressed === on) return;
    b.pressed = on;
    if (b.option) this.drawOption(b); else this.drawDisc(b);
  }

  setOption(label) {
    if (this.option.label.text === label) return;
    this.option.label.text = label;
    this.drawOption(this.option);
  }
}
