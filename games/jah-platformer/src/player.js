import { AnimatedSprite, Container, Graphics } from 'pixi.js';
import { PLAYER as P, STEP } from './config.js';

// The player: physics body + state machine + sprite.
// States: idle, run, jump, fall, dash. The animation for each state comes from the atlas
// (anim.json via sheet.data.boterie); a missing animation falls back to idle.
export class Player {
  constructor(sheet, level) {
    this.level = level;
    this.sheet = sheet;
    this.anims = sheet.data.boterie?.animations ?? {};
    this.x = level.spawn.x; // feet, centre
    this.y = level.spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.coyote = 0;
    this.buffer = 0;
    this.dashLeft = 0;
    this.dashCool = 0;
    this.airDashes = P.airDashes;
    this.state = 'idle';
    this.time = 0;

    this.view = new Container();
    this.sprite = new AnimatedSprite(sheet.animations.idle);
    this.sprite.anchor.set(0.5, 1);
    this.view.addChild(this.sprite);
    this.hitbox = new Graphics().rect(-P.box.w / 2, -P.box.h, P.box.w, P.box.h).stroke({ color: 0x00ff88, width: 1 });
    this.hitbox.visible = false;
    this.view.addChild(this.hitbox);
    this.play('idle');
  }

  respawn() {
    this.x = this.level.spawn.x;
    this.y = this.level.spawn.y;
    this.vx = this.vy = 0;
    this.dashLeft = 0;
  }

  play(name) {
    const textures = this.sheet.animations[name] ?? this.sheet.animations.idle;
    const cfg = this.anims[name] ?? {};
    const fps = cfg.fps ?? this.sheet.data.boterie?.fps ?? 10;
    this.sprite.textures = textures;
    this.sprite.animationSpeed = fps / 60;
    this.sprite.loop = cfg.loop ?? true;
    this.sprite.gotoAndPlay(0);
  }

  setState(s) {
    if (s === this.state) return;
    this.state = s;
    this.time = 0;
    this.play(s);
  }

  update(input) {
    const dt = STEP;
    this.time += dt;
    const dir = (input.down('right') ? 1 : 0) - (input.down('left') ? 1 : 0);
    if (dir) this.facing = dir;

    // timers
    this.coyote = this.onGround ? P.coyoteTime : Math.max(0, this.coyote - dt);
    this.buffer = input.pressed('jump') ? P.jumpBuffer : Math.max(0, this.buffer - dt);
    this.dashCool = Math.max(0, this.dashCool - dt);

    // dash: fixed speed, no gravity, for dashTime
    if (input.pressed('dash') && this.dashCool === 0 && this.dashLeft === 0 && (this.onGround || this.airDashes > 0)) {
      if (!this.onGround) this.airDashes--;
      this.dashLeft = P.dashTime;
      this.dashCool = P.dashCooldown;
      this.vy = 0;
    }
    if (this.dashLeft > 0) {
      this.dashLeft = Math.max(0, this.dashLeft - dt);
      this.vx = this.facing * P.dashSpeed;
      this.vy = 0;
    } else {
      // run: accelerate towards the target speed
      const target = dir * P.runSpeed;
      const accel = (this.onGround ? P.accelGround : P.accelAir) * dt;
      this.vx += Math.max(-accel, Math.min(accel, target - this.vx));
      // gravity, jump, variable jump height
      this.vy = Math.min(P.maxFall, this.vy + P.gravity * dt);
      if (this.buffer > 0 && this.coyote > 0) {
        this.vy = -P.jumpSpeed;
        this.buffer = 0;
        this.coyote = 0;
      }
      if (!input.down('jump') && this.vy < 0) this.vy *= P.jumpCut ** (dt * 60 / 4);
    }

    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    if (this.onGround) this.airDashes = P.airDashes;

    // state from physics
    let s;
    if (this.dashLeft > 0) s = 'dash';
    else if (!this.onGround) s = this.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(this.vx) > 10) s = 'run';
    else s = 'idle';
    this.setState(s);
  }

  // Collision: move one axis at a time and push out of solid tiles.
  bounds(x = this.x, y = this.y) {
    return { l: x - P.box.w / 2, r: x + P.box.w / 2, t: y - P.box.h, b: y };
  }

  hits(x, y) {
    const t = this.level.tile;
    const b = this.bounds(x, y);
    for (let ty = Math.floor(b.t / t); ty <= Math.floor((b.b - 0.01) / t); ty++)
      for (let tx = Math.floor(b.l / t); tx <= Math.floor((b.r - 0.01) / t); tx++)
        if (this.level.solid(tx, ty)) return { tx, ty };
    return null;
  }

  moveX(dx) {
    this.x += dx;
    const h = this.hits(this.x, this.y);
    if (!h) return;
    const t = this.level.tile;
    this.x = dx > 0 ? h.tx * t - P.box.w / 2 : (h.tx + 1) * t + P.box.w / 2;
    this.vx = 0;
    this.dashLeft = 0;
  }

  moveY(dy) {
    this.y += dy;
    this.onGround = false;
    const h = this.hits(this.x, this.y);
    if (!h) {
      // standing still on the ground: check one pixel below
      if (dy === 0 && this.hits(this.x, this.y + 1)) this.onGround = true;
      return;
    }
    const t = this.level.tile;
    if (dy > 0) {
      this.y = h.ty * t;
      this.onGround = true;
    } else {
      this.y = (h.ty + 1) * t + P.box.h;
    }
    this.vy = 0;
  }

  // drawing, once per rendered frame
  render() {
    this.view.position.set(Math.round(this.x), Math.round(this.y));
    this.sprite.scale.x = this.facing;
    // code-driven motion on top of the frames (anim.json "motion").
    // Whole pixels only: scaling pixel art makes rows of pixels jump.
    const motion = this.anims[this.state]?.motion;
    this.sprite.y = motion === 'breathe' && Math.sin(this.time * 2 * Math.PI * 0.5) > 0.3 ? -1 : 0;
  }
}
