// The advisors: your staff, one per domain (see "Advisors are the interface"
// in the concept). Each is a chip in the column at the left, with their
// portrait and the number of unread events routed to them; tapping it opens
// their dossier (src/dossiers.js). No Babylon and no DOM: the screen draws
// the chips, this says who gets what.
export const ADVISORS = [
  { id: 'fire', tag: 'FIRE', role: 'fire-control', title: 'FIRE CONTROL' },
  { id: 'intel', tag: 'INTEL', role: 'intel', title: 'INTELLIGENCE' },
  { id: 'front', tag: 'FRONT', role: 'barracks', title: 'THE FRONT' },
  { id: 'supply', tag: 'SUPPLY', role: 'quartermaster', title: 'LOGISTICS' },
  { id: 'help', tag: 'HELP', role: 'drill', title: 'HELP' },
]

/**
 * Where each kind of event goes, for side `me`: [advisor id, bad news?], or
 * null for one no advisor counts. The one table: a new kind of event gets
 * its line here. Bad news turns the chip's number red.
 */
export const ROUTE = {
  launch: () => null, // every round has one; the impact says more
  'no-shot': () => ['fire', false],
  impact: (e, me) => e.side === me ? ['fire', false] : ['intel', false],
  hit: (e, me) => e.side === me ? ['fire', false] : e.touched.kind === 'emplacement' ? ['front', true] : ['intel', true],
  lost: (e, me) => e.touched.side !== me ? ['intel', false]
    : [{ barracks: 'front', depot: 'supply', battery: 'fire' }[e.touched.kind] || 'intel', true],
  detected: () => ['intel', false],
  sighted: () => ['intel', false],
  uncovered: () => null, // every round a drone flies: the map shows it
  'drone-launched': () => ['intel', false],
  'drone-assigned': () => null, // your own order
  'drone-recalled': () => null,
  'drone-hit': (e, me) => ['intel', e.touched.side === me],
  'drone-lost': (e, me) => ['intel', e.touched.side === me],
  'base-destroyed': (e, me) => ['intel', e.touched.side === me],
  'base-reappeared': () => ['intel', false],
  pushed: (e, me) => ['front', e.touched.side === me],
  collapsing: (e, me) => ['front', e.touched.side === me],
  collapsed: (e, me) => ['front', e.touched.side === me],
  moved: () => ['supply', false],
  outcome: (e, me) => ['intel', e.winner !== me],
}
export const routeOf = (e, me) => ROUTE[e.type]?.(e, me) || null

/** The unread count per advisor: events past each one's cursor (`read`: { id: last seq read }). */
export function unread(events, me, read) {
  const out = Object.fromEntries(ADVISORS.map(a => [a.id, { count: 0, bad: false, last: -1 }]))
  for (const e of events) {
    const r = routeOf(e, me)
    if (!r) continue
    const u = out[r[0]]
    u.last = e.seq
    if (e.seq > (read[r[0]] ?? -1)) { u.count++; u.bad ||= r[1] }
  }
  return out
}
