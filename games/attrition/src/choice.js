// What the player picked on the splash: the sandbox, or a match and its
// difficulty. Kept for the tab (sessionStorage), not in the address, so a
// reload shows the splash again while SAME MAP and NEW MAP go straight on.
const CHOICE = 'attrition.choice', SKIP = 'attrition.skip'
const read = () => { try { return JSON.parse(sessionStorage.getItem(CHOICE)) } catch { return null } }

/** The pick to start with, if the splash is to be skipped: from ?play= (this once), or carried by SAME MAP / NEW MAP. */
export function startChoice(params) {
  let c = null
  if (['sandbox', 'match'].includes(params.get('play'))) c = { mode: params.get('play'), ai: params.get('ai') }
  else if (sessionStorage.getItem(SKIP)) c = read()
  sessionStorage.removeItem(SKIP)
  if (c) setChoice(c)
  return c
}
export function setChoice(c) { sessionStorage.setItem(CHOICE, JSON.stringify({ mode: c.mode, ai: c.ai || null })) }
/** The pick in force: { mode: 'sandbox' | 'match', ai }; the sandbox if none. */
export const choice = () => read() || { mode: 'sandbox', ai: null }
/** Before going to another map: start it with the same pick, past the splash. */
export function keepChoice() { sessionStorage.setItem(SKIP, '1') }
