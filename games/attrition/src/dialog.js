// Your side's cast talking: lines from your nation's script file
// (script/<nation>.txt, read by src/script.js), each with its speaker's
// portrait (src/portraits.js). While a line types out, the mouth flaps
// between neutral and talking; then the face rests on the line's expression.
//   talk(lines)  blocks: a panel at the bottom, a tap shows the whole line or
//                goes on to the next, SKIP ends it. For the report and the tutorial
//   bark(lines)  doesn't: a short line beside the map that goes by itself. While you aim
//   speaker(el)  types lines into any box with .face, .name, .role and .text (the tutorial's panel)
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

/** A face that falls back to the placeholder if the real portrait doesn't load. */
const failed = new Set()
function face(img, nation, role, expression) {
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
    return new Promise(resolve => {
      finish = () => {
        stop(); finish = null
        text.innerHTML = shown(parts, total)
        face(img, nation, line.role, line.expression)
        root.classList.remove('typing')
        if (radio) squelch(true)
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

// ---------- bark: a short line beside the map, gone by itself ----------
const barkEl = $('#bark'), barker = speaker(barkEl)
let barkTimer = 0
/** Says the lines beside the map, one after another, without waiting for taps. */
export async function bark(list) {
  if (!list.length) return
  clearTimeout(barkTimer)
  const mine = Symbol('bark'); bark.current = mine
  barkEl.hidden = false
  for (const line of list) {
    await barker.speak(line)
    if (bark.current !== mine) return // a newer line took over
    await new Promise(r => { barkTimer = setTimeout(r, 1800 + line.text.length * 35) })
    if (bark.current !== mine) return
  }
  barkEl.hidden = true
}
export function hush() { bark.current = null; clearTimeout(barkTimer); barker.stop(); barkEl.hidden = true }
barkEl.addEventListener('pointerup', () => hush())
