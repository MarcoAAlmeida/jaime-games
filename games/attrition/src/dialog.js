// Your side's cast talking: lines from your nation's script file
// (script/<nation>.txt, read by src/script.js), each with its speaker's
// portrait (src/portraits.js). While a line types out, the mouth flaps
// between neutral and talking; then the face rests on the line's expression.
//   talk(lines)  blocks: a panel at the bottom, a tap shows the whole line or
//                goes on to the next, SKIP ends it. For the tutorial only: a match never waits on it
//   bark(lines)  doesn't: a remark beside the advisor chips, one line at a time, queued
//                (at most BARK_QUEUE waiting), each going by itself; a tap skips to the next.
//                holdBarks(f) keeps them waiting while f() is true (a dossier is open)
//   speaker(el)  types lines into any box with .face, .name, .role and .text (the tutorial's panel)
//   onLine(f)    hears every line as it starts and ends (f(line, 'start' | 'end')): the chips' faces
// Each line is spoken too, in a gibberish voice per character (src/voice.js); over
// the radio (talk and bark; not the drill instructor beside you in the tutorial) it
// opens with a key-up and closes with a squelch.
import qasrText from '../script/qasr.txt?raw'
import dunesText from '../script/dunes.txt?raw'
import { parseScript, fill, ROLE_TITLE } from './script.js'
import { portraitUrl, placeholder } from './portraits.js'
import { myNation } from './nation.js'
import { syllable, squelch, keyUp } from './voice.js'

const SCRIPTS = { qasr: parseScript(qasrText, 'script/qasr.txt'), dunes: parseScript(dunesText, 'script/dunes.txt') }
const TYPE_MS = 24 // per character
const FLAP_MS = 110 // mouth open, mouth shut
const $ = s => document.querySelector(s)

/** "**bold**" into pieces, each typed a character at a time */
const pieces = text => text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(t => t.startsWith('**') ? { bold: true, t: t.slice(2, -2) } : { t })
const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
function shown(parts, n) {
  let out = ''
  for (const p of parts) {
    if (n <= 0) break
    const t = esc(p.t.slice(0, n)); n -= p.t.length
    out += p.bold ? `<b>${t}</b>` : t
  }
  return out
}

/** A cast member's name in your nation's script. */
export const castName = role => SCRIPTS[myNation().id].cast[role] || role

/** A face that falls back to the placeholder if the real portrait doesn't load. */
const failed = new Set()
export function face(img, nation, role, expression) {
  const url = portraitUrl(nation, role, expression)
  img.onerror = () => { failed.add(url); img.src = placeholder(nation, role, expression) }
  img.src = failed.has(url) ? placeholder(nation, role, expression) : url
}

/** The lines of one take for an event, picked at random, values filled in. */
const lastTake = {}
export function lines(event, values = {}) {
  const script = SCRIPTS[myNation().id], takes = script.events[event]
  if (!takes?.length) return []
  let i = Math.floor(Math.random() * takes.length)
  if (takes.length > 1 && i === lastTake[event]) i = (i + 1) % takes.length // not the same take twice running
  lastTake[event] = i
  return takes[i].map(l => ({ ...l, text: fill(l.text, values), name: script.cast[l.role] || l.role }))
}

const heard = new Set()
/** Calls f(line, 'start' | 'end') for every line any speaker says. */
export const onLine = f => heard.add(f)
const tell = (line, when) => { for (const f of heard) f(line, when) }

/** Types lines into a box: speak(line) resolves once the line is all there; done() shows it all now. */
export function speaker(root, { radio: radioByDefault = true } = {}) {
  const img = root.querySelector('.face'), name = root.querySelector('.name'), role = root.querySelector('.role'), text = root.querySelector('.text')
  let timer = 0, flap = 0, finish = null
  function stop() { clearInterval(timer); clearInterval(flap); timer = flap = 0 }
  function speak(line, { radio = radioByDefault } = {}) {
    stop()
    const nation = myNation(), parts = pieces(line.text), total = parts.reduce((n, p) => n + p.t.length, 0)
    name.textContent = line.name
    if (role) role.textContent = ROLE_TITLE[line.role] || line.role
    text.innerHTML = ''
    root.classList.add('typing')
    // preload the line's faces, so the flap doesn't flicker
    for (const e of ['neutral', 'talking', line.expression]) new Image().src = portraitUrl(nation, line.role, e)
    let open = false, n = 0
    face(img, nation, line.role, 'neutral')
    const plain = parts.map(p => p.t).join('')
    if (radio) keyUp()
    tell(line, 'start')
    return new Promise(resolve => {
      finish = () => {
        stop(); finish = null
        text.innerHTML = shown(parts, total)
        face(img, nation, line.role, line.expression)
        root.classList.remove('typing')
        if (radio) squelch(true)
        tell(line, 'end')
        resolve()
      }
      flap = setInterval(() => { // the mouth, and a syllable each time it opens on a word
        open = !open; face(img, nation, line.role, open ? 'talking' : 'neutral')
        const here = plain.slice(n, n + 3)
        if (open && /[a-z]/i.test(here)) syllable(nation.id, line.role, here)
      }, FLAP_MS)
      const t0 = performance.now() // by the clock, so a busy frame skips letters rather than slowing the line
      timer = setInterval(() => {
        const k = Math.min(total, Math.floor((performance.now() - t0) / TYPE_MS))
        if (k === n) return
        n = k; text.innerHTML = shown(parts, n)
        if (n >= total) finish()
      }, 16)
    })
  }
  return { speak, done: () => finish?.(), typing: () => !!finish, stop }
}

// ---------- talk: blocking, tap to go on ----------
const talkEl = $('#talk'), shade = $('#talkShade'), talker = speaker(talkEl)
let busy = false, next = null, skipped = false
export const talking = () => busy
/** Plays lines one by one, each waiting for a tap; resolves when they're done or skipped. */
export async function talk(list, { radio = true } = {}) {
  if (!list.length) return
  while (busy) await new Promise(r => setTimeout(r, 100)) // one conversation at a time
  busy = true; skipped = false
  talkEl.hidden = shade.hidden = false
  for (const line of list) {
    if (skipped) break
    talkEl.classList.remove('more')
    await talker.speak(line, { radio })
    if (skipped) break
    talkEl.classList.add('more')
    await new Promise(r => { next = r })
  }
  talker.stop()
  talkEl.hidden = shade.hidden = true
  busy = false
}
const tapTalk = e => {
  e.stopPropagation()
  if (talker.typing()) return talker.done()
  next?.(); next = null
}
shade.addEventListener('pointerup', tapTalk)
talkEl.addEventListener('pointerup', e => { if (!e.target.closest('.skip')) tapTalk(e) })
talkEl.querySelector('.skip').addEventListener('click', e => { e.stopPropagation(); skipped = true; talker.done(); next?.(); next = null })

// ---------- bark: remarks beside the advisor chips, queued, never blocking ----------
export const BARK_QUEUE = 4 // lines waiting at most: the oldest go first, so it never becomes noise
const barkEl = $('#bark'), barker = speaker(barkEl)
const queue = []
let barking = false, held = () => false, skip = null, gen = 0
const wait = ms => new Promise(r => { const t = setTimeout(r, ms); skip = () => { clearTimeout(t); r() } })
/** Queues the lines; each is said beside its speaker's chip, then goes by itself. */
export function bark(list) {
  queue.push(...list)
  while (queue.length > BARK_QUEUE) queue.shift()
  if (!barking) run()
}
async function run() {
  barking = true
  const mine = gen
  while (queue.length && mine === gen) {
    while (held() && mine === gen) { barkEl.hidden = true; await new Promise(r => setTimeout(r, 200)) }
    if (mine !== gen) break
    const line = queue.shift()
    barkEl.hidden = false
    await barker.speak(line)
    if (mine !== gen) break
    await wait(1800 + line.text.length * 35)
  }
  if (mine === gen) { barkEl.hidden = true; barking = false }
}
/** Keeps the remarks waiting while f() is true. */
export const holdBarks = f => { held = f }
/** Stops every remark, and drops the ones waiting. */
export function hush() { queue.length = 0; gen++; barking = false; skip?.(); barker.stop(); barkEl.hidden = true }
barkEl.addEventListener('pointerup', () => { if (barker.typing()) barker.done(); else skip?.() })
