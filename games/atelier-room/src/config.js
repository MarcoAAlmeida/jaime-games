// All tuning numbers in one place. Units: pixels and seconds, at the game's native resolution.
// The height is fixed at 540; the width follows the screen's shape (16:9 up to 21:9), so a wide
// phone sees more of the room instead of dark bars. main.js updates VIEW.width on resize.
export const VIEW = { width: 960, height: 540, minWidth: 960, maxWidth: 1280 };
export const BAND = 110; // the UI band along the bottom (band.js); the room shows above it
export const STEP = 1 / 60; // fixed physics step

export const TIA = {
  box: { w: 30, h: 112 }, // hitbox, feet at the bottom centre (the sprite is about 50-60 x 129)
  walkSpeed: 120,
  runSpeed: 270,
  accel: 1400, // on the ground
  airAccel: 900,
  gravity: 2000,
  maxFall: 900,
  jumpSpeed: 820, // about 168 px high on a full hold (jumpSpeed² / 2·gravity)
  jumpCut: 0.45, // letting go early keeps this share of the upward speed
  coyoteTime: 0.1, // a tap just after walking off an edge still jumps
  slideFall: 130, // top speed while sliding down a wall
  wallJump: { vx: 300, vy: 760, lock: 0.2 }, // kick-off speed, and how long she ignores steering after it
  bump: { speed: 90, back: 150 }, // knock-back speed; then she walks this far back the way she came
  arrive: 4, // she stops when this close to the tapped spot
  idleExtraAfter: [4, 8], // seconds standing still before a random idle extra (yawn, look, ...)
};

export const TAP = {
  double: 0.3, // second tap within this many seconds (and near the first) = run
  hold: 0.25, // a mouse button held this long in the room = run toward the pointer
  holdRun: 0.6, // a walk button held this long = run
  aboveX: 80, // a tap within this distance of her x ...
  aboveY: 40, // ... and higher than this above her head = jump
};
