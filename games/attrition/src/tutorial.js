// The first tutorial: the map only. Six steps (pan, zoom, turn, tilt, the
// compass, the centre button), each waiting until you have done it, said for
// fingers on a phone and for a mouse on a desktop. It watches the camera, not
// the gestures, so any way of doing a step counts. The full tutorial (orders,
// the crew, the fog) waits until the round settles.
const $ = s => document.querySelector(s)
const DEG = Math.PI / 180

export function makeTutorial({ camera, scene, onDone }) {
  const touch = matchMedia('(pointer: coarse)').matches
  const say = (phone, mouse) => touch ? phone : mouse
  // a step: what to do, and a test against where the camera was when the step began
  const STEPS = [
    { text: say('Drag the map with <b>one finger</b> to move around.', '<b>Drag</b> the map with the mouse to move around.'),
      done: (a, b) => Math.hypot(b.x - a.x, b.z - a.z) > 0.08 * a.radius }, // zoomed right out, the map can't go far
    { text: say('<b>Pinch</b> two fingers apart or together to zoom.', 'Turn the <b>mouse wheel</b> to zoom.'),
      done: (a, b) => b.radius < a.radius / 1.7 || b.radius > a.radius * 1.7 },
    { text: say('<b>Twist</b> two fingers to turn the map.', 'Hold the <b>right button</b> and drag sideways to turn the map.'),
      done: (a, b) => Math.abs(Math.atan2(Math.sin(b.alpha - a.alpha), Math.cos(b.alpha - a.alpha))) > 20 * DEG },
    { text: say('Slide <b>two fingers up or down together</b> to tilt the view.', 'Hold the <b>right button</b> and drag up or down to tilt the view.'),
      done: (a, b) => Math.abs(b.tilt - a.tilt) > 12 * DEG },
    { text: 'The <b>compass</b> shows where north is. Tap it to turn north back up.', point: '#compass', click: '#compass' },
    { text: 'The <b>centre button</b> brings the whole map back into view.', point: '#centreBtn', click: '#centreBtn' },
  ]
  const END = 'That’s the map. <b>Your sector</b> is on the left, the <b>enemy’s</b> on the right, hidden under the fog. Time to find it.'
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
    $('#tourEnd').hidden = !end; $('#tourSkip').hidden = end
    $('#tourStep').textContent = end ? 'DONE' : `${n + 1} / ${STEPS.length}`
    $('#tourText').innerHTML = end ? END : STEPS[n].text
    if (!end && STEPS[n].point) $(STEPS[n].point).classList.add('tour-point')
  }
  // a step's clicks count from capture, before the button's own handler
  addEventListener('click', e => { if (tour.active && STEPS[i]?.click && e.target.closest(STEPS[i].click)) clicked = true }, true)
  scene.onBeforeRenderObservable.add(() => {
    if (!tour.active || passed || i < 0 || i >= STEPS.length) return
    const s = STEPS[i]
    if (s.click ? !clicked : !s.done(from, state())) return
    passed = true
    panel.classList.add('ok'); dots[i].className = 'done'
    setTimeout(() => show(i + 1), 900) // a moment to see it counted
  })

  function stop() {
    tour.active = false; panel.hidden = true
    document.body.classList.remove('touring')
    document.querySelectorAll('.tour-point').forEach(e => e.classList.remove('tour-point'))
    onDone()
  }
  $('#tourSkip').onclick = stop
  $('#tourPlay').onclick = stop
  $('#tourAgain').onclick = () => show(0)

  tour.start = () => {
    tour.active = true; panel.hidden = false
    document.body.classList.add('touring')
    show(0)
  }
  return tour
}
