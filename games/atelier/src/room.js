import { Container, Graphics, Text } from 'pixi.js';

// Room 1, "the sewing table", written in code for now (a Tiled map replaces this later).
// Solids are boxes she can stand on; running into a side stops her until she jumps.
export const ROOM1 = {
  width: 2880, // three screens
  floor: 470,
  solids: [
    { kind: 'spool', x: 620, w: 110, h: 90, color: 0xe86a7f },
    { kind: 'thimble', x: 1050, w: 80, h: 70 },
    { kind: 'spool', x: 1330, w: 100, h: 150, color: 0x6fa8dc },
    { kind: 'ruler', x: 1430, y: 320, w: 300, h: 18 },
    { kind: 'spool', x: 1730, w: 100, h: 150, color: 0xf2b04a },
    { kind: 'thimble', x: 2150, w: 80, h: 70 },
    { kind: 'spool', x: 2330, w: 120, h: 110, color: 0x5ec8a8 },
  ],
  buttons: [
    { x: 675, y: 330, color: 0xf39ab0 },
    { x: 1580, y: 250, color: 0xffd23f },
    { x: 2390, y: 300, color: 0x5ec8a8 },
  ],
  goal: { x: 2700 },
};

export class Room {
  constructor(data) {
    this.data = data;
    this.width = data.width;
    this.floor = data.floor;
    // collision boxes: x, y (top), w, h
    this.boxes = data.solids.map((s) => ({ x: s.x, y: s.y ?? data.floor - s.h, w: s.w, h: s.h }));
    this.boxes.push({ x: -200, y: data.floor, w: data.width + 400, h: 200 }); // the table top
    this.view = new Container();
    this.back = new Container(); // drawn behind the world, scrolls slower (parallax)
    this.drawBack();
    this.drawTable();
    data.solids.forEach((s) => this.view.addChild(this.drawSolid(s)));
    this.buttons = data.buttons.map((b) => {
      const g = new Graphics().circle(0, 0, 14).fill(b.color);
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([dx, dy]) => g.circle(dx, dy, 2.4).fill({ color: 0x000000, alpha: 0.3 }));
      g.position.set(b.x, b.y);
      this.view.addChild(g);
      return { ...b, view: g, got: false };
    });
    this.goal = this.drawGoal(data.goal.x);
  }

  drawBack() {
    const g = new Graphics();
    const w = this.width * 0.6 + 960;
    g.rect(0, 0, w, 540).fill(0xf7e3d4);
    for (let x = 0; x < w; x += 96) g.rect(x, 0, 48, 540).fill(0xf3d9c9); // striped wallpaper
    for (let x = 500; x < w; x += 1100) { // windows
      g.roundRect(x, 50, 220, 170, 8).fill(0xffffff);
      g.roundRect(x + 12, 62, 196, 146, 4).fill(0xbfe3f2);
      g.rect(x + 108, 62, 4, 146).fill(0xffffff).rect(x + 12, 133, 196, 4).fill(0xffffff);
    }
    this.back.addChild(g);
  }

  drawTable() {
    const g = new Graphics().rect(-200, this.floor, this.width + 400, 200).fill(0xb07a52);
    for (let x = 0; x < this.width; x += 120) g.rect(x, this.floor, 3, 200).fill(0x9a6844);
    g.rect(-200, this.floor, this.width + 400, 4).fill(0xc99068);
    this.view.addChild(g);
  }

  drawSolid(s) {
    const y = s.y ?? this.floor - s.h;
    const g = new Graphics();
    if (s.kind === 'spool') {
      g.roundRect(s.x, y, s.w, 14, 4).fill(0xd9b38c);
      g.rect(s.x + 8, y + 14, s.w - 16, s.h - 28).fill(s.color);
      for (let k = y + 18; k < y + s.h - 16; k += 7) g.rect(s.x + 8, k, s.w - 16, 2).fill({ color: 0xffffff, alpha: 0.25 });
      g.roundRect(s.x, y + s.h - 14, s.w, 14, 4).fill(0xd9b38c);
    } else if (s.kind === 'thimble') {
      g.roundRect(s.x, y, s.w, s.h, 14).fill(0xc9ccd3);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.circle(s.x + 14 + i * 17, y + 16 + j * 17, 3).fill(0xaeb2bb);
    } else if (s.kind === 'ruler') {
      g.roundRect(s.x, y, s.w, s.h, 3).fill(0xf2d36b);
      for (let x = s.x + 4; x < s.x + s.w - 2; x += 12) g.rect(x, y, 2, (x - s.x) % 24 < 12 ? 9 : 5).fill(0x8a6d1f);
    }
    return g;
  }

  drawGoal(x) {
    const c = new Container();
    const g = new Graphics();
    g.rect(x, this.floor - 150, 6, 150).fill(0x8a6d1f); // a pin standing up, holding the pattern
    g.roundRect(x - 40, this.floor - 150, 90, 70, 4).fill(0xfff6e0).stroke({ color: 0xd9b38c, width: 3 });
    for (let i = 0; i < 3; i++) g.rect(x - 30, this.floor - 136 + i * 16, 70, 3).fill({ color: 0xe86a7f, alpha: 0.6 });
    c.addChild(g);
    const t = new Text({ text: 'pattern', style: { fontFamily: 'system-ui', fontSize: 14, fill: 0x8a6d1f } });
    t.position.set(x - 25, this.floor - 76);
    c.addChild(t);
    this.view.addChild(c);
    return { x, view: c };
  }
}
