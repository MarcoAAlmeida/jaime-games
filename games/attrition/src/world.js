// The miniature world: everything drawn of the board, in one place. The
// screen (src/screen.js) asks it for pieces and craters, gives it the front
// and the fog as the view has them, and the time of day; the parts are
//   src/tiles.js     the hex tiles, the plinth and the table
//   src/look.js      sun, sky, shadows, ambient occlusion, tilt-shift, glow, grading, the day
//   src/models.js    the pieces' models (placeholders until boterie's)
//   src/decor.js     the seeded decoration of each side
//   src/trenches.js  the front: trenches, wire, no man's land, the forts, tracers
//   src/fog.js       covered enemy ground, darkened and tinted
// and here: craters, drawn as marks (a scorched disc, a darker centre and a
// few clods on the tile's top; the ground itself never changes).
// Positions are centred on the map (−half..half), as on the rest of the screen.
import { heightAt } from './terrain.js'
import { gridFor, centreOf } from './hex.js'
import { makeTiles, tileColours, hex, mul, mix } from './tiles.js'
import { makeLook } from './look.js'
import { makeKit } from './kit.js'
import { makeModels } from './models.js'
import { makeDecor } from './decor.js'
import { makeTrenches } from './trenches.js'
import { fogColours, fogMode } from './fog.js'
import { random } from './terrain.js'

export function makeWorld({ scene, camera, terrain, nations, level }) {
  const size = terrain.size, half = size / 2, grid = gridFor(size)
  const groundY = (x, z) => heightAt(terrain, Math.min(size, Math.max(0, x + half)), Math.min(size, Math.max(0, z + half)))
  const look = makeLook({ scene, camera, size, level })
  let base = tileColours(terrain, nations)
  const tiles = makeTiles({ scene, terrain, colours: new Float32Array(base) })
  look.lit(tiles.mesh.material); look.lit(tiles.plinth.material)
  look.caster(tiles.mesh)
  const kit = makeKit(scene, look)
  const models = makeModels({ scene, kit, look, camera })
  const decor = makeDecor({ scene, kit, terrain, nations, density: level.decor })

  // ---------- craters: marks on the tiles ----------
  const marks = kit.batch('craters', { shadows: false }), rnd = random((terrain.seed ^ 0xc4a7e5) >>> 0)
  let craters = 0
  function crater(x, z, r = 34) {
    const y = groundY(x, z), t = mul([0.62, 0.55, 0.46], 0.9 + rnd() * 0.2)
    marks.put('disc', x, y + 0.3 + (craters % 7) * 0.05, z, r * 2.6, 0.3, r * 2.6, rnd() * 6, mix(t, hex('#4a3f36'), 0.55))
    marks.put('disc', x, y + 0.7 + (craters % 7) * 0.05, z, r * 1.4, 0.3, r * 1.4, 0, mix(t, hex('#231c17'), 0.85))
    for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, d = r * (1.25 + rnd() * 0.5); marks.put('ico', x + Math.cos(a) * d, y, z + Math.sin(a) * d, r * 0.36, r * 0.2, r * 0.3, a, mul(hex('#6a5a4a'), 0.8 + rnd() * 0.2)) }
    craters++
    marks.build()
  }

  // ---------- the fog: covered enemy ground on the tiles ----------
  let fogged = null
  function fog(open, enemySector, enemyColour, mode = fogMode()) {
    fogged = { open, enemySector, enemyColour, mode }
    if (!open) return tiles.set(new Float32Array(base))
    const sx0 = enemySector.x0, sx1 = enemySector.x1
    tiles.set(fogColours(base, grid.count, i => { const c = centreOf(grid, i); return c.x >= sx0 && c.x <= sx1 && !open.has(i) }, enemyColour, mode))
  }

  return {
    scene, look, kit, models, decor, tiles, groundY,
    crater,
    get craters() { return craters },
    fog,
    refog(mode) { if (fogged) fog(fogged.open, fogged.enemySector, fogged.enemyColour, mode) },
    /** The front's trenches and forts (src/trenches.js), made once the screen has its pins. */
    front(opts) { return makeTrenches({ scene, camera, size, kit, models, nations, groundY, look, density: level.decor, ...opts }) },
    /** Who holds which side changed (a nation picked after the map was made): colours and decoration again. */
    setNations(n) { nations = n; base = tileColours(terrain, nations); decor.remake(nations); if (fogged) fog(fogged.open, fogged.enemySector, fogged.enemyColour, fogged.mode); else tiles.set(new Float32Array(base)) },
    setLevel(l) { level = l; look.setLevel(l); decor.remake(nations, l.decor) },
    get level() { return level },
    stats() {
      return { tiles: tiles.count, decor: decor.items, decorInstances: decor.instances, pieces: models.count, craters }
    },
  }
}
