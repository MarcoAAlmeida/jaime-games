import { Container, Graphics } from 'pixi.js';

// The room comes from a Tiled map (public/maps/room.tmj; open it in Tiled to edit). It has no
// tiles yet, only object layers:
//   solids   rectangles with a type: books, spool, thimble, shelf (a shelf is one-way: she jumps up
//            through it and lands on top); a "color" property tints spools
//   buttons  points with a "color" property: the buttons to collect
//   spawn    one point: where Tia starts
// Map properties: floor (y of the table top), wallLeft and wallRight (inner faces of the end walls).
// The game draws each type itself; collisions only use the rectangles.
export function fromTiled(map) {
  const prop = (o, name, fallback) => o.properties?.find((p) => p.name === name)?.value ?? fallback;
  const layer = (name) => map.layers.find((l) => l.name === name)?.objects ?? [];
  const color = (o, fallback) => {
    const v = prop(o, 'color'); // Tiled writes #AARRGGBB
    return v ? parseInt(v.slice(-6), 16) : fallback;
  };
  const spawn = layer('spawn')[0];
  return {
    width: map.width * map.tilewidth,
    floor: prop(map, 'floor', 480),
    walls: { left: prop(map, 'wallLeft', 40), right: prop(map, 'wallRight', map.width * map.tilewidth - 40) },
    solids: layer('solids').map((o) => ({ kind: o.type ?? o.class, x: o.x, y: o.y, w: o.width, h: o.height, color: color(o, 0xe86a7f) })),
    buttons: layer('buttons').map((o) => ({ x: o.x, y: o.y, color: color(o, 0xf39ab0) })),
    spawn: spawn ? { x: spawn.x, y: spawn.y } : { x: 480, y: prop(map, 'floor', 480) },
  };
}

export const PARALLAX = 0.5; // the back wall moves at half the camera's speed

export class Room {
  constructor(data, view) {
    this.data = data;
    this.width = data.width;
    this.floor = data.floor;
    this.spawn = data.spawn;
    const { left, right } = data.walls;
    // solid boxes; walls are marked so a bump or a slide knows what it touched
    this.boxes = [
      { x: -200, y: data.floor, w: data.width + 400, h: 200 }, // table top
      { x: -200, y: -400, w: left + 200, h: data.floor + 400, wall: true },
      { x: right, y: -400, w: data.width - right + 200, h: data.floor + 400, wall: true },
      { x: -200, y: -500, w: data.width + 400, h: 400 }, // a lid, so she can't leave the room upward
      ...data.solids.map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h, oneWay: s.kind === 'shelf', wall: s.h >= 150 })),
    ];
    this.back = new Container(); // behind everything, scrolls slower (parallax)
    this.view = new Container(); // the world: scrolls with the camera
    this.drawBack(view);
    this.drawTable();
    data.solids.forEach((s) => this.view.addChild(this.drawSolid(s)));
    this.drawWalls();
    this.buttons = data.buttons.map((b) => {
      const g = new Graphics().circle(0, 0, 13).fill(b.color);
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([dx, dy]) => g.circle(dx, dy, 2.3).fill({ color: 0x000000, alpha: 0.3 }));
      g.position.set(b.x, b.y);
      this.view.addChild(g);
      return { ...b, view: g, got: false };
    });
  }

  drawBack(view) {
    const g = new Graphics();
    const w = (this.width - view.maxWidth) * PARALLAX + view.maxWidth + 200; // wide enough for the widest view
    g.rect(0, 0, w, view.height).fill(0xf7e3d4);
    for (let x = 0; x < w; x += 96) g.rect(x, 0, 48, view.height).fill(0xf3d9c9); // striped wallpaper
    for (let x = 300; x < w - 200; x += 640) { // windows
      g.roundRect(x, 40, 220, 170, 8).fill(0xffffff);
      g.roundRect(x + 12, 52, 196, 146, 4).fill(0xbfe3f2);
      g.rect(x + 108, 52, 4, 146).fill(0xffffff).rect(x + 12, 123, 196, 4).fill(0xffffff);
    }
    for (let x = 620; x < w - 100; x += 640) { // a hanging dress pattern between the windows
      g.rect(x + 40, 60, 2, 30).fill(0x8a6d1f);
      g.roundRect(x, 90, 82, 110, 6).fill(0xfff6e0).stroke({ color: 0xd9b38c, width: 3 });
      for (let i = 0; i < 4; i++) g.rect(x + 12, 106 + i * 20, 58, 3).fill({ color: 0xe86a7f, alpha: 0.5 });
    }
    this.back.addChild(g);
  }

  drawTable() {
    const g = new Graphics();
    g.rect(-200, this.floor, this.width + 400, 80).fill(0xb07a52);
    for (let x = 60; x < this.width; x += 120) g.rect(x, this.floor, 3, 80).fill(0x9a6844);
    g.rect(-200, this.floor, this.width + 400, 4).fill(0xc99068);
    this.view.addChild(g);
  }

  drawWalls() {
    // the ends of the table: the sides of a big sewing box, wooden panels
    const { left, right } = this.data.walls;
    const g = new Graphics();
    for (const [x, w] of [[-200, left + 200], [right, this.width - right + 200]]) {
      g.rect(x, -100, w, this.floor + 100).fill(0xa86f48);
      for (let y = 20; y < this.floor; y += 60) g.rect(x + 6, y, w - 12, 3).fill(0x8f5c3a);
    }
    g.rect(left - 4, 0, 4, this.floor).fill(0xc99068).rect(right, 0, 4, this.floor).fill(0xc99068); // inner edges catch the light
    this.view.addChild(g);
  }

  drawSolid(s) {
    const g = new Graphics();
    const { x, y, w, h } = s;
    if (s.kind === 'spool') {
      g.roundRect(x - 6, y, w + 12, 14, 4).fill(0xd9b38c);
      g.rect(x + 4, y + 14, w - 8, h - 28).fill(s.color);
      for (let k = y + 18; k < y + h - 16; k += 7) g.rect(x + 4, k, w - 8, 2).fill({ color: 0xffffff, alpha: 0.25 });
      g.roundRect(x - 6, y + h - 14, w + 12, 14, 4).fill(0xd9b38c);
    } else if (s.kind === 'thimble') {
      g.roundRect(x, y, w, h, 14).fill(0xc9ccd3);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.circle(x + 16 + i * 19, y + 18 + j * 19, 3).fill(0xaeb2bb);
    } else if (s.kind === 'shelf') { // a ruler laid across, held up by two pins
      g.rect(x + 20, y + h, 4, this.floor - y - h).fill(0x8a6d1f);
      g.rect(x + w - 24, y + h, 4, this.floor - y - h).fill(0x8a6d1f);
      g.roundRect(x, y, w, h, 3).fill(0xf2d36b);
      for (let k = x + 4; k < x + w - 2; k += 12) g.rect(k, y, 2, (k - x) % 24 < 12 ? 8 : 5).fill(0x8a6d1f);
    } else if (s.kind === 'books') { // a stack of fabric-covered pattern books
      const cols = [0x7fb7a4, 0xe8a87c, 0x9d8ec7, 0xe86a7f, 0xf2d36b];
      let k = 0;
      for (let yy = y; yy < y + h; yy += 22, k++) {
        const inset = (k % 2) * 4;
        g.roundRect(x + inset - 2, yy, w - inset, Math.min(21, y + h - yy), 3).fill(cols[k % cols.length]);
        g.rect(x + inset + 2, yy + 9, w - inset - 8, 2).fill({ color: 0xffffff, alpha: 0.35 });
      }
    }
    return g;
  }
}
