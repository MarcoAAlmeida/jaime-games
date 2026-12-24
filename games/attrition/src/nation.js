// The two nations of the desert theater (concepts/attrition/README.md, "Setting").
// Everything in them is invented. You pick yours on the splash, and it is
// remembered (localStorage); the AI plays the other. Your pieces, the front
// and the labels take your nation's colour, the enemy's take theirs.
import qasrEmblem from './emblems/qasr.svg?raw'
import dunesEmblem from './emblems/dunes.svg?raw'

export const NATIONS = {
  qasr: {
    id: 'qasr', name: 'The Emirate of Qasr', short: 'Qasr', about: 'Rich, high-tech, short of people',
    map: '#1d9c93', light: '#67d8cb', ink: '#0b2624', // teal on the map, and for text on the dark panels
    dark: '#123b38', uniform: '#d9c9a2', accent: '#e3b341', // pale sand, teal and gold: the placeholders' palette
    emblem: qasrEmblem,
  },
  dunes: {
    id: 'dunes', name: 'The Republic of the Dunes', short: 'Dunes', about: 'Poor, numerous, zealous',
    map: '#c0442b', light: '#ff8c69', ink: '#2a100a', // rust red
    dark: '#2f3418', uniform: '#5c6834', accent: '#b8452b', // olive, rust red and off-white
    emblem: dunesEmblem,
  },
}
const KEY = 'attrition.nation'
const stored = () => { try { return localStorage.getItem(KEY) } catch { return null } }

let forced = null // in a match between people, the nation the room gave you (the creator's pick, or the other): not remembered
/** Your nation: the match's, else the one picked on the splash, Qasr until one is. */
export const myNation = () => NATIONS[forced] || NATIONS[stored()] || NATIONS.qasr
/** For this page only: the nation a match between people gave you. */
export function forceNation(id) { forced = NATIONS[id] ? id : null; paint() }
export const theirNation = () => myNation().id === 'qasr' ? NATIONS.dunes : NATIONS.qasr
export function setNation(id) { try { localStorage.setItem(KEY, id) } catch { /* private mode: for this page only */ } paint() }

/** The colours into the page's CSS: --mine and --theirs (and their light and ink shades). */
export function paint() {
  const st = document.documentElement.style, m = myNation(), t = theirNation()
  for (const [k, n] of [['mine', m], ['theirs', t]]) {
    st.setProperty(`--${k}`, n.map); st.setProperty(`--${k}-light`, n.light); st.setProperty(`--${k}-ink`, n.ink)
  }
  document.body.dataset.nation = m.id
}
