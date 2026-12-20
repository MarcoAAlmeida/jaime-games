// Fullscreen, landscape and scaling, the same approach as the PixiJS games
// (studio/atelier-room/src/screen.js):
// - Android (Chrome): a tap asks for fullscreen (hides the browser bars), then locks the screen to
//   landscape. Both only work from a tap, which is why the game starts with "tap to start".
// - iPhone (Safari): web pages can't go fullscreen or lock rotation. Opened from the home screen
//   (Share > Add to Home Screen) the manifest gives fullscreen and landscape instead.
// - Held upright, index.html covers the game with "Turn your phone sideways".
export const isTouch = matchMedia("(pointer: coarse)").matches;

export async function goFullscreen() {
  if (!isTouch || document.fullscreenElement) return; // desktop: leave the window alone
  try {
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await screen.orientation?.lock?.("landscape");
  } catch {
    // not supported here (iPhone Safari, some browsers): the rotate overlay still covers portrait
  }
}

export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

// The stage is H logical px tall; its width follows the window's shape (3:2 up to 20:9), then the
// whole stage is scaled to fit the window, with thin bars only on unusual shapes.
const H = 900;
export function fit(stage) {
  const apply = () => {
    const w = innerWidth;
    const h = innerHeight;
    const W = Math.round(Math.max(H * 1.5, Math.min(H * 20 / 9, (H * w) / h)));
    const s = Math.min(w / W, h / H);
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  };
  addEventListener("resize", apply);
  screen.orientation?.addEventListener?.("change", () => setTimeout(apply, 100));
  apply();
}
