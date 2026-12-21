// Phones: fullscreen and landscape (the same approach as Tia's Atelier Room).
// - Android (Chrome): a finger lift asks for fullscreen, then locks the screen to landscape.
// - iPhone (Safari): pages can't do either; held upright, index.html asks to turn the phone.
export const touch = matchMedia('(pointer: coarse)').matches;

const portraitQuery = matchMedia('(orientation: portrait) and (pointer: coarse)');
export const portrait = () => portraitQuery.matches;

// Browsers allow this only inside a tap, on touch screens only when the finger lifts.
export async function goFullscreen() {
  if (!touch || document.fullscreenElement) return; // desktop: leave the window alone
  try {
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {
    // not supported here: the rotate overlay still covers portrait
  }
}
