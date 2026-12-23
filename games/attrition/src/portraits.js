// The cast's faces. The real ones come from boterie as
//   portraits/desert/<side>/<role>/<expression>.webp
// in the game's media (import.meta.env.MEDIA, once game.json has "media").
// Until then, and for any file that doesn't load, a placeholder by the same
// names: a flat badge in the nation's colours, its face drawn for the expression.
import { ROLE_TITLE } from './script.js'

const MEDIA = import.meta.env.MEDIA || ''
export const portraitPath = (side, role, expression) => `portraits/desert/${side}/${role}/${expression}.webp`
/** Where a portrait is: the media file if there is media, else the placeholder. */
export const portraitUrl = (nation, role, expression) => MEDIA ? MEDIA + portraitPath(nation.id, role, expression) : placeholder(nation, role, expression)

const SKIN = ['#c68a5e', '#b67a50', '#d29b6e', '#a96e47', '#bf855a', '#9f6a45']
const INK = '#2a1c14'
// eyes, brows and mouth for each expression
const FACE = {
  neutral: `<circle cx="43" cy="47" r="2.2" fill="#2a1c14"/><circle cx="57" cy="47" r="2.2" fill="#2a1c14"/><path d="M38 41h9M53 41h9M45 59h10" stroke-width="2.2"/>`,
  talking: `<circle cx="43" cy="47" r="2.2" fill="#2a1c14"/><circle cx="57" cy="47" r="2.2" fill="#2a1c14"/><path d="M38 41h9M53 41h9" stroke-width="2.2"/><ellipse cx="50" cy="59.5" rx="4.6" ry="3.4" fill="#5a2a22"/>`,
  pleased: `<path d="M39.5 48q3.5-4 7 0M53.5 48q3.5-4 7 0M38 40.5h9M53 40.5h9M43 57q7 6 14 0" stroke-width="2.2"/>`,
  alarmed: `<circle cx="43" cy="47" r="3.8" fill="#fff" stroke-width="1.4"/><circle cx="57" cy="47" r="3.8" fill="#fff" stroke-width="1.4"/><circle cx="43" cy="47" r="1.7" fill="#2a1c14"/><circle cx="57" cy="47" r="1.7" fill="#2a1c14"/><path d="M38 38.5q4.5-2 9 0M53 38.5q4.5-2 9 0" stroke-width="2.2"/><ellipse cx="50" cy="60" rx="3" ry="4" fill="#5a2a22"/>`,
  grim: `<circle cx="43" cy="47.5" r="2" fill="#2a1c14"/><circle cx="57" cy="47.5" r="2" fill="#2a1c14"/><path d="M38 40l9 3M62 40l-9 3M44 60.5q6-3 12 0" stroke-width="2.4"/>`,
}
// what each nation wears: Qasr a teal beret with gold, crisp pale-sand collar; the Dunes an olive cap and a red neck scarf
const KIT = {
  qasr: {
    hat: n => `<path d="M30 33q4-13 22-13q16 0 19 10q-2 4-41 3z" fill="#1d7f78"/><circle cx="37" cy="29" r="2.6" fill="${n.accent}"/>`,
    body: n => `<path d="M14 100q2-25 36-29q34 4 36 29z" fill="${n.uniform}"/><path d="M40 72l10 11 10-11" fill="none" stroke="#1d7f78" stroke-width="3"/><rect x="66" y="80" width="9" height="3" fill="${n.accent}"/>`,
  },
  dunes: {
    hat: () => `<path d="M31 33q2-12 19-12q17 0 19 12z" fill="#4a5529"/><path d="M27 33h46v4H27z" fill="#3c4521"/>`,
    body: n => `<path d="M14 100q2-25 36-29q34 4 36 29z" fill="${n.uniform}"/><path d="M38 71l12 14 12-14z" fill="${n.accent}"/><rect x="24" y="84" width="10" height="5" fill="#efe7d4"/>`,
  },
}
const cache = new Map()
/** A placeholder portrait (an SVG data URL), by the same names as the real files. */
export function placeholder(nation, role, expression) {
  const key = `${nation.id}/${role}/${expression}`
  if (cache.has(key)) return cache.get(key)
  const hash = [...role].reduce((h, c) => h * 31 + c.charCodeAt(0), nation.id.length) >>> 0
  const skin = SKIN[hash % SKIN.length], kit = KIT[nation.id] || KIT.qasr
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="8" fill="${nation.dark}"/>
    <rect x="44" y="62" width="12" height="12" fill="${skin}"/>
    ${kit.body(nation)}
    <ellipse cx="50" cy="48" rx="18" ry="21" fill="${skin}"/>
    ${kit.hat(nation)}
    <g fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round">${FACE[expression] || FACE.neutral}</g>
    <rect x="4" y="88" width="92" height="9" rx="2" fill="#000" opacity=".45"/>
    <text x="50" y="94.8" text-anchor="middle" font-family="monospace" font-weight="700" font-size="6.5" letter-spacing=".6" fill="#f7efe5">${(ROLE_TITLE[role] || role).toUpperCase()}</text>
  </svg>`
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/\s*\n\s*/g, ''))
  cache.set(key, url)
  return url
}
