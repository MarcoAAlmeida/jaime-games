// The first tutorial: the map and your staff. Eight steps (pan, zoom, turn,
// tilt, the compass, the centre button, then an advisor's chip opens their
// dossier and DISMISS closes it), each waiting until you have done it, said for
// fingers on a phone and for a mouse on a desktop. It watches the camera, not
// the gestures, so any way of doing a step counts. Your nation's drill
// instructor says it (script/<nation>.txt, tutorial.*), and at the end explains
// the front's stalemate. The full tutorial (orders, the crew, the fog) waits
// until the round settles.
import { lines, speaker, talk } from './dialog.js'
const $ = s => document.querySelector(s)
const DEG = Math.PI / 180

export function makeTutorial({ camera, scene, onDone }) {
  const touch = matchMedia('(pointer: coarse)').matches
  const said = (event, by = touch ? 'phone' : 'mouse') => lines(`tutorial.${event}${by ? '.' + by : ''}`)[0]
  // a step: what the drill instructor says, and a test against where the camera was when the step began
  const STEPS = [
    { event: 'pan', done: (a, b) => Math.hypot(b.x - a.x, b.z - a.z) > 0.08 * a.radius }, // zoomed right out, the map can't go far
    { event: 'zoom', done: (a, b) => b.radius < a.radius / 1.7 || b.radius > a.radius * 1.7 },
    { event: 'turn', done: (a, b) => Math.abs(Math.atan2(Math.sin(b.alpha - a.alpha), Math.cos(b.alpha - a.alpha))) > 20 * DEG },
    { event: 'tilt', done: (a, b) => Math.abs(b.tilt - a.tilt) > 12 * DEG },
    { event: 'compass', same: true, point: '#compass', click: '#compass' },
    { event: 'centre', same: true, point: '#centreBtn', click: '#centreBtn' },
    { event: 'chips', same: true, point: '#chips', click: '#chips .chip' }, // your staff: any chip opens a dossier
    { event: 'map', same: true, point: '#mapBtn', click: '#mapBtn, #chips .chip[aria-pressed=true]' }, // and DISMISS (or the same chip) closes it
  ]
  const voice = speaker($('#tour .speaker'), { radio: false }) // he's beside you, not on the radio
  const state = () => ({ x: camera.target.x, z: camera.target.z, radius: camera.radius, alpha: camera.alpha, tilt: camera.tilted() })

  let i = -1, from = null, passed = false, clicked = false
  const panel = $('#tour')
  $('#tourDots').innerHTML = STEPS.map(() => '<i></i>').join('')
  const dots = [...$('#tourDots').children]
  const tour = { active: false }

  function show(n) {
    i = n; passed = false; clicked = false; from = state()
    document.querySelectorAll('.tour-point').forEach(e => e.classList.remove('tour-point'))
    panel.classList.remove('ok')
    dots.forEach((d, k) => { d.className = k < n ? 'done' : k === n ? 'now' : '' })
    const end = n >= STEPS.length
    $('#tourEnd').hidden = true; $('#tourSkip').hidden = end
    $('#tourStep').textContent = end ? 'DONE' : `${n + 1} / ${STEPS.length}`
    if (end) return finish()
    voice.speak(said(STEPS[n].event, STEPS[n].same ? '' : undefined))
    if (STEPS[n].point) $(STEPS[n].point).classList.add('tour-point')
  }
  // the map is done: the drill instructor on the front, then AGAIN or SANDBOX
  async function finish() {
    panel.hidden = true
    await talk([...lines('tutorial.end'), ...lines('tutorial.front')], { radio: false })
    if (!tour.active) return
    panel.hidden = false; $('#tourEnd').hidden = false
    voice.speak(said('end', ''))
  }
  // a step's clicks count from capture, before the button's own handler
  addEventListener('click', e => { if (tour.active && STEPS[i]?.click && e.target.closest(STEPS[i].click)) clicked = true }, true)
  scene.onBeforeRenderObservable.add(() => {
    if (!tour.active || passed || i < 0 || i >= STEPS.length) return
    const s = STEPS[i]
    if (s.click ? !clicked : !s.done(from, state())) return
    passed = true
    panel.classList.add('ok'); dots[i].className = 'done'
    voice.speak(said('good', ''))
    setTimeout(() => show(i + 1), 1400) // a moment to see it counted
  })

  let done = onDone // the splash's, or whoever replays it (Help, mid-match)
  function stop() {
    tour.active = false; panel.hidden = true
    document.body.classList.remove('touring')
    document.querySelectorAll('.tour-point').forEach(e => e.classList.remove('tour-point'))
    done()
  }
  $('#tourSkip').onclick = stop
  $('#tourPlay').onclick = stop
  $('#tourAgain').onclick = () => show(0)

  tour.start = async (then = onDone) => {
    done = then
    tour.active = true
    document.body.classList.add('touring')
    await talk(lines('tutorial.start'), { radio: false })
    if (!tour.active) return
    panel.hidden = false
    show(0)
  }
  return tour
}
