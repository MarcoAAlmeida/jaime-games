// Pictures-in-pictures: a second camera on the same world, drawn into a hole
// in the page. Each renders to a small texture of its own, outside the look's
// pipeline (src/look.js: no ambient occlusion, tilt-shift, glow or
// antialiasing), at its own resolution and as often as it asks: the drone
// camera at low resolution and every other frame. One pass then copies the
// texture onto the canvas, giving it the exposure and contrast the map has.
// Which pieces a camera draws is a layer mask (LAYER in src/models.js); there
// is nothing in the world the side's view doesn't hold (src/sight.js).
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js'
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js'
import { EffectRenderer, EffectWrapper } from '@babylonjs/core/Materials/effectRenderer.js'
import { BoundingBox } from '@babylonjs/core/Culling/boundingBox.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Frustum } from '@babylonjs/core/Maths/math.frustum.js'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js'

// the trenches are most of the world's triangles, in one band down the middle: a small picture leaves them out
// when the band is out of its view, or so far off that a sandbag is less than a pixel
const TRENCHES = { half: 1100, far: 2600 } // m: the band's half width; how near a small camera must be to it
const CALM = matchMedia('(prefers-reduced-motion: reduce)') // the noise barely moves for who asked for less motion
const HALF = 2, BYTE = 0 // Babylon's texture types
const SHOW = `precision highp float; varying vec2 vUV; uniform sampler2D picture; uniform float exposure; uniform float contrast; uniform float snow; uniform float beat;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 c = clamp(pow(max(texture2D(picture, vUV).rgb * exposure, 0.), vec3(1. / 2.2)), 0., 1.);
    c = mix(c, c * c * (3. - 2. * c), contrast - 1.);
    if (snow > 0.) { // no signal: white noise, in lines, with a brighter band rolling down
      vec2 g = floor(gl_FragCoord.xy / vec2(3., 2.));
      float n = hash(g + beat * 17.), band = smoothstep(.16, 0., abs(fract(vUV.y + beat * .013) - .5));
      c = mix(c, vec3(n * (.62 + .3 * band) * (.85 + .15 * hash(vec2(g.y, beat)))), snow);
    }
    gl_FragColor = vec4(c, 1.); }`

export function makePips({ scene, canvas, look, models, size, onLayout }) {
  const engine = scene.getEngine(), copy = new EffectRenderer(engine), live = new Set()
  const pass = new EffectWrapper({ engine, name: 'pip', fragmentShader: SHOW, uniformNames: ['exposure', 'contrast', 'snow', 'beat'], samplerNames: ['picture'] })
  let drawing = null
  pass.onApplyObservable.add(() => {
    const ip = look.pipeline.imageProcessing
    pass.effect.setTexture('picture', drawing.target)
    pass.effect.setFloat('exposure', ip.exposure); pass.effect.setFloat('contrast', ip.contrast)
    pass.effect.setFloat('snow', drawing.snow); pass.effect.setFloat('beat', Math.floor(performance.now() / (CALM.matches ? 500 : 50)) % 1000)
  })
  const boxOf = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }

  // where each stands on the page, and its texture to fit; before the frame, so a picture never lags its frame
  let holes = ''
  scene.onBeforeRenderObservable.add(() => {
    if (!live.size && !holes) return
    for (const p of live) {
      p.box = boxOf(p.el)
      p.aim()
      const k = p.density(), w = Math.max(16, Math.round(p.box.w * k)), h = Math.max(16, Math.round(p.box.h * k))
      if (p.target?.getSize().width !== w || p.target.getSize().height !== h) p.make(w, h)
      const c = scene.clearColor
      p.target.clearColor = new Color4(c.r ** 2.2, c.g ** 2.2, c.b ** 2.2, 1)
    }
    const now = [...live].map(p => [p.box.x, p.box.y, p.box.w, p.box.h].map(Math.round).join()).join(';')
    if (now !== holes) { holes = now; onLayout?.([...live].map(p => p.box)) }
  })
  scene.onAfterRenderObservable.add(() => {
    if (!live.size || !pass.effect.isReady()) return
    const W = canvas.clientWidth, H = canvas.clientHeight
    copy.saveStates()
    for (const p of [...live].sort((a, b) => a.z - b.z)) { // an inset last, over the one it sits in
      if (!p.target || !p.box) continue
      drawing = p
      copy.setViewport(new Viewport(p.box.x / W, 1 - (p.box.y + p.box.h) / H, p.box.w / W, p.box.h / H))
      copy.applyEffectWrapper(pass); copy.draw()
    }
    copy.restoreStates()
    engine.setViewport(new Viewport(0, 0, 1, 1))
  })

  /**
   * A camera for the hole `el`. `layer`: its bit of LAYER; `every`: it draws
   * one frame in this many; `density()`: its pixels per CSS pixel; `z`: over
   * those with less. show(on) starts and stops it: off, it costs nothing.
   */
  function pip({ name, el, layer, every = 1, density = () => 1, fov = 0.9, samples = 1, z = 0, small = false }) {
    const camera = new FreeCamera(name, new Vector3(0, 400, 0), scene)
    camera.minZ = 2; camera.maxZ = size * 4; camera.fov = fov; camera.layerMask = 0x0fffffff | layer
    const band = new BoundingBox(new Vector3(-TRENCHES.half, -20, -size / 2), new Vector3(TRENCHES.half, 80, size / 2)), planes = Frustum.GetPlanes(Matrix.Identity())
    let front = true // whether the trenches are worth drawing in this frame
    const seesFront = () => {
      if (Math.abs(camera.position.x) - TRENCHES.half > TRENCHES.far) return false
      Frustum.GetPlanesToRef(camera.getViewMatrix(true).multiply(camera.getProjectionMatrix()), planes)
      return band.isInFrustum(planes)
    }
    const p = {
      camera, el, density, z, target: null, box: null,
      snow: 0, // 1: white noise instead of its picture
      make(w, h) {
        p.drop()
        const t = p.target = new RenderTargetTexture(name, { width: w, height: h }, scene, { generateMipMaps: false, samplingMode: Texture.BILINEAR_SAMPLINGMODE, type: engine.getCaps().textureHalfFloatRender ? HALF : BYTE })
        camera.freezeProjectionMatrix(Matrix.PerspectiveFovLH(fov, w / h, camera.minZ, camera.maxZ, engine.isNDCHalfZRange)) // the hole's proportions, not the canvas's
        t.activeCamera = camera; t.samples = samples; t.refreshRate = every; t.renderParticles = true
        t.forceLayerMaskCheck = true
        t.renderListPredicate = m => (m.layerMask & camera.layerMask) !== 0 && m.isEnabled() && (front || !m.name.startsWith('trenches')) // what the map camera has in frame isn't what this one has
        scene.customRenderTargets.push(t)
      },
      drop() {
        if (!p.target) return
        scene.customRenderTargets.splice(scene.customRenderTargets.indexOf(p.target), 1)
        p.target.dispose(); p.target = null
      },
      aim() { if (small) front = seesFront() },
      get on() { return live.has(p) },
      /** From now on it draws one frame in `n`. */
      every(n) { if (n !== every) { every = n; if (p.target) p.target.refreshRate = n } },
      show(on) {
        if (on === live.has(p)) return
        if (on) live.add(p); else { live.delete(p); p.drop() }
        models.cameras = live.size > 0 // zoomed out, the map shows pins only: these still need the models
      },
    }
    return p
  }
  return { pip }
}

// ---------- what the player picked, remembered ----------
const read = (key, known, or) => { try { const v = localStorage.getItem(key); return known.includes(v) ? v : or } catch { return or } }
const write = (key, v) => { try { localStorage.setItem(key, v) } catch { /* private mode */ } }
export const SHELL_CAM = ['big', 'small', 'off']
/** The shell camera's size: 'small' until picked (a tap on it, or Help). */
export const shellCamSetting = () => read('attrition.shellcam', SHELL_CAM, 'small')
export const setShellCamSetting = v => write('attrition.shellcam', v)
/** Whether the panel shows your drone when no unit is picked: 'on' until switched off (its ✕, or SUPPLY's CAM). */
export const droneCamSetting = () => read('attrition.dronecam', ['on', 'off'], 'on') === 'on'
export const setDroneCamSetting = on => write('attrition.dronecam', on ? 'on' : 'off')
/** Whether the drone's last flight repeats between playbacks. */
export const repeatSetting = () => read('attrition.repeat', ['on', 'off'], 'on') === 'on'
export const setRepeatSetting = on => write('attrition.repeat', on ? 'on' : 'off')
/** Whether your drone's panel is folded to its picture: on a phone, until opened. */
export const foldSetting = () => read('attrition.fold', ['on', 'off'], matchMedia('(max-height: 520px)').matches ? 'on' : 'off') === 'on'
export const setFoldSetting = on => write('attrition.fold', on ? 'on' : 'off')
