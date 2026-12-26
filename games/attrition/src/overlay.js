// What sits on top of the map: a compass that turns with it (tap it to face
// north again), the camera's readout under it (src/view.js: enough to rebuild
// a screenshot's view), a soft ring under each finger, and a small label saying
// what the gesture was read as (pan, zoom, tilt, turn), which fades out after.
import { readout, SPOT } from './view.js'
const NS = 'http://www.w3.org/2000/svg'

export function makeOverlay(camera) {
  const compass = document.createElement('button')
  compass.id = 'compass'
  compass.setAttribute('aria-label', 'Face north')
  compass.innerHTML = `<svg viewBox="-20 -20 40 40" width="40" height="40" xmlns="${NS}">
    <circle r="18" class="dial"/>
    <g class="needle"><path d="M0 -14 L5 0 L-5 0 Z" class="north"/><path d="M0 14 L5 0 L-5 0 Z" class="south"/>
    <text y="-6.5" text-anchor="middle" dominant-baseline="middle">N</text></g></svg>`
  document.body.append(compass)
  const needle = compass.querySelector('.needle')
  compass.addEventListener('click', () => camera.faceNorth())

  const line = document.createElement('div')
  line.id = 'readout'
  document.body.append(line)
  let shown = ''
  camera.getScene().onAfterRenderObservable.add(() => {
    const t = readout(camera.view())
    if (t !== shown) { shown = t; line.innerHTML = t.replace('⌖', SPOT) }
  })

  const label = document.createElement('div')
  label.id = 'gesture'
  document.body.append(label)
  const rings = []

  // The needle points where north is on screen: the map turned by alpha + 90°.
  let lastTurn = NaN
  camera.getScene().onBeforeRenderObservable.add(() => {
    const d = Math.round((camera.alpha + Math.PI / 2) * 1800 / Math.PI) / 10
    if (d === lastTurn) return
    lastTurn = d
    needle.setAttribute('transform', `rotate(${d})`)
    compass.classList.toggle('turned', Math.abs(((d % 360) + 540) % 360 - 180) > 1)
  })

  camera.onGesture = (g) => {
    if (!g) {
      label.classList.remove('on')
      for (const r of rings) r.classList.remove('on')
      return
    }
    if (g.label) { label.textContent = g.label; label.classList.add('on') }
    g.fingers.forEach((f, i) => {
      let r = rings[i]
      if (!r) { r = document.createElement('div'); r.className = 'ring'; document.body.append(r); rings[i] = r }
      r.style.transform = `translate(${f.x}px, ${f.y}px)`
      r.classList.add('on')
    })
    for (let i = g.fingers.length; i < rings.length; i++) rings[i].classList.remove('on')
  }
}
