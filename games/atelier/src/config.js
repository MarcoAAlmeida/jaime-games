// All tuning numbers in one place. Units: pixels and seconds, at the game's native resolution.
export const VIEW = { width: 960, height: 540, minWidth: 960, maxWidth: 960 }; // landscape phone, shown at 2x on 1080p; fixed width (screen.js fit)
export const STEP = 1 / 60; // fixed physics step

export const TIA = {
  box: { w: 30, h: 112 }, // hitbox, feet at the bottom centre (the sprite is about 63x130)
  runSpeed: 210, // she runs on her own, always to the right
  accel: 900,
  gravity: 2000,
  maxFall: 900,
  jumpSpeed: 880, // about 195 px high on a full hold (jumpSpeed² / 2·gravity); the tallest spool is 150
  jumpCut: 0.45, // letting go early keeps this share of the upward speed: tap = small hop
  coyoteTime: 0.1, // a tap just after running off an edge still jumps
  jumpBuffer: 0.12, // a tap just before landing still jumps
  cameraLead: 0.3, // she stays at this share of the screen width from the left
};
