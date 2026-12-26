// The dossiers: each advisor's full-screen view (see "Decided for the
// dossiers" in the concept). One covers the map under the top band, right of
// the chips, and never scrolls on a landscape phone (844 × 390): short text,
// tabs, and lists kept to what fits. They read your side's view and its
// events (src/controller.js); the buttons carry data-act, and the screen
// (src/screen.js) handles them. Positions are map metres.
//   fire:   fire on PRIMARY / MANUAL / HOLD, the target, SHOOT or MOVE, the bracket, range and supply,
//           the walking-in log, the battery, and the override (azimuth, elevation, charge)
//   intel:  the drone's orders, the priority list (▲▼ to reorder; top is the primary), and the report by round
//           (each target has SHOW ON MAP, ⌖)
//   front:  each segment's balance; supply: every asset of yours, with SHOW ON MAP, and REACHES ALL; help: settings, and every unit card
// Each dossier but SUPPLY ends with the unit cards of what it commands (src/cards.js), written from their numbers.
import { KEYS } from './keys.js'
import { FOG } from './fog.js'
import { SPOT } from './view.js'
import { miss } from './ballistics.js'
import { outlook, levelFor } from './crew.js'
import { segmentOf, SEGMENTS } from './layout.js'
import { CARDS, ROUND, reachOnFlat, kmh, roundSeconds } from './cards.js'
import { FRONT } from './front.js'
import { groundAt } from './hex.js'

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
export const km = m => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const bearing = (a, b) => ((Math.atan2(b.x - a.x, b.z - a.z) * 180 / Math.PI) + 360) % 360
/** How a target reads in a list: "Enemy barracks · south", "Emplacements · centre front". */
export const targetName = t => t.kind === 'battery' ? 'Enemy battery' : t.kind === 'emplacement' ? `Emplacement · ${t.segment} front` : `Enemy ${t.name.replace(',', ' ·').toLowerCase()}`
const missText = m => `${Math.round(Math.abs(m.long))} m ${m.long > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(m.right))} m ${m.right > 0 ? 'right' : 'left'}`
const label = t => `<span class="lab">${t}</span>`
const kmOf = m => `${+(m / 1000).toFixed(1)} km`

/** The unit cards, as one line each, from their numbers: change a card and this follows. */
export const CARD_TEXT = {
  battery: () => { const c = CARDS.battery; return `${c.muzzle} m/s · reaches about ${kmOf(reachOnFlat())} · ${c.shots} shot a round · ${c.speed.sand} km/h on sand, ${c.speed.rock} on rock · no shot in a round it drives · fires only within ${kmOf(CARDS.depot.supply)} of a standing depot` },
  drone: () => { const c = CARDS.drone; return `${c.speed} km/h · sensor ${kmOf(c.sensor)} · ${c.hits} hits · a new one ${c.replace} round after a loss · a segment's lap ${lapRounds().toFixed(1)} rounds · FOLLOW circles at ${c.follow.close} m` },
  base: () => { const c = CARDS.base; return `${c.perSide} a side · shells destroy it, and its drone · it comes back in another segment ${c.respawn.first}, ${c.respawn.first + c.respawn.more}, ${c.respawn.first + 2 * c.respawn.more}… rounds after each loss` },
  barracks: () => { const a = CARDS.barracks.antiDrone; return `stands within ${kmOf(CARDS.barracks.fromFront)} of the front line · keeps ${FRONT.perBarracks} emplacements on the line, ${FRONT.supply} new a round · shoots at drones within ${kmOf(a.radius)}, certain within ${a.kill} m` },
  depot: () => `supplies a battery within ${kmOf(CARDS.depot.supply)}`,
  emplacement: () => { const c = CARDS.emplacement; return `reaches ${kmOf(c.range)} · ${c.hits} hits · ${Math.round(c.hit * 100)}% to hit` },
}
const lapRounds = () => 4 * (10240 / 3 - 2 * CARDS.drone.inset) / kmh(CARDS.drone.speed) / roundSeconds()
const cardsOf = (...kinds) => `<div class="cards">${kinds.map(k => `<div class="card"><b>${esc(CARDS[k].name.toUpperCase())}</b><span>${esc(CARD_TEXT[k]())}</span></div>`).join('')}</div>`

/**
 * ctx: { view(): the side's view, or null before the match; order: the screen's order
 * ({ fire, manual, mode, move, override, prio }); aim: { az, el, ch }; arm(): what the
 * next tap sets; own(): your pieces in map metres ({ name, tag, x, z }); size;
 * cast(role): a name; settings(): { levels, muted, autopause, quality, qualityNow, fog, shellCam, droneCam }; ui: { round (intel's tab), reaches (REACHES ALL) } }
 */
export function makeDossiers(ctx) {
  const me = () => ctx.view().side

  /** Your standing targets in the order they'll fire: the view's list, as you have reordered it. */
  function targets() {
    const v = ctx.view(), standing = v.targets.filter(t => t.alive)
    const p = ctx.order.prio
    if (!p) return standing
    const by = new Map(standing.map(t => [t.key, t]))
    return [...p.filter(k => by.has(k)).map(k => by.get(k)), ...standing.filter(t => !p.includes(t.key))]
  }
  /** What the battery fires on next: { point, name, key, kind, skipped } or null. On the primary, the first on the list in reach (about: the rules judge reach on the real ground). */
  function current() {
    const o = ctx.order
    if (o.fire === 'hold') return null
    if (o.fire === 'manual') return o.manual ? { point: o.manual, name: 'Manual target', key: null, kind: 'spot' } : null
    const list = targets(), b = ctx.view().me.battery
    const t = list.find(x => dist(b, x) <= b.reach) || list[0]
    return t ? { point: { x: t.x, z: t.z }, name: targetName(t), key: t.key, kind: t.kind, skipped: t !== list[0] ? list[0] : null } : null
  }

  // ---------- fire control ----------
  function fire() {
    const v = ctx.view(), b = v.me.battery, o = ctx.order, c = current()
    const modes = [['primary', 'PRIMARY'], ['manual', 'MANUAL'], ['hold', 'HOLD']]
      .map(([id, t]) => `<button data-act="fire" data-v="${id}" aria-pressed="${o.fire === id}">${t}</button>`).join('')
    let name, note
    if (!b.alive) { name = 'Battery destroyed'; note = 'Nothing left to fire.' }
    else if (o.fire === 'hold') { name = 'Holding fire'; note = 'The battery stays quiet, and harder to find.' }
    else if (o.fire === 'manual') {
      name = o.manual ? `Grid ${(o.manual.x / 1000).toFixed(1)} · ${(o.manual.z / 1000).toFixed(1)}` : 'No manual target'
      note = o.manual ? `Set by a long-press · ${km(dist(b, o.manual))} · until you set another` : 'Long-press the map to set one.'
    } else if (c) {
      const t = targets().find(x => x.key === c.key)
      name = c.name; note = `${c.skipped ? `${targetName(c.skipped)} is out of range: next in reach` : 'Primary from Intelligence'} · ${t.kind === 'emplacement' ? 'on the front' : `seen R${seenRound(t)}`} · ${km(dist(b, c.point))}`
    } else { name = 'No primary'; note = 'Nothing found to fire on yet: no shot. Send the drone, or long-press the map for a manual target.' }
    const warn = !b.alive ? '' : o.mode === 'move' && o.move ? 'DRIVING: no shot while the battery drives.'
      : !b.supplied ? `NO SUPPLY: no standing fuel depot within ${kmOf(CARDS.depot.supply)}. Drive closer to one.`
        : c && dist(b, c.point) > b.reach ? `OUT OF RANGE: ${km(dist(b, c.point))}, and the gun reaches about ${kmOf(b.reach)}. Drive closer.` : ''
    // the move
    const ground = groundAt({ size: ctx.size, ground: v.map.ground }, b.x, b.z), each = kmh(CARDS.battery.speed[ground]) * roundSeconds()
    const moveNote = ctx.arm() === 'move' ? 'Tap the map where the battery goes'
      : o.mode === 'move' && o.move ? `to ${km(dist(b, o.move))} away · about ${Math.max(1, Math.ceil(dist(b, o.move) / each))} round${dist(b, o.move) > each ? 's' : ''}, no shots`
        : `on ${ground}: ${km(each)} a round`
    const modeRow = `<div class="row"><button data-act="mode" data-v="shoot" aria-pressed="${o.mode === 'shoot'}">SHOOT</button>`
      + `<button data-act="mode" data-v="move" aria-pressed="${o.mode === 'move'}"${b.alive ? '' : ' disabled'}>MOVE</button>`
      + `<span class="k small">${esc(moveNote)}</span></div>`
    // the bracket, and this target's shots so far
    let bracket = '–', pct = 0
    if (c && !o.override) {
      const ol = outlook({ from: b, target: c.point, xp: b.xp, moved: b.moving, bracket: b.bracket })
      bracket = ol.sure ? `shot ${ol.k}: sure to hit` : `shot ${ol.k} · ~${Math.round(ol.expected)} m off${ol.sureBy ? ` · sure by ${ol.sureBy}` : ' · none while moving'}`
      pct = ol.sure ? 100 : 100 * (1 - ol.level.close ** (ol.k - 1))
    } else if (o.override) bracket = 'your override: the crew only watches'
    const launches = new Map(v.events.filter(e => e.type === 'launch' && e.side === me()).map(e => [e.n, e]))
    const walk = c ? v.myShots.filter(s => c.key ? s.key === c.key : s.target && dist(s.target, c.point) < 1).slice(-4).map(s => {
      const from = launches.get(s.n)?.at
      const m = s.impact && from ? missText(miss(from, s.target, s.impact)) : 'lost off the map'
      const by = s.override ? 'your override' : s.crew.lucky ? 'lucky' : s.crew.sure ? 'sure' : !s.crew.windRead ? 'wind misread' : s.hits.length ? 'hit' : 'closing'
      return `<div class="walk"><b>#${s.n}</b><span>${s.hits.some(h => h.side !== me()) ? 'hit' : m}</span><span class="k">${by}</span></div>`
    }).join('') : ''
    const lv = levelFor(b.xp), last = v.myShots.at(-1)
    const facts = [['Experience', `XP ${b.xp} · ${lv.name}`], ['Position', `${b.moving ? 'Moved' : 'Stationary'} · ${segmentOf(ctx.size, b.z)} · ${ground}`],
      ['Supply', b.supplied ? 'in a depot\'s reach' : 'NONE: no shot'],
      ['Wind', `${v.wind.speed.toFixed(1)} m/s${last ? ` · ${last.crew.windRead ? 'read right' : 'misread'}` : ''}`], ['Shells', `${v.myShots.length} fired`]]
    const rows = [['az', 'Azimuth', '°'], ['el', 'Elevation', '°'], ['ch', 'Charge', '%']].map(([k, t, u]) => `<div class="aim"><span>${t}</span>`
      + `<button class="step" data-act="nudge" data-k="${k}" data-by="-0.1" aria-label="${t} minus 0.1">−−</button><button class="step" data-act="nudge" data-k="${k}" data-by="-0.01" aria-label="${t} minus 0.01">−</button>`
      + `<input class="exact" data-k="${k}" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="${t}" value="${ctx.aim[k].toFixed(2)}"${o.override ? '' : ' disabled'}><i>${u}</i>`
      + `<button class="step" data-act="nudge" data-k="${k}" data-by="0.01" aria-label="${t} plus 0.01">+</button><button class="step" data-act="nudge" data-k="${k}" data-by="0.1" aria-label="${t} plus 0.1">++</button></div>`).join('')
    return `<div class="cols fire">
      <div class="col">
        <div>${label('FIRE ON · KEPT UNTIL YOU CHANGE IT')}<div class="row three">${modes}</div></div>
        <div class="box"><b>${esc(name)}</b><span class="k">${esc(note)}</span>${warn ? `<span class="warn">${esc(warn)}</span>` : ''}</div>
        ${modeRow}
        <div class="row"><span class="k w">Bracket</span><span class="meter"><i style="width:${pct}%"></i></span><span class="mono small">${esc(bracket)}</span></div>
        <div class="log">${walk || (c ? '<span class="k small">No shots at this target yet.</span>' : '')}</div>
      </div>
      <div class="col">
        <div class="facts">${facts.map(([k, x]) => `<div><span class="k">${k}</span><b>${esc(x)}</b></div>`).join('')}</div>
        <div class="row split">${label('OVERRIDE')}<button data-act="override" aria-pressed="${!!o.override}">${o.override ? 'ON · CREW WATCHES' : 'OFF · THE CREW AIMS'}</button></div>
        <div class="aims${o.override ? '' : ' off'}">${rows}</div>
      </div>
    </div>${cardsOf('battery')}`
  }
  /** The list as Intelligence shows it: emplacements are many, so one row per segment's, where its first stands, moving together. */
  function targetRows() {
    const b = ctx.view().me.battery, rows = [], bySeg = {}
    for (const t of targets()) {
      const g = t.kind === 'emplacement' && bySeg[t.segment]
      if (g) { g.keys.push(t.key); g.n++; g.near = Math.min(g.near, dist(b, t)); continue }
      const row = { kind: t.kind, segment: t.segment, keys: [t.key], n: 1, t, near: dist(b, t) }
      if (t.kind === 'emplacement') bySeg[t.segment] = row
      rows.push(row)
    }
    return rows
  }
  const seenRound = t => t.kind === 'battery' ? ctx.view().enemy.battery?.round ?? '?' : ctx.view().detected.find(d => d.key === t.key)?.round ?? '?'
  /** What the drone follows, or will: "enemy battery", "enemy barracks · north"; searching for a battery gone from sight. */
  const followed = () => { const f = ctx.view().me.drone.follow, t = f?.searching && !ctx.order.prio ? f : targets()[0]; return t ? `${targetName(t).toLowerCase()}${t.searching ? `, lost R${ctx.view().enemy.battery.round}` : ''}` : 'nothing yet' }
  /** The drone: its state, and its orders (a segment of the enemy's to fly over, or home). */
  function drone() {
    const v = ctx.view(), d = v.me.drone, base = v.me.base, o = ctx.order
    const state = !base.alive ? `LOST WITH ITS BASE · base back in R${base.back}`
      : d.state === 'down' ? `SHOT DOWN · the next one is ready in R${d.ready}`
        : d.state === 'home' ? (d.order ? 'AT THE BASE · takes off this round' : 'AT THE BASE')
          : d.state === 'back' ? `FLYING HOME · ${d.hp} of ${CARDS.drone.hits} hits left` : d.order === 'follow' ? `ON ${followed().toUpperCase()} · ${d.hp}/${CARDS.drone.hits}` : `OVER THEIR ${d.segment.toUpperCase()} · ${d.hp} of ${CARDS.drone.hits} hits left`
    const want = o.drone || d.order
    const btn = (id, t) => `<button data-act="drone" data-v="${id}" aria-pressed="${id === 'recall' ? o.drone === 'recall' : want === id && o.drone !== 'recall'}">${t}</button>`
    return `<div class="drone">${label(`DRONE ${d.n} · ${state}`)}<div class="row four">${btn('north', 'NORTH')}${btn('centre', 'CENTRE')}${btn('south', 'SOUTH')}${btn('follow', 'FOLLOW')}${btn('recall', 'RECALL')}</div></div>`
  }

  // ---------- intelligence ----------
  function intel() {
    const v = ctx.view(), rows = targetRows()
    const MAX = 5 // what fits without scrolling under the drone; the rest, by rank, below
    const shown = rows.slice(0, MAX)
    const html = shown.map((r, i) => {
      const name = r.kind === 'emplacement' ? `Emplacements · ${r.segment} front` : targetName(r.t)
      const note = r.kind === 'emplacement' ? `${r.n} on the line · ${km(r.near)}` : `seen R${seenRound(r.t)} · ${km(r.near)}`
      return `<div class="target${i === 0 ? ' primary' : ''}"><b class="n">${i + 1}</b><div class="tn"><b>${esc(name)}</b><span class="k">${esc(note)}</span></div>`
        + (i === 0 ? '<span class="tagp">PRIMARY</span>' : '<span></span>')
        + `<button data-act="show" data-key="${r.keys[0]}" aria-label="Show ${esc(name)} on the map">${SPOT}</button>`
        + `<button data-act="up" data-i="${i}" aria-label="Move ${esc(name)} up"${i ? '' : ' disabled'}>▲</button><button data-act="down" data-i="${i}" aria-label="Move ${esc(name)} down"${i < shown.length - 1 ? '' : ' disabled'}>▼</button></div>`
    }).join('')
    const more = rows.length > MAX ? `<span class="k small">and ${rows.length - MAX} more below, by rank</span>` : ''
    const gone = v.targets.filter(t => !t.alive)
    const goneLine = gone.length ? `<span class="gone">${gone.map(t => `${esc(targetName(t))} · destroyed R${lostRound(t) ?? '?'}`).join(' · ')}</span>` : ''
    // the report, by round, from the events
    const ended = v.round - 1
    const tabs = []
    for (let r = Math.max(1, ended - 4); r <= ended; r++) tabs.push(r)
    const at = tabs.includes(ctx.ui.round) ? ctx.ui.round : ended
    const rep = ended >= 1 ? reportOf(at) : [['', 'k', 'The first report comes after round 1.']]
    const det = kind => v.detected.filter(d => d.kind === kind), mineGone = kind => det(kind).filter(d => !d.alive).length
    const g = v.enemy.battery, killed = v.events.some(e => e.type === 'lost' && e.touched.kind === 'battery' && e.touched.side !== me())
    const tally = [['Battery', killed ? 'destroyed' : g ? (g.seen ? 'in sight' : `last seen R${g.round}`) : 'not found', killed ? 'm' : g ? (g.seen ? 'o' : '') : 'k'],
      ['Base', det('base').some(d => d.alive) ? 'found' : det('base').length ? 'destroyed' : 'not found', det('base').some(d => d.alive) ? 'o' : ''],
      ['Barracks', `${det('barracks').length} of 3${mineGone('barracks') ? ` · ${mineGone('barracks')} gone` : ''}`, mineGone('barracks') ? 'm' : ''],
      ['Depots', `${det('depot').length} of 3${mineGone('depot') ? ` · ${mineGone('depot')} gone` : ''}`, mineGone('depot') ? 'm' : '']]
    return `<div class="cols intel">
      <div class="col tight">
        ${drone()}
        ${label('TARGETS · TOP IS PRIMARY')}
        ${html || '<span class="k small">Nothing to target yet. Send the drone: what it flies over, it finds.</span>'}${more}${goneLine}
        <span class="k small hint">long-press the map: manual target</span>
      </div>
      <div class="col">
        <div class="row tabs">${tabs.map(r => `<button data-act="round" data-v="${r}" aria-pressed="${r === at}">R${r}</button>`).join('')}</div>
        ${rep.map(([k, cls, x]) => `<div class="rep"><b class="${cls}">${k}</b><span>${esc(x)}</span></div>`).join('')}
        <div class="tally">${tally.map(([k, x, cls]) => `<div><span class="k">${k}</span><b class="${cls}">${x}</b></div>`).join('')}</div>
      </div>
    </div>${cardsOf('drone', 'base')}`
  }
  const lostRound = t => ctx.view().events.find(e => e.type === 'lost' && e.touched.side === t.side && e.touched.id === t.id)?.round
  /** One round's report, from the events you saw: [[heading, colour class, text]]. */
  function reportOf(round) {
    const v = ctx.view(), mine = me(), ev = v.events.filter(e => e.round === round), out = []
    const ours = ev.filter(e => e.side === mine)
    const noShot = ours.find(e => e.type === 'no-shot'), launch = ours.find(e => e.type === 'launch'), land = ours.find(e => e.type === 'impact')
    if (noShot) out.push(['OUR SHOT', 'k', `No shot: ${noShot.why}.`])
    else if (launch) {
      const hits = ours.filter(e => e.type === 'hit' && e.touched.side !== mine)
      const named = hits.map(h => h.touched.kind === 'emplacement' ? 'an emplacement' : `their ${h.touched.name.toLowerCase()}`)
      out.push(['OUR SHOT', hits.length ? 'm' : '', (launch.skipped ? 'Primary out of range: fired on the next in reach. ' : '') + (hits.length ? `Hit: ${named.join(', ')}.`
        : land?.at && launch.target ? `${cap(missText(miss(launch.at, launch.target, land.at)))} of the target.` : 'Lost off the map.')])
    }
    for (const imp of ev.filter(e => e.type === 'impact' && e.side !== mine)) {
      const lost = ev.filter(e => e.type === 'lost' && e.touched.side === mine && e.n === imp.n && e.side === imp.side)
      if (lost.length) { out.push(['INCOMING', 'd', `Lost: our ${lost.map(e => e.touched.name.toLowerCase()).join(', ')}.`]); continue }
      if (!imp.at) { out.push(['INCOMING', '', 'Their shell went off the map.']); continue }
      const near = ctx.own().map(q => ({ q, d: dist(q, imp.at) })).sort((a, b) => a.d - b.d)[0]
      out.push(['INCOMING', near.d < 500 ? 'd' : '', `Landed ${Math.round(near.d)} m from our ${near.q.name.toLowerCase()}. Nothing lost.`])
    }
    const found = ours.filter(e => e.type === 'detected')
    if (found.length) out.push(['FOUND', 'o', `The drone found their ${found.map(e => e.touched.name.toLowerCase()).join(', ')}.`])
    const sighted = ours.find(e => e.type === 'sighted')
    if (sighted) out.push(['SIGHTED', 'o', `The drone saw their battery at grid ${(sighted.at.x / 1000).toFixed(1)} · ${(sighted.at.z / 1000).toFixed(1)}.`])
    for (const e of ev.filter(e => e.type === 'drone-lost')) out.push(['DRONE', e.touched.side === mine ? 'd' : 'm', e.touched.side === mine ? `Our drone is lost${e.why === 'with its base' ? ', with its base' : ', shot down'}.` : `We shot down their drone${e.why === 'overhead' ? ' overhead' : ''}.`])
    for (const e of ev.filter(e => e.type === 'drone-hit' && e.touched.side === mine && e.hp > 0)) out.push(['DRONE', 'd', `Our drone was hit: ${e.hp} left.`])
    for (const e of ev.filter(e => e.type === 'base-destroyed')) out.push(['BASE', e.touched.side === mine ? 'd' : 'm', e.touched.side === mine ? `Our drone base is destroyed: back in round ${e.back}.` : 'We destroyed their drone base.'])
    if (ev.some(e => e.type === 'base-reappeared')) out.push(['BASE', 'o', 'Our drone base is up again, in another segment.'])
    for (const e of ev.filter(e => ['collapsing', 'collapsed'].includes(e.type))) {
      const us = e.touched.side === mine
      out.push(['FRONT', us ? 'd' : 'm', e.type === 'collapsed' ? `${us ? 'Our' : 'Their'} ${e.touched.segment} segment has collapsed.` : `${us ? 'Our' : 'Their'} ${e.touched.segment} line is being pushed back.`])
    }
    const end = ev.find(e => e.type === 'outcome')
    if (end) out.push(['END', end.winner === mine ? 'm' : 'd', v.outcome ? `${cap(v.outcome.result)}: ${v.outcome.reason}.` : 'The match is over.'])
    return out.length ? out.slice(0, 6) : [['', 'k', 'Nothing to report.']]
  }

  // ---------- the front ----------
  function front() {
    const v = ctx.view()
    const ours = SEGMENTS.filter(g => v.me.barracks.find(b => b.segment === g)?.alive)
    const theirs = v.detected.filter(d => d.kind === 'barracks')
    const cards = v.front.segments.map(g => {
      const total = g.mine + g.theirs || 1
      const state = g.state === 'collapsed' ? ['COLLAPSED', 'd'] : g.theirState === 'collapsed' ? ['WON', 'm'] : g.state === 'collapsing' ? [`PUSHED BACK ${Math.round(g.pushed * 100)}%`, 'd']
        : g.theirState === 'collapsing' ? [`PUSHING ${Math.round(g.pushing * 100)}%`, 'm'] : ['HOLDING', 'm']
      const ourB = v.me.barracks.find(b => b.segment === g.segment), theirB = theirs.find(d => d.segment === g.segment)
      const note = `${ourB?.alive ? 'Our barracks stands' : 'Our barracks is lost'}. ${theirB ? `Theirs is ${theirB.alive ? 'known' : 'destroyed'}.` : 'Theirs: not found.'}`
      return `<div class="seg ${state[1]}"><b>${cap(g.segment)}</b><span class="count"><span class="b">${g.mine}</span> v <span class="r">${g.theirs}</span></span>`
        + `<span class="mono small ${state[1]}">${state[0]}</span><span class="bar"><i style="width:${100 * g.mine / total}%"></i></span><span class="k small">${esc(note)}</span></div>`
    }).join('')
    return `<div class="segs">${cards}</div>
      <p class="k">Our barracks: ${ours.length ? ours.join(', ') : 'none'} standing. Theirs known: ${theirs.length ? theirs.map(d => d.segment + (d.alive ? '' : ' (destroyed)')).join(', ') : 'none'}. Equal counts hold; one fewer and the line is pushed back, folding after about 8 rounds.</p>${cardsOf('barracks', 'emplacement')}`
  }

  // ---------- logistics ----------
  /**
   * Everything of yours, for the list: [{ key, name, segment, x, z, state, status, front, hit }].
   * `state`: ok | moving | burning | destroyed | away (a drone with nothing to show on the map);
   * `front`: metres to the front line (the map's centre); `hit`: rounds since it was last hit, or null.
   */
  function assets() {
    const v = ctx.view(), side = me(), { battery: b, base, drone: d } = v.me
    const since = id => { const e = v.events.findLast(e => (e.type === 'hit' || e.type === 'drone-hit') && e.touched.side === side && e.touched.id === id); return e ? v.round - e.round : null }
    const row = (id, name, p, state, status, hitId = id) => ({ key: `${side}:${id}`, name, segment: segmentOf(ctx.size, p.z), x: p.x, z: p.z, state, status, front: Math.abs(p.x - ctx.size / 2), hit: since(hitId) })
    const driving = b.moveTo || (ctx.order.mode === 'move' && ctx.order.move)
    const building = (kind, name) => x => row(x.id, name, x, x.alive ? 'ok' : kind === 'depot' ? 'burning' : 'destroyed', x.alive ? 'OK' : kind === 'depot' ? 'BURNING' : 'DESTROYED')
    const order = (p, q) => SEGMENTS.indexOf(p.segment) - SEGMENTS.indexOf(q.segment)
    return [
      row('battery', 'Battery', b, !b.alive ? 'destroyed' : driving ? 'moving' : 'ok', !b.alive ? 'DESTROYED' : driving ? 'MOVING' : 'OK'),
      row(base.id, 'Drone base', base, base.alive ? 'ok' : 'destroyed', base.alive ? 'OK' : `DESTROYED · BACK R${base.back}`),
      row('drone', `Drone ${d.n}`, d, d.flying ? 'moving' : d.state === 'down' ? 'away' : 'ok', d.flying ? `FLYING · ${d.hp}/${CARDS.drone.hits}` : d.state === 'down' ? `LOST · NEXT R${d.ready}` : 'AT ITS BASE', `drone-${d.n}`),
      ...[...v.me.barracks].sort(order).map(building('barracks', 'Barracks')),
      ...[...v.me.depots].sort(order).map(building('depot', 'Fuel depot')),
    ]
  }
  function supply() {
    const cam = ctx.settings().droneCam
    const tone = { ok: 'm', moving: 'o', burning: 'd', destroyed: 'd', away: 'k' }
    const rows = assets().map(a => `<div class="asset"><b>${esc(a.name)}</b><span class="mono ${tone[a.state]}">${esc(a.status)}</span><span>${cap(a.segment)}</span>`
      + `<span class="mono">${km(a.front)}</span><span class="mono${a.hit === null ? ' k' : ' d'}">${a.hit === null ? '–' : a.hit}</span>`
      + `<span class="do">${a.key.endsWith(':drone') ? `<button data-act="cam" aria-pressed="${!!cam}">CAM</button>` : ''}<button data-act="show" data-key="${a.key}" aria-label="Show ${esc(a.name)}, ${a.segment}, on the map"${a.state === 'away' ? ' disabled' : ''}>${SPOT} SHOW ON MAP</button></span></div>`).join('')
    return `<div class="assets"><div class="asset head"><button data-act="reaches" aria-pressed="${!!ctx.ui.reaches}">REACHES ALL</button><span></span><span></span><span>TO FRONT</span><span>ROUNDS SINCE HIT</span><span></span></div>${rows}</div>`
  }

  // ---------- a unit picked on the map: the small panel under its camera ----------
  /**
   * What the side knows of the piece `key` ("side:id"), as src/sight.js lists it: { name, mine, html }, or null
   * when it knows nothing of it (now). Orders only for what takes them: the battery, the drone, and a target.
   */
  function unit(key, piece) {
    const v = ctx.view(), o = ctx.order
    if (!v) return null
    const a = assets().find(a => a.key === key), p = piece || a
    if (!p) return null
    const mine = !!a || p.side === me(), rows = [], add = (k, x, tone = '') => rows.push(`<div><span class="k">${k}</span><b class="${tone}">${x}</b></div>`)
    const press = (act, v, t, on, off = false) => `<button data-act="${act}" data-v="${v}" aria-pressed="${on}"${off ? ' disabled' : ''}>${t}</button>`
    const seg = cap(p.segment || segmentOf(ctx.size, p.z)), b = v.me.battery
    let name = a?.name, orders = ''
    if (a) add('Status', esc(a.status), { ok: 'm', moving: 'o', burning: 'd', destroyed: 'd', away: '' }[a.state])
    else if (p.kind === 'emplacement') { name = 'Emplacement'; const e = v.front.emplacements.find(e => e.id === p.id0); add('Status', p.state === 'ok' ? `${e?.hp ?? '?'}/${CARDS.emplacement.hits} HITS LEFT` : 'KNOCKED OUT', p.state === 'ok' ? 'm' : 'd') }
    else if (p.kind === 'drone') { name = 'Enemy drone'; add('Status', 'OVER OUR GROUND', 'd') }
    else if (p.kind === 'battery') { name = 'Enemy battery'; add('Status', p.state === 'ghost' ? `LAST SEEN R${p.round}` : 'SEEN NOW', p.state === 'ghost' ? '' : 'd') }
    else { name = `Enemy ${(p.name || CARDS[p.kind].name).split(',')[0].toLowerCase()}`; add('Status', p.state === 'ok' ? 'STANDING' : 'DESTROYED', p.state === 'ok' ? 'd' : '') }
    add('Position', `<span id="unitPos">${spot(p)}</span> · ${seg}`)
    const id = key.split(':')[1]
    if (mine && id === 'battery') {
      const c = current()
      add('Order', !b.alive ? '–' : o.mode === 'move' ? (o.move ? `Drive ${km(dist(b, o.move))}` : 'Move: tap where') : o.fire === 'hold' ? 'Hold fire' : c ? `Fire · ${esc(c.name)}` : 'Fire · no target yet')
      add('Supply', b.supplied ? 'In reach' : 'NONE: no shot', b.supplied ? '' : 'd'); add('Crew', `${esc(cap(levelFor(b.xp).name))} · XP ${b.xp}`)
      if (b.alive) orders = press('fire', 'primary', 'PRIMARY', o.fire === 'primary') + press('fire', 'hold', 'HOLD', o.fire === 'hold') + press('mode', o.mode === 'move' ? 'shoot' : 'move', 'MOVE', o.mode === 'move') + press('advisor', 'fire', 'MORE ▸', false)
    } else if (mine && id === 'drone') {
      const d = v.me.drone, now = o.drone || d.order || 'recall'
      add('Order', now === 'recall' ? (d.flying ? 'Fly home' : 'Stay at base') : `${now === 'follow' ? `Follow · ${esc(followed())}` : `Watch their ${now}`}${o.drone ? ', from this round' : ''}`)
      orders = SEGMENTS.map(g => press('drone', g, g.toUpperCase(), now === g)).join('') + '</div><div class="row">' + press('drone', 'follow', 'FOLLOW PRIMARY', now === 'follow') + press('drone', 'recall', 'RECALL', now === 'recall')
    } else if (mine && id.startsWith('barracks')) add('Does', `${FRONT.perBarracks} emplacements, ${FRONT.supply} new a round`)
    else if (mine && id.startsWith('depot')) add('Battery', !a || a.state === 'burning' ? 'Supplies nothing' : dist(p, b) <= CARDS.depot.supply ? `In its reach · ${km(dist(p, b))}` : `Out of its reach · ${km(dist(p, b))}`)
    if (a && a.hit !== null) add('Last hit', a.hit ? `${a.hit} round${a.hit > 1 ? 's' : ''} ago` : 'This round', 'd')
    if (!mine) {
      if (b.alive && p.kind !== 'drone') add('From our gun', `${km(dist(p, b))}${dist(p, b) > b.reach ? ' · out of reach' : ''}`)
      const n = targets().findIndex(t => t.key === key)
      if (n >= 0) { add('Target', n ? `No. ${n + 1} on the list` : 'PRIMARY', n ? '' : 'o'); orders = press('primary', key, n ? 'MAKE PRIMARY' : 'PRIMARY', !n) + press('advisor', 'intel', 'LIST ▸', false) }
    }
    return { name, mine, html: `<div class="facts">${rows.join('')}</div>${orders ? `<div class="row">${orders}</div>` : ''}` }
  }
  /** A place in the camera readout's numbers: km east and north of the map's middle. */
  const spot = p => [p.x, p.z].map(c => ((c - ctx.size / 2) / 1000).toFixed(2).replace('-', '−')).join(', ')

  // ---------- help ----------
  function help() {
    const s = ctx.settings()
    const tabs = `<div class="row tabs">${[['settings', 'SETTINGS'], ...(s.mouse ? [['keys', 'KEYS']] : []), ['cards', 'UNIT CARDS']].map(([id, t]) => `<button data-act="helptab" data-v="${id}" aria-pressed="${(ctx.ui.help || 'settings') === id}">${t}</button>`).join('')}</div>`
    if (ctx.ui.help === 'cards') return `${tabs}<p class="k small">A round is ${ROUND.minutes} minutes. Every number in the game is on these cards.</p>${cardsOf('battery', 'drone', 'base', 'barracks', 'depot', 'emplacement')}`
    if (ctx.ui.help === 'keys') return `${tabs}<dl class="keys">${KEYS.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>`
    const vol = [['effects', 'Effects'], ['voices', 'Voices'], ['ambience', 'Ambience']]
      .map(([k, t]) => `<label class="vol"><span>${t}</span><input type="range" min="0" max="100" step="1" data-level="${k}" value="${Math.round(s.levels[k] * 100)}" style="--p:${Math.round(s.levels[k] * 100)}%"></label>`).join('')
    return `${tabs}<div class="cols help">
      <div class="col">${vol}
        <div class="row"><button data-act="mute" aria-pressed="${s.muted}">${s.muted ? 'SOUND OFF' : 'SOUND ON'}</button><button data-act="autopause" aria-pressed="${s.autopause}">AUTO-PAUSE ${s.autopause ? 'ON' : 'OFF'}</button></div>
        <span class="k small">Auto-pause stops the clock when you lose a structure or a segment is pushed back.</span>
        <div class="row">${['auto', 'low', 'medium', 'high'].map(q => `<button data-act="quality" data-v="${q}" aria-pressed="${s.quality === q}">${q === 'auto' ? `AUTO${s.qualityNow ? ' · ' + s.qualityNow.toUpperCase() : ''}` : q.toUpperCase()}</button>`).join('')}</div>
        <span class="k small">Picture: shadows, ambient occlusion, tilt-shift, glow and how much decoration. Auto measures this device.</span>
        <div class="row">${FOG.modes.map(m => `<button data-act="fog" data-v="${m}" aria-pressed="${s.fog === m}">FOG · ${m.toUpperCase()}</button>`).join('')}</div>
        <span class="k small">How enemy ground no drone has covered looks: tinted toward the enemy, half dark, or both.</span>
      </div>
      <div class="col">
        <div class="row shellcam"><span class="k">SHELL CAM</span>${['big', 'small', 'off'].map(v => `<button data-act="shellcam" data-v="${v}" aria-pressed="${s.shellCam === v}">${v.toUpperCase()}</button>`).join('')}</div>
        <button class="big" data-act="tutorial">REPLAY THE TUTORIAL</button>
        <button class="big" data-act="restart">RESTART THE MATCH</button>
        <button class="big red" data-act="surrender">${s.surrendering ? 'SURRENDER? TAP AGAIN' : 'SURRENDER'}</button>
      </div>
    </div>`
  }

  const DOSSIER = { fire, intel, front, supply, help }
  return {
    targets, targetRows, current, reportOf,
    /** A dossier's inside, as HTML. Before the match, only Help has anything to say. */
    render(id) {
      if (!ctx.view() && id !== 'help') return '<p class="k">The match hasn\'t started. Lay out your sector, then START.</p>'
      return DOSSIER[id]()
    },
    assets, unit, spot,
    /** Where SHOW ON MAP flies for a key ("side:id"): an asset of yours or a target; { key, kind, x, z } in map metres, or null. */
    find(key) {
      const v = ctx.view()
      if (!v) return null
      const mine = assets().find(a => a.key === key)
      if (mine) return { key, kind: key.split(':')[1].split('-')[0], x: mine.x, z: mine.z }
      const t = v.targets.find(t => t.key === key)
      return t ? { key, kind: t.kind, x: t.x, z: t.z } : null
    },
  }
}
