// Full screen with no button. Browsers only allow it in answer to a touch,
// click or key, never to turning the phone, so: on a phone held sideways the
// first touch that ends (any pan or tap) goes full screen and holds landscape.
// Installed to the home screen, the manifest starts it full screen at once.
// iPhone Safari has no full screen for pages: a one-time hint points to
// Add to Home Screen. On a desktop the F key toggles it, and anywhere the
// button right of the compass (#fullBtn) does, wherever full screen exists.
const root = document.documentElement
const landscape = () => matchMedia('(orientation: landscape)').matches
const handheld = () => matchMedia('(pointer: coarse)').matches
const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone

async function enter() {
  if (document.fullscreenElement || !root.requestFullscreen) return
  try {
    await root.requestFullscreen({ navigationUI: 'hide' })
    navigator.keyboard?.lock?.(['Escape']).catch(() => { }) // Esc closes a dossier (src/keys.js); held down, it leaves full screen
    await screen.orientation?.lock?.('landscape')
  } catch { } // refused or not supported: the page still works as it is
}

export function autoFullscreen(onTouch = () => { }) {
  // pointerup and touchend count as the user's own action; pointerdown from a finger does not.
  // The same release unlocks the sound (onTouch), on any device
  const onRelease = () => { onTouch(); if (handheld() && landscape() && !installed()) enter() }
  addEventListener('pointerup', onRelease, true)
  addEventListener('touchend', onRelease, true)
  addEventListener('keydown', (e) => {
    onTouch()
    if (e.key !== 'f' && e.key !== 'F' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input')) return
    if (document.fullscreenElement) document.exitFullscreen()
    else enter()
  })

  // the button: shown where the page can go full screen, pressed while it is
  const btn = document.getElementById('fullBtn')
  if (btn) {
    btn.hidden = !root.requestFullscreen
    btn.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else enter() }
    const draw = () => { const on = !!document.fullscreenElement; btn.setAttribute('aria-pressed', String(on)); btn.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen') }
    document.addEventListener('fullscreenchange', draw); draw()
  }

  const iPhone = /iPhone|iPod/.test(navigator.userAgent) && !root.requestFullscreen
  if (iPhone && !installed() && !localStorage.getItem('attrition.homeHint')) {
    const hint = document.getElementById('homeHint')
    hint.hidden = false
    hint.querySelector('button').onclick = () => { hint.hidden = true; localStorage.setItem('attrition.homeHint', '1') }
  }
}
