// Light and atmosphere: a sun with shadows, a sky light, ambient occlusion,
// depth of field as tilt-shift, a glow layer for fire and muzzle flashes,
// colour grading, and a cosmetic day: one full day every DAY.rounds rounds,
// starting in the morning. At night the fires and muzzle flashes carry the
// scene (short-range point lights where the quality level allows them, glow
// always), and the night stays readable: a blue tint, never dark. The rules
// never see the time of day.
//
// The sun's shadow frustum follows the camera: it covers what the camera
// sees around its target, and its depth range is kept tight to that area,
// so the bias (scaled to the range) never swallows small shadows.
// What each quality level turns on is in src/quality.js.
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { PointLight } from '@babylonjs/core/Lights/pointLight.js'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js'
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js'
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline.js'
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent.js'
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent.js'
import { DepthOfFieldEffectBlurLevel } from '@babylonjs/core/PostProcesses/depthOfFieldEffect.js'
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer.js'
import '@babylonjs/core/Layers/effectLayerSceneComponent.js'

export const DAY = {
  rounds: 20, // rounds in one full day
  start: 8, // the hour round 1 starts at
}

// the day's look at a few hours; between them it blends
const KEYS = [
  { h: 0, sun: '#8fa8e0', si: 0.75, sky: '#6a7aa8', gnd: '#3a3548', ki: 0.62, bg: '#141824', exp: 1.32, fire: 2.6 },
  { h: 5, sun: '#ffb27a', si: 1.1, sky: '#8a8cb8', gnd: '#5a4644', ki: 0.55, bg: '#2a2228', exp: 1.18, fire: 1.8 },
  { h: 7.5, sun: '#ffe2bd', si: 1.9, sky: '#c4d2f2', gnd: '#8a6a4c', ki: 0.6, bg: '#3a2c22', exp: 1.02, fire: 1 },
  { h: 13, sun: '#fff6ea', si: 2.25, sky: '#d2e2ff', gnd: '#8a6a4c', ki: 0.62, bg: '#3a2c22', exp: 1.0, fire: 1 },
  { h: 17, sun: '#ffdcaa', si: 2.05, sky: '#c8cfee', gnd: '#86644a', ki: 0.58, bg: '#3a2a22', exp: 1.02, fire: 1 },
  { h: 19, sun: '#ff9550', si: 1.7, sky: '#8f86b8', gnd: '#5a3c34', ki: 0.5, bg: '#2a1c1e', exp: 1.08, fire: 1.7 },
  { h: 21, sun: '#8fa8e0', si: 0.75, sky: '#6a7aa8', gnd: '#3a3548', ki: 0.62, bg: '#141824', exp: 1.32, fire: 2.6 },
  { h: 24, sun: '#8fa8e0', si: 0.75, sky: '#6a7aa8', gnd: '#3a3548', ki: 0.62, bg: '#141824', exp: 1.32, fire: 2.6 },
]
const lerp = (a, b, t) => a + (b - a) * t
const lerpC = (a, b, t) => Color3.Lerp(Color3.FromHexString(a), Color3.FromHexString(b), t)

/** The hour of the cosmetic day in round `turn` (round 1 starts at DAY.start). */
export const hourOf = turn => (DAY.start + (Math.max(1, turn) - 1) * 24 / DAY.rounds) % 24

/** The day's look at an hour: the sun's direction, colour and strength, the sky's, the backdrop, the exposure, how much the fires show. */
export function dayAt(hour) {
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= hour) i++
  const a = KEYS[i], b = KEYS[i + 1], t = (hour - a.h) / (b.h - a.h)
  // the sun crosses from east (+x) at 6 to west at 18, leaning south; at night the moon stands high in the south-west
  const day = hour > 5.6 && hour < 18.6
  let dir
  if (day) {
    const u = (hour - 6) / 12, az = Math.PI * u, el = Math.max(0.2, Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) * 1.05)
    dir = new Vector3(-Math.cos(az) * Math.cos(el), -Math.sin(el), 0.45 * Math.cos(el)).normalize()
  } else dir = new Vector3(0.35, -0.82, 0.45).normalize()
  return {
    dir, sun: lerpC(a.sun, b.sun, t), si: lerp(a.si, b.si, t), sky: lerpC(a.sky, b.sky, t), gnd: lerpC(a.gnd, b.gnd, t), ki: lerp(a.ki, b.ki, t),
    bg: lerpC(a.bg, b.bg, t), exp: lerp(a.exp, b.exp, t), fire: lerp(a.fire, b.fire, t),
  }
}

export function makeLook({ scene, camera, size, level }) {
  const sun = new DirectionalLight('sun', new Vector3(0.6, -0.6, 0.5).normalize(), scene)
  sun.autoUpdateExtends = false; sun.specular = new Color3(0, 0, 0)
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene)
  sky.specular = new Color3(0, 0, 0)
  const casters = new Set(), glowing = new Set(), materials = new Set()
  let sg = null, ssao = null, pp = null, glow = null, q = level, now = dayAt(DAY.start), held = false
  const fires = [], lights = []

  function build() {
    sg?.dispose(); ssao?.dispose(); pp?.dispose(); glow?.dispose()
    sg = ssao = pp = glow = null
    if (q.shadow) {
      sg = new ShadowGenerator(q.shadow, sun)
      sg.usePercentageCloserFiltering = true
      sg.filteringQuality = q.shadow >= 4096 ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM
      sg.darkness = 0.28; sg.normalBias = 0.002
      for (const m of casters) sg.addShadowCaster(m)
    }
    if (q.ssao) {
      ssao = new SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.6, blurRatio: 0.6 }, [camera], true)
      ssao.totalStrength = 1.0; ssao.base = 0.2; ssao.samples = 12; ssao.expensiveBlur = false
    }
    pp = new DefaultRenderingPipeline('look', true, scene, [camera])
    pp.samples = q.msaa
    pp.depthOfFieldEnabled = !!q.dof
    if (q.dof) pp.depthOfFieldBlurLevel = q.dof === 'high' ? DepthOfFieldEffectBlurLevel.Medium : DepthOfFieldEffectBlurLevel.Low
    pp.imageProcessingEnabled = true
    const ip = pp.imageProcessing
    ip.contrast = 1.25; ip.toneMappingEnabled = false
    ip.vignetteEnabled = true; ip.vignetteWeight = 1.6; ip.vignetteColor = new Color4(0.1, 0.06, 0.04, 0)
    if (q.glow) {
      glow = new GlowLayer('glow', scene, { mainTextureSamples: 1, mainTextureRatio: 0.4, blurKernelSize: 32 })
      for (const m of glowing) glow.addIncludedOnlyMesh(m)
    }
    for (const m of materials) m.maxSimultaneousLights = 2 + q.lights
    apply()
  }

  // the time of day into the lights and the grading
  function apply() {
    sun.direction.copyFrom(now.dir); sun.diffuse = now.sun; sun.intensity = now.si
    sky.diffuse = now.sky; sky.groundColor = now.gnd; sky.intensity = now.ki
    scene.clearColor = now.bg.toColor4(1)
    if (pp) pp.imageProcessing.exposure = now.exp
    if (glow) glow.intensity = 0.7 * now.fire
    for (const l of lights) l.intensity = l.base * Math.max(0, now.fire - 0.9)
  }

  // the shadow frustum and the depth of field follow the camera
  scene.onBeforeRenderObservable.add(() => {
    const t = camera.target, r = camera.radius
    if (sg) {
      const aspect = scene.getEngine().getAspectRatio(camera)
      const reach = Math.min(size * 0.75, Math.max(350, r * Math.tan(camera.fov / 2) * Math.max(1, aspect) * (1.2 + Math.sin(camera.beta) * 1.6)))
      const D = reach * 2 + 1500
      sun.position.copyFrom(t.subtract(sun.direction.scale(D)))
      sun.orthoLeft = -reach; sun.orthoRight = reach; sun.orthoTop = reach; sun.orthoBottom = -reach
      const depth = reach * 1.6 + 400
      sun.shadowMinZ = Math.max(1, D - depth); sun.shadowMaxZ = D + depth
      // the bias in metres: 1.2 m close in, so small shadows stay; plus what one shadow texel spans in depth at the light's
      // angle, so the ground doesn't shadow itself in rings when the whole board is in view
      const texel = 2 * reach / sg.mapSize, y = Math.max(0.2, -sun.direction.y), across = Math.sqrt(1 - y * y) / y
      sg.bias = (1.2 + texel * (1 + across) * 2.5) / (2 * depth) // ~1.9 m close in, ~17 m with the whole board in view
    }
    if (ssao) { ssao.radius = Math.min(60, Math.max(3, r * 0.006)); ssao.maxZ = camera.maxZ }
    if (pp?.depthOfFieldEnabled) {
      const zoom = Math.min(1, Math.max(0, (Math.log(r) - Math.log(60)) / (Math.log(size * 1.3) - Math.log(60))))
      const dist = Vector3.Distance(camera.position, t)
      pp.depthOfField.focusDistance = dist * 1000
      pp.depthOfField.focalLength = lerp(20, 190, zoom ** 1.3)
      pp.depthOfField.fStop = lerp(11, 1.8, zoom)
    }
  })

  build()
  return {
    sun, sky,
    get pipeline() { return pp },
    get level() { return q },
    /** Meshes that cast shadows. */
    caster(m) { casters.add(m); sg?.addShadowCaster(m) },
    uncast(m) { casters.delete(m); sg?.removeShadowCaster(m) },
    /** Meshes that glow (fire, flashes, the shell). */
    glow(m) { glowing.add(m); glow?.addIncludedOnlyMesh(m) },
    unglow(m) { glowing.delete(m); glow?.removeIncludedOnlyMesh(m) },
    /** Materials lit by the fires' point lights too. */
    lit(m) { materials.add(m); m.maxSimultaneousLights = 2 + q.lights },
    setLevel(l) { q = l; build(); placeFires() },
    /** Round `turn`'s time of day. */
    setTime(turn) { if (held) return; now = dayAt(hourOf(turn)); apply() },
    /** An hour of the day; `hold` keeps it there whatever the round (?hour=, for looking at dusk and night). */
    setHour(h, hold = false) { held = hold; now = dayAt(h); apply() },
    get hour() { return now },
    /** Fires burning ({ x, y, z } scene positions): the nearest few light the ground around them at dusk and night. */
    setFires(list) { fires.length = 0; fires.push(...list); placeFires() },
    /** A muzzle flash or a burst at p: a moment of light. */
    flash(p, strength = 1) {
      if (!q.lights || now.fire < 1.2) return
      const l = new PointLight('flash', p.clone(), scene)
      l.diffuse = Color3.FromHexString('#ffd28a'); l.specular = new Color3(0, 0, 0); l.range = 900; l.intensity = 2.5 * strength * now.fire
      let t = 0
      const o = scene.onBeforeRenderObservable.add(() => { t += scene.getEngine().getDeltaTime() / 1000; l.intensity = 2.5 * strength * now.fire * Math.max(0, 1 - t / 0.35); if (t > 0.35) { scene.onBeforeRenderObservable.remove(o); l.dispose() } })
    },
  }
  function placeFires() {
    lights.forEach(l => l.dispose()); lights.length = 0
    const t = camera.target
    const near = [...fires].sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z)).slice(0, Math.max(0, q.lights - 1))
    for (const f of near) {
      const l = new PointLight('fire', new Vector3(f.x, f.y + 60, f.z), scene)
      l.diffuse = Color3.FromHexString('#ff8a2a'); l.specular = new Color3(0, 0, 0); l.range = 700; l.base = 3
      lights.push(l)
    }
    apply()
  }
}
