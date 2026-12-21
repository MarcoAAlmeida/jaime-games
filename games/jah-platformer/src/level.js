import { Container, Graphics } from 'pixi.js';

// A level is a JSON file with rows of characters:
//   '#' solid ground   '=' solid platform top (drawn lighter)   'P' player start   '.' empty
// More tile kinds (one-way platforms, spikes, coins) go into TILES and the draw code.
const TILES = {
  '#': { solid: true, color: 0x5a3e5d, top: 0x8a5a7a },
  '=': { solid: true, color: 0x7a5a3a, top: 0xc89a5a },
};

export class Level {
  constructor(data) {
    this.tile = data.tileSize;
    this.rows = data.rows;
    this.h = this.rows.length;
    this.w = Math.max(...this.rows.map((r) => r.length));
    this.widthPx = this.w * this.tile;
    this.heightPx = this.h * this.tile;
    this.spawn = { x: this.tile * 2, y: this.tile * 2 };
    this.rows.forEach((row, ty) => {
      const tx = row.indexOf('P');
      if (tx >= 0) this.spawn = { x: (tx + 0.5) * this.tile, y: (ty + 1) * this.tile };
    });
    this.view = this.draw();
  }

  at(tx, ty) {
    if (tx < 0 || tx >= this.w) return '#'; // walls at the level edges
    if (ty < 0) return '.';
    if (ty >= this.h) return '.';
    return this.rows[ty][tx] ?? '.';
  }

  solid(tx, ty) {
    return TILES[this.at(tx, ty)]?.solid ?? false;
  }

  draw() {
    const c = new Container();
    const g = new Graphics();
    const t = this.tile;
    for (let ty = 0; ty < this.h; ty++) {
      for (let tx = 0; tx < this.w; tx++) {
        const kind = TILES[this.at(tx, ty)];
        if (!kind) continue;
        g.rect(tx * t, ty * t, t, t).fill(kind.color);
        if (!this.solid(tx, ty - 1)) g.rect(tx * t, ty * t, t, 3).fill(kind.top);
      }
    }
    c.addChild(g);
    return c;
  }
}
