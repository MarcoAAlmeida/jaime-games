// The cast's lines, from one plain-text script file per nation
// (script/qasr.txt, script/dunes.txt): see the top of either file for the
// format. Pure, so scripts/check.mjs reads the same files the game does.

export const ROLES = ['fire-control', 'intel', 'drill', 'quartermaster', 'barracks', 'commander']
export const EXPRESSIONS = ['neutral', 'talking', 'pleased', 'alarmed', 'grim']
export const ROLE_TITLE = {
  'fire-control': 'Fire control', intel: 'Intelligence', drill: 'Drill instructor',
  quartermaster: 'Quartermaster', barracks: 'Barracks sergeant', commander: 'Commander',
}

/** Every event the game raises, and the values it fills in. Each script has lines for all of them. */
export const EVENTS = {
  'aim.first': ['wind'], 'aim.start': ['round', 'wind'], 'aim.target': ['target', 'distance'],
  'aim.fire': ['target'], 'aim.hold': [], 'aim.timeout': [], 'aim.pushed': ['segment', 'pct'],
  'report.hit': ['target', 'what'], 'report.close': ['target', 'miss'], 'report.miss': ['target', 'miss'], 'report.held': [],
  'report.found': ['what'], 'report.lost': ['what'], 'report.incoming': ['distance', 'near'],
  'report.depotLost': ['segment'], 'report.barracksLost': ['segment', 'left'], 'report.enemyBarracksLost': ['segment'],
  'report.pushed': ['segments'], 'report.collapsed': ['segment'], 'report.enemyCollapsed': ['segment'],
  'end.won': ['reason'], 'end.lost': ['reason'], 'end.draw': ['reason'], 'end.stalemate': ['reason'],
  'explain.battery': [], 'explain.barracks': [], 'explain.depot': [],
  'tutorial.start': [], 'tutorial.pan.phone': [], 'tutorial.pan.mouse': [], 'tutorial.zoom.phone': [], 'tutorial.zoom.mouse': [],
  'tutorial.turn.phone': [], 'tutorial.turn.mouse': [], 'tutorial.tilt.phone': [], 'tutorial.tilt.mouse': [],
  'tutorial.compass': [], 'tutorial.centre': [], 'tutorial.chips': [], 'tutorial.map': [], 'tutorial.good': [], 'tutorial.end': [], 'tutorial.front': [],
}

/** text → { cast: { role: name }, events: { event: [take: [{ role, expression, text }]] } }; throws on a line it can't read. */
export function parseScript(text, file = 'script') {
  const out = { cast: {}, events: {} }
  let event = null, take = null, last = null
  text.split(/\r?\n/).forEach((raw, i) => {
    const where = `${file}, line ${i + 1}`
    if (/^\s*#/.test(raw)) return // a comment
    if (!raw.trim()) { take = null; last = null; return } // a blank line ends a take
    if (/^\s/.test(raw)) { // indented: the line above goes on
      if (!last) throw new Error(`${where}: an indented line, but no line above it to go on`)
      last.text += ' ' + raw.trim(); return
    }
    let m = raw.match(/^==\s*([\w.-]+)\s*$/)
    if (m) { event = m[1]; take = null; last = null; if (event !== 'cast') out.events[event] ||= []; return }
    if (!event) throw new Error(`${where}: a line before any "== event"`)
    m = raw.match(/^([\w-]+)(?:\s*\(([\w-]+)\))?\s*:\s*(.*)$/)
    if (!m) throw new Error(`${where}: expected "role: text" or "role (expression): text"`)
    const [, role, expression, said] = m
    if (!ROLES.includes(role)) throw new Error(`${where}: "${role}" isn't a role (${ROLES.join(', ')})`)
    if (event === 'cast') { out.cast[role] = said.trim(); return }
    if (expression && !EXPRESSIONS.includes(expression)) throw new Error(`${where}: "${expression}" isn't an expression (${EXPRESSIONS.join(', ')})`)
    if (!take) { take = []; out.events[event].push(take) }
    last = { role, expression: expression || 'neutral', text: said.trim() }
    take.push(last)
  })
  return out
}

/** "{distance} m" with values filled in; an unknown {name} is left showing, so it gets noticed. */
export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all)

/** What is wrong with a parsed script: events missing, roles without a name, values an event doesn't have. */
export function problems(script, file = 'script') {
  const out = []
  for (const role of ROLES) if (!script.cast[role]) out.push(`${file}: no name for ${role} under "== cast"`)
  for (const [event, values] of Object.entries(EVENTS)) {
    const takes = script.events[event]
    if (!takes?.length) { out.push(`${file}: no lines for ${event}`); continue }
    for (const take of takes) for (const l of take) for (const [, k] of l.text.matchAll(/\{(\w+)\}/g)) {
      if (!values.includes(k)) out.push(`${file}: ${event} has {${k}}, but it gives only ${values.map(v => `{${v}}`).join(' ') || 'no values'}`)
    }
  }
  for (const event of Object.keys(script.events)) if (!EVENTS[event]) out.push(`${file}: "${event}" isn't an event the game raises`)
  return out
}
