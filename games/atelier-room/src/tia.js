import { AnimatedSprite, Container, Graphics } from 'pixi.js';
import { STEP, TIA } from './config.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = ([a, b]) => a + Math.random() * (b - a);
const TURNS = ['turn-front-1', 'turn-front-2', 'turn-back-1', 'turn-back-2', 'turn-back-3'];
const EXTRAS = ['yawn', 'look', 'smooth', 'sway'];

// Tia: physics body, state machine and sprite. Every animation exists for both directions
// (suffix -e / -w); the sprite is never mirrored, because the rose sits on one side of her head.
// States: idle, extra, walk, run, turn, rise, fall, land, slide, bump.
export class Tia {
  constructor(anims, room) {
    this.anims = anims; // name -> { textures, fps, loop, ax, x0, x1, w }
    this.room = room;
    this.view = new Container();
    this.sprite = new AnimatedSprite(anims['idle-e-1'].textures);
    this.view.addChild(this.sprite);
    this.hitbox = new Graphics().rect(-TIA.box.w / 2, -TIA.box.h, TIA.box.w, TIA.box.h).stroke({ color: 0x00aa66, width: 1 });
    this.hitbox.visible = false;
    this.view.addChild(this.hitbox);
    this.slideStyle = 'away'; // 'away': back to the wall; 'face': clinging, facing it
    this.reset();
  }

  reset() {
    this.x = this.room.spawn.x; this.y = this.room.spawn.y;
    this.vx = 0; this.vy = 0;
    this.face = 1; // 1 = E, -1 = W
    this.onGround = true;
    this.coyote = 0;
    this.lock = 0; // steering ignored after a wall jump
    this.jumpKind = 'jump'; // 'leap' when she jumped while running
    this.wallSide = 0; // while sliding: -1 wall on her left, 1 on her right
    this.stuck = 0; // the wall she flew into, until she leaves it
    this.nextExtra = between(TIA.idleExtraAfter);
    this.idleTime = 0;
    this.state = ''; this.go('idle');
  }

  get d() { return this.face > 0 ? 'e' : 'w'; }
  get top() { return this.y - TIA.box.h; }

  // switch state and animation; anim defaults to the state's own for her current direction
  go(state, anim) {
    const name = anim ?? (state === 'idle' ? `idle-${this.d}-${1 + Math.floor(Math.random() * 3)}` : `${state}-${this.d}`);
    if (state === this.state && name === this.animName) return;
    this.state = state;
    this.play(name);
  }

  play(name, reverse = false) {
    const a = this.anims[name];
    this.animName = name;
    this.anim = a;
    this.sprite.textures = reverse ? [...a.textures].reverse() : a.textures;
    this.sprite.animationSpeed = a.fps / 60;
    this.sprite.loop = a.loop;
    this.sprite.anchor.set(a.ax / a.w, 1); // her body centre on x, feet on y
    this.sprite.gotoAndPlay(0);
  }

  get animDone() { return !this.sprite.loop && !this.sprite.playing; }

  jumpAnim(part) { return `${this.jumpKind}-${part}-${this.d}`; }

  update(input) {
    const want = this.lock > 0 ? 0 : input.dir(this.x, TIA.arrive);
    this.lock = Math.max(0, this.lock - STEP);
    this.coyote = this.onGround ? TIA.coyoteTime : Math.max(0, this.coyote - STEP);
    const s = this.state;

    // --- states that hold her for a moment
    if (s === 'bump') { // knocked back from a wall; then turn and walk back the way she came
      this.vx *= 0.9;
      if (this.animDone) {
        input.target = this.x - this.face * TIA.bump.back;
        input.run = false;
        this.startTurn();
      }
      return this.physics(input);
    }
    if (s === 'turn') {
      this.vx *= 0.8;
      if (input.jump && this.coyote > 0) { this.face = -this.face; this.jump(); }
      else if (this.animDone) { this.face = -this.face; this.go('idle'); }
      return this.physics(input);
    }

    // --- jumping
    if (input.jump) {
      if (s === 'slide') { // wall jump: kick off, away from the wall
        this.face = -this.wallSide;
        this.vx = this.face * TIA.wallJump.vx;
        this.vy = -TIA.wallJump.vy;
        this.lock = TIA.wallJump.lock;
        this.stuck = 0;
        input.target = null;
        this.jumpKind = 'jump';
        this.go('rise', this.jumpAnim('rise'));
        return this.physics(input);
      }
      if (this.coyote > 0) this.jump();
    }

    // --- steering
    if (s === 'slide' && want === -this.wallSide) { this.state = 'fall'; this.stuck = 0; } // let go of the wall
    if (want && want !== this.face && this.state !== 'slide') {
      if (this.onGround && s !== 'rise') return this.startTurn(), this.physics(input);
      this.face = want; // in the air she just faces the other way
    }
    const speed = input.run ? TIA.runSpeed : TIA.walkSpeed;
    const acc = (this.onGround ? TIA.accel : TIA.airAccel) * STEP;
    if (want || this.onGround) {
      const target = want * speed;
      this.vx = Math.abs(target - this.vx) <= acc ? target : this.vx + Math.sign(target - this.vx) * acc;
    }
    if (input.any && s === 'extra') this.go('idle');
    this.physics(input, want);
  }

  jump(auto = false) {
    this.autoJump = auto; // an automatic hop always goes full height (no finger to let go)
    this.jumpKind = Math.abs(this.vx) > TIA.walkSpeed + 30 ? 'leap' : 'jump';
    this.vy = -TIA.jumpSpeed;
    this.coyote = 0;
    this.onGround = false;
    this.go('rise', this.jumpAnim('rise'));
  }

  startTurn() {
    this.state = 'turn';
    // the turn clips go E -> W; W -> E plays them backwards (front stays front, back stays back)
    this.play(pick(TURNS), this.face < 0);
  }

  physics(input, want = 0) {
    if (this.vy < 0 && !input.jumpHeld && !this.autoJump && this.state === 'rise' && this.lock === 0) this.vy *= TIA.jumpCut ** (STEP * 20);
    this.vy = Math.min(this.state === 'slide' ? TIA.slideFall : TIA.maxFall, this.vy + TIA.gravity * STEP);

    const wasGround = this.onGround;
    const hitX = this.moveX(this.vx * STEP);
    this.moveY(this.vy * STEP);
    const s = this.state;

    // walked into something on the ground
    if (hitX && this.onGround && (s === 'walk' || s === 'run')) {
      if (hitX.wall) { this.vx = -this.face * TIA.bump.speed; input.stop(); this.go('bump'); return; }
      // a low box (spool, thimble): she hops onto it by herself, keeping her speed
      this.vx = this.face * (input.run ? TIA.runSpeed : TIA.walkSpeed);
      this.jump(true);
      return;
    }

    if (s === 'bump' || s === 'turn') return;

    if (!this.onGround) {
      // against a wall in the air, falling and still heading into it: slide
      const side = this.touchingWall();
      if (hitX && hitX.wall) this.stuck = side; // she flew into it (maybe still rising)
      if (!side) this.stuck = 0;
      if (side && this.vy > 0 && (want === side || this.state === 'slide' || this.stuck === side)) {
        if (this.state !== 'slide') {
          this.wallSide = side;
          this.face = this.slideStyle === 'away' ? -side : side;
          this.go('slide', `slide-${this.slideStyle}-${this.d}`);
        }
        return;
      }
      if (this.state === 'slide') this.state = 'fall';
      this.go(this.vy >= 0 ? 'fall' : 'rise', this.jumpAnim(this.vy >= 0 ? 'fall' : 'rise'));
      return;
    }

    if (!wasGround) { // just landed
      this.stuck = 0;
      if (s === 'slide') { input.stop(); want = 0; }
      if (!want) { this.vx = 0; this.go('land', this.jumpAnim('land')); return; }
    }
    if (s === 'land' && this.sprite.playing && !want) return;

    if (want) { this.go(input.run ? 'run' : 'walk'); this.idleTime = 0; return; }
    // standing: rotate the idle takes, and now and then play an extra
    if (s === 'extra') { if (this.animDone) { this.go('idle'); this.nextExtra = between(TIA.idleExtraAfter); } return; }
    if (s !== 'idle') { this.go('idle'); this.idleTime = 0; return; }
    this.idleTime += STEP;
    if (this.idleTime > this.nextExtra) { this.idleTime = 0; this.go('extra', `${pick(EXTRAS)}-${this.d}`); }
    else if (this.sprite.currentFrame === this.sprite.totalFrames - 1 && Math.random() < 0.02) this.go('idle');
  }

  box(x = this.x, y = this.y) {
    return { x: x - TIA.box.w / 2, y: y - TIA.box.h, w: TIA.box.w, h: TIA.box.h };
  }

  hits(b, solidOnly = true) {
    return this.room.boxes.filter((s) => (!solidOnly || !s.oneWay) && b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y);
  }

  touchingWall() {
    for (const side of [-1, 1]) {
      const b = this.box(this.x + side, this.y);
      if (this.hits(b).some((s) => s.wall)) return side;
    }
    return 0;
  }

  moveX(dx) {
    this.x += dx;
    let hit = null;
    for (const s of this.hits(this.box())) { // ran into the side of something: stop at it
      if (dx > 0) this.x = s.x - TIA.box.w / 2; else if (dx < 0) this.x = s.x + s.w + TIA.box.w / 2;
      this.vx = 0;
      hit = s;
    }
    return hit;
  }

  moveY(dy) {
    const before = this.y;
    this.y += dy;
    this.onGround = false;
    for (const s of this.hits(this.box(), false)) {
      if (s.oneWay && (dy < 0 || before > s.y)) continue; // shelves: only land on them from above
      if (dy >= 0) { this.y = s.y; this.vy = 0; this.onGround = true; } // landed on top
      else { this.y = s.y + s.h + TIA.box.h; this.vy = 0; } // bumped the head
    }
  }

  render() {
    this.view.position.set(Math.round(this.x), Math.round(this.y));
    this.sprite.x = 0;
    if (this.state === 'slide') { // hand and foot exactly on the wall
      const a = this.anim;
      const wallX = this.wallSide < 0 ? this.x - TIA.box.w / 2 : this.x + TIA.box.w / 2;
      const edge = this.wallSide < 0 ? a.x0 : a.x1;
      this.sprite.x = Math.round(wallX - (edge - a.ax) - this.x);
    }
  }
}
