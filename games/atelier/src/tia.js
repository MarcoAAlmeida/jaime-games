import { AnimatedSprite, Container, Graphics } from 'pixi.js';
import { STEP, TIA } from './config.js';

// Tia: physics body, state and sprite. She runs right on her own once started; the only input
// is the tap (jump, hold for higher). States: idle (before the start and at the goal), run,
// jump (going up), fall, land.
export class Tia {
  constructor(anims, room) {
    this.anims = anims; // { name: { textures, fps, loop } }
    this.room = room;
    this.view = new Container();
    this.sprite = new AnimatedSprite(anims.idle.textures);
    this.sprite.anchor.set(0.5, 1); // feet at the bottom centre
    this.view.addChild(this.sprite);
    this.hitbox = new Graphics().rect(-TIA.box.w / 2, -TIA.box.h, TIA.box.w, TIA.box.h).stroke({ color: 0x00ff88, width: 1 });
    this.hitbox.visible = false;
    this.view.addChild(this.hitbox);
    this.reset();
  }

  reset() {
    this.x = 200; this.y = this.room.floor;
    this.vx = 0; this.vy = 0;
    this.onGround = true;
    this.running = false;
    this.done = false;
    this.coyote = 0; this.buffer = 0;
    this.state = ''; this.setState('idle');
  }

  setState(s) {
    if (s === this.state) return;
    this.state = s;
    const a = this.anims[s] ?? this.anims.run ?? this.anims.idle;
    this.sprite.textures = a.textures;
    this.sprite.animationSpeed = a.fps / 60;
    this.sprite.loop = a.loop !== false;
    this.sprite.gotoAndPlay(0);
  }

  update(input) {
    if (!this.running && !this.done && input.pressed) { this.running = true; return; } // first tap starts the run
    if (input.pressed) this.buffer = TIA.jumpBuffer;
    else this.buffer = Math.max(0, this.buffer - STEP);
    this.coyote = this.onGround ? TIA.coyoteTime : Math.max(0, this.coyote - STEP);

    const target = this.running ? TIA.runSpeed : 0;
    const dv = TIA.accel * STEP;
    this.vx = Math.abs(target - this.vx) <= dv ? target : this.vx + Math.sign(target - this.vx) * dv;

    if (this.running && this.buffer > 0 && this.coyote > 0) {
      this.vy = -TIA.jumpSpeed;
      this.buffer = 0; this.coyote = 0; this.onGround = false;
    }
    if (this.vy < 0 && !input.held) this.vy *= TIA.jumpCut ** (STEP * 20); // let go early: lower jump
    this.vy = Math.min(TIA.maxFall, this.vy + TIA.gravity * STEP);

    this.moveX(this.vx * STEP);
    const wasGround = this.onGround;
    this.moveY(this.vy * STEP);

    if (this.done) this.setState('idle');
    else if (!this.onGround) this.setState(this.vy < 0 ? 'jump' : 'fall');
    else if (!wasGround && this.anims.land) this.setState('land');
    else if (this.state === 'land' && this.sprite.playing) { /* let the landing finish */ }
    else this.setState(this.running ? 'run' : 'idle');
  }

  box(x = this.x, y = this.y) {
    return { x: x - TIA.box.w / 2, y: y - TIA.box.h, w: TIA.box.w, h: TIA.box.h };
  }

  hits(b) {
    return this.room.boxes.filter((s) => b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y);
  }

  moveX(dx) {
    this.x += dx;
    for (const s of this.hits(this.box())) { // ran into the side of something: stop at it
      if (dx > 0) this.x = s.x - TIA.box.w / 2; else if (dx < 0) this.x = s.x + s.w + TIA.box.w / 2;
      this.vx = 0;
    }
  }

  moveY(dy) {
    this.y += dy;
    this.onGround = false;
    for (const s of this.hits(this.box())) {
      if (dy >= 0) { this.y = s.y; this.vy = 0; this.onGround = true; } // landed on top
      else { this.y = s.y + s.h + TIA.box.h; this.vy = 0; } // bumped the head
    }
  }

  render() {
    this.view.position.set(Math.round(this.x), Math.round(this.y));
  }
}
