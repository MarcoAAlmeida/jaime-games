// The fog of war on the tiles: covered enemy ground (no drone of yours has
// flown over it) is drawn darker and tinted toward the enemy's colour;
// uncovered ground in full colour. One small switchable piece: the final
// look is still open, so Help offers three (FOG.modes) to choose by playing.
//   tint: darkened and tinted toward the enemy      half: half the light, no tint
//   both: darker still, and tinted
import { hex, mix, mul } from './tiles.js'

export const FOG = {
  modes: ['tint', 'half', 'both'],
  tint: { dim: 0.62, toward: 0.3 },
  half: { dim: 0.5, toward: 0 },
  both: { dim: 0.45, toward: 0.38 },
}
const KEY = 'attrition.fog'
export const fogMode = () => { try { const v = localStorage.getItem(KEY); return FOG.modes.includes(v) ? v : 'tint' } catch { return 'tint' } }
export const setFogMode = v => { try { localStorage.setItem(KEY, v) } catch { } }

/**
 * The tiles' colours with the fog on: `base` (4 floats a hex), `covered(i)`
 * true for a hex to draw covered, `enemy` the enemy's colour ('#rrggbb').
 */
export function fogColours(base, count, covered, enemy, mode = fogMode()) {
  const out = new Float32Array(base), f = FOG[mode] || FOG.tint, e = hex(enemy)
  for (let i = 0; i < count; i++) {
    if (!covered(i)) continue
    const c = mix(mul([base[i * 4], base[i * 4 + 1], base[i * 4 + 2]], f.dim), mul(e, 0.75), f.toward)
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]
  }
  return out
}
