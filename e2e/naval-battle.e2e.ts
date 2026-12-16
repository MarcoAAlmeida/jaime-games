import { type Browser, expect, type Page } from '@playwright/test'
import type { NavalView } from '../shared/naval-battle'
import type { MatchState } from '../shared/rooms'
import { DESKTOP, expectFits, listen, type Person, person, PHONE, playerId, readQR, sendRaw, SMALL_PHONE, test } from './helpers'

const PARTY = 'naval-battle-room'
const LENGTH: Record<string, number> = { battleship: 4, submarine: 3, cruiser: 3, patrol: 2 }
const status = (p: Page) => p.getByTestId('status')
const news = (p: Page) => p.getByTestId('news')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const square = (p: Page, cell: number) => p.getByTestId('enemy-sea').getByRole('button', { name: new RegExp(`^${'ABCDEFGH'[Math.floor(cell / 8)]}${cell % 8 + 1}:`) })
const ship = (p: Page, kind: string) => p.locator(`[data-ship^="${kind}"]`)

/** squares of a ship on the setup board */
async function squares(p: Page, kind: string): Promise<number[]> {
  const [, at, dir] = (await ship(p, kind).getAttribute('data-ship'))!.split(' ') as [string, string, string]
  const [x, y] = at.split(',').map(Number) as [number, number]
  return Array.from({ length: LENGTH[kind]! }, (_, i) => dir === 'v' ? (y + i) * 8 + x : y * 8 + x + i)
}
const fleet = async (p: Page) => Object.fromEntries(await Promise.all(Object.keys(LENGTH).map(async k => [k, await squares(p, k)] as const))) as Record<string, number[]>

const shoot = async (p: Page, cell: number) => {
  await expect(status(p)).toHaveText('Your turn')
  await square(p, cell).click()
  await button(p, 'Fire').click()
  await expect(square(p, cell).or(p.getByTestId('enemy-sea').locator('.shot').first()).first()).toBeVisible()
}
const states = (who: Person) => who.received.filter(r => r.startsWith('{"type":"state"')).map(r => JSON.parse(r) as MatchState<NavalView>)

async function start(browser: Browser, phone = PHONE) {
  const a = await person(browser, DESKTOP)
  const b = await person(browser, phone)
  await a.page.goto('/naval-battle', { waitUntil: 'networkidle' })
  await button(a.page, 'Start a match').click()
  await expect(a.page.getByTestId('share')).toBeVisible()
  await b.page.goto(a.page.url())
  await expect(a.page.getByTestId('share')).toBeHidden()
  await expect(status(b.page)).toHaveText('Place your ships')
  return { a, b }
}

/** No state this person received, in any round still running, shows an unsunk ship of `seat`. */
function expectSecret(who: Person, seat: 0 | 1) {
  const running = states(who).filter(s => s.game.phase !== 'over')
  expect(running.length).toBeGreaterThan(0)
  for (const s of running) expect(s.game.seas[seat].ships.filter(x => !x.sunk)).toEqual([])
}

test('a whole match: placing, firing, secrets, coming back, the next round', async ({ browser }) => {
  const { a, b } = await start(browser)
  const x = a.page
  const w = await person(browser, { viewport: { width: 1000, height: 600 } })
  await w.page.goto(x.url())
  await expect(status(w.page)).toHaveText('Placing ships')

  await expectFits(b.page)
  const mine = await fleet(x)
  const theirs = await fleet(b.page)
  await button(b.page, 'Ready').tap()
  await expect(news(x)).toHaveText('They\'re ready!')
  await expect(status(b.page)).toHaveText('They\'re placing ships')
  await expect(ship(b.page, 'patrol')).toBeDisabled()
  await button(x, 'Ready').click()
  await expect(status(x)).toHaveText('Your turn')
  await expect(status(b.page)).toHaveText('Their turn')
  await expect(status(w.page)).toHaveText('Player 1\'s turn')

  // aiming doesn't fire, and the second aim counts
  const target = theirs.patrol!
  const water = Array.from({ length: 64 }, (_, i) => i).filter(i => !Object.values(theirs).flat().includes(i))
  await square(x, water[0]!).click()
  await square(x, target[0]!).click()
  await expect(square(x, water[0]!)).toHaveAttribute('aria-pressed', 'false')
  await x.waitForTimeout(300)
  expect(states(a).at(-1)!.game.seas[1].shots).toEqual([])
  await button(x, 'Fire').click()
  await expect(news(x)).toHaveText('Hit! Shoot again.')
  await expect(news(b.page)).toHaveText('They hit your ship.')
  await shoot(x, target[1]!)
  await expect(news(x)).toHaveText('You sank their patrol boat!')
  await expect(news(w.page)).toHaveText('Player 1 sank a patrol boat.')
  await expect(status(x)).toHaveText('Your turn')
  await shoot(x, water[0]!)
  await expect(status(x)).toHaveText('Their turn')
  await expect(news(b.page)).toHaveText('They missed.')
  await expectFits(b.page)
  const width = (await square(b.page, 0).boundingBox())!.width
  expect(width).toBeGreaterThanOrEqual(36)

  // the phone fires, then goes away and comes back
  await square(b.page, mine.battleship![0]!).tap()
  await button(b.page, 'Fire').tap()
  await expect(news(b.page)).toHaveText('Hit! Shoot again.')
  await b.page.close()
  await expect(x.getByTestId('away')).toBeVisible()
  const back = await b.page.context().newPage()
  listen(back, b.received)
  await back.goto(x.url())
  await expect(status(back)).toHaveText('Your turn')
  await expect(back.getByTestId('own-sea').locator('.shot')).toHaveCount(3)
  await expect(back.getByTestId('own-sea').locator('img')).toHaveCount(4)
  await expect(back.getByTestId('enemy-sea').locator('.shot')).toHaveCount(1)
  const water1 = Array.from({ length: 64 }, (_, i) => i).find(i => !Object.values(mine).flat().includes(i))!
  await shoot(back, water1)

  // finish it
  for (const cell of [...theirs.battleship!, ...theirs.submarine!, ...theirs.cruiser!]) await shoot(x, cell)
  await expect(status(x)).toHaveText('You won!')
  await expect(status(back)).toHaveText('You lost')
  await expect(status(w.page)).toHaveText('Player 1 won!')
  await expectFits(back)
  await expect(back.getByTestId('enemy-sea').locator('img')).toHaveCount(4) // both fleets shown now
  for (const s of [0, 1]) await expect(w.page.getByTestId(`sea-${s}`).locator('img')).toHaveCount(4)

  expectSecret(a, 1)
  expectSecret(b, 0)
  expectSecret(w, 0)
  expectSecret(w, 1)

  // the next round: place again, the other one starts, the score stays
  await button(back, 'Play again').tap()
  await expect(status(x)).toHaveText('Place your ships')
  await button(x, 'Ready').click()
  await button(back, 'Ready').tap()
  await expect(status(back)).toHaveText('Your turn')
  await expect(x.getByTestId('players')).toContainText('1')
  expect(states(a).at(-1)!.game.score).toEqual([1, 0])
})

test('placing: shuffle, drag, turn, keyboard, and ready while alone', async ({ browser }) => {
  const x = (await person(browser, DESKTOP)).page
  await x.goto(`/naval-battle/place${Date.now()}`)
  await expect(x.getByTestId('share')).toBeVisible()
  await x.waitForTimeout(500)
  expect(await readQR(x)).toBe(x.url())
  await button(x, 'Close').click()

  const layout = () => x.locator('[data-ship]').evaluateAll(l => l.map(e => e.getAttribute('data-ship')).join('|'))
  const first = await layout()
  await button(x, 'Shuffle').click()
  expect(await layout()).not.toBe(first)

  // clear the way: shuffle until the patrol boat can go to a corner
  const board = (await x.getByTestId('setup').boundingBox())!
  const unit = board.width / 8
  const dragTo = async (kind: string, col: number, row: number) => {
    const from = (await ship(x, kind).boundingBox())!
    await x.mouse.move(from.x + unit / 2, from.y + unit / 2)
    await x.mouse.down()
    await x.mouse.move(board.x + (col + 0.5) * unit, board.y + (row + 0.5) * unit, { steps: 6 })
    await x.mouse.up()
  }
  const free = async (cells: number[], except: string) => {
    const f = await fleet(x)
    return !Object.entries(f).some(([k, c]) => k !== except && c.some(i => cells.includes(i)))
  }
  while (!(await free([0, 1, 8, 9], 'patrol'))) await button(x, 'Shuffle').click()
  await dragTo('patrol', 0, 0)
  expect((await squares(x, 'patrol'))[0]).toBe(0)
  const before = await squares(x, 'patrol')
  await ship(x, 'patrol').click()
  expect(await squares(x, 'patrol')).not.toEqual(before)

  // off the board: back where it was
  const kept = await layout()
  await dragTo('battleship', 12, 3)
  await x.waitForTimeout(400)
  expect(await layout()).toBe(kept)

  // onto another ship: also refused
  const [target] = await squares(x, 'cruiser')
  await dragTo('patrol', target! % 8, Math.floor(target! / 8))
  expect(await layout()).toBe(kept)

  // arrows move it, but not off the board
  for (let i = 0; i < 3; i++) await ship(x, 'patrol').press('ArrowUp')
  expect((await squares(x, 'patrol'))[0]).toBeLessThan(8)
  const across = await squares(x, 'patrol')
  await ship(x, 'patrol').press('Enter')
  expect(await squares(x, 'patrol')).not.toEqual(across)
  const final = await layout()

  await button(x, 'Ready').click()
  await expect(status(x)).toHaveText('Waiting for another player')
  await x.reload()
  await expect.poll(layout).toBe(final) // the confirmed fleet comes back
})

test('a finger can drag and turn ships', async ({ browser }) => {
  const { b } = await start(browser)
  const p = b.page
  await button(p, 'Shuffle').tap() // the first finger lift goes full screen
  await expect.poll(() => p.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await p.waitForTimeout(500)
  const board = (await p.getByTestId('setup').boundingBox())!
  const unit = board.width / 8
  const cdp = await p.context().newCDPSession(p)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  for (;;) {
    const f = await fleet(p)
    if (!Object.entries(f).some(([k, c]) => k !== 'patrol' && c.some(i => [0, 1, 8, 9].includes(i))) && f.patrol![0] !== 0) break
    await button(p, 'Shuffle').tap()
  }
  const from = (await ship(p, 'patrol').boundingBox())!
  await touch('touchStart', from.x + unit / 2, from.y + unit / 2)
  for (let i = 1; i <= 6; i++) await touch('touchMove', from.x + unit / 2 + (board.x - from.x) * i / 6, from.y + unit / 2 + (board.y - from.y) * i / 6)
  await touch('touchEnd')
  await expect.poll(async () => (await squares(p, 'patrol'))[0]).toBe(0)
  const before = await squares(p, 'patrol')
  await ship(p, 'patrol').tap()
  await expect.poll(() => squares(p, 'patrol')).not.toEqual(before)
})

test('nobody can cheat', async ({ browser }) => {
  const { a, b } = await start(browser, DESKTOP)
  const w = await person(browser, SMALL_PHONE)
  await w.page.goto(a.page.url())
  await expect(status(w.page)).toHaveText('Placing ships')
  const bad = [
    [], 'x', null,
    ['battleship', 'submarine', 'cruiser', 'patrol'].map(kind => ({ kind, x: 0, y: 0, vertical: false })),
    ['battleship', 'submarine', 'cruiser', 'patrol'].map((kind, y) => ({ kind, x: 6, y, vertical: false }))
  ]
  await sendRaw(b.page, PARTY, [...bad.map(fleet => JSON.stringify({ type: 'ready', fleet })), '{"type":"fire","cell":0}'])
  expect(states(a).at(-1)!.game.ready).toEqual([false, false])

  await button(a.page, 'Ready').click()
  await button(b.page, 'Ready').click()
  await expect(status(a.page)).toHaveText('Your turn')
  await expectFits(w.page)
  await sendRaw(b.page, PARTY, ['{"type":"fire","cell":0}', '{"type":"again"}'])
  await sendRaw(w.page, PARTY, ['{"type":"fire","cell":0}', '{"type":"again"}'])
  await sendRaw(a.page, PARTY, ['{"type":"fire","cell":64}', '{"type":"fire","cell":"1"}', '{"type":"fire"}', 'junk'])
  const last = states(a).at(-1)!.game
  expect(last).toMatchObject({ phase: 'battle', turn: 0, last: null })

  const all = [a, b, w].flatMap(p => p.received).join('\n')
  for (const p of [a, b, w]) expect(all).not.toContain(await playerId(p.page))
})

test('sound: plays for live shots only, and mute is remembered', async ({ browser }) => {
  const { a, b } = await start(browser, DESKTOP)
  const x = a.page
  await x.reload() // count every sound from a fresh page
  await x.addInitScript(() => {
    const w = window as unknown as { sounds: number }
    w.sounds = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) { w.sounds++; return start.apply(this, args) }
  })
  await x.reload()
  const played = () => x.evaluate(() => (window as unknown as { sounds: number }).sounds)
  await button(b.page, 'Ready').click()
  await expect(news(x)).toHaveText('They\'re ready!')
  expect(await played()).toBe(0) // nothing tapped yet
  await button(x, 'Ready').click()
  await expect(status(x)).toHaveText('Your turn')
  await x.waitForTimeout(1500) // sounds load after the first tap
  const before = await played()
  await shoot(x, 0)
  await expect.poll(played).toBe(before + 2) // the shot, then what it hit

  await button(x, 'Mute').click()
  const cell = (await status(x).innerText()) === 'Your turn' ? x : b.page
  await shoot(cell, 9)
  await x.waitForTimeout(500)
  expect(await played()).toBe(before + 2)
  await x.reload()
  await expect(button(x, 'Turn sound on')).toBeVisible()
  await button(x, 'Turn sound on').click()
  await x.waitForTimeout(1500)
  expect(await played()).toBe(0) // earlier shots stay silent
})

test('on a slow connection, the next aim survives the last shot\'s answer', async ({ browser }) => {
  const { a, b } = await start(browser, DESKTOP)
  const x = a.page
  await x.routeWebSocket(/parties/, (ws) => {
    const server = ws.connectToServer()
    server.onMessage(m => setTimeout(() => ws.send(m), 700))
  })
  await x.reload()
  const theirs = (await fleet(b.page)).battleship!
  await button(b.page, 'Ready').click()
  await expect(news(x)).toHaveText('They\'re ready!')
  await button(x, 'Ready').click()
  await expect(status(x)).toHaveText('Your turn')
  await square(x, theirs[0]!).click()
  await button(x, 'Fire').click()
  await square(x, theirs[1]!).click()
  await expect(button(x, 'Fire')).toBeDisabled() // one shot at a time
  await expect(news(x)).toHaveText('Hit! Shoot again.')
  await expect(square(x, theirs[1]!)).toHaveAttribute('aria-pressed', 'true')
  await button(x, 'Fire').click()
  await expect(x.getByTestId('enemy-sea').locator('.shot')).toHaveCount(2)
})

test('a player\'s screens fit the smallest phone', async ({ browser }) => {
  const { a, b } = await start(browser, SMALL_PHONE)
  const p = b.page
  await expectFits(p)
  await p.screenshot({ path: test.info().outputPath('placing.png') })
  await button(a.page, 'Ready').click()
  await button(p, 'Ready').tap()
  await expect(status(p)).toHaveText('Their turn')
  await expectFits(p)
  await p.screenshot({ path: test.info().outputPath('battle.png') })
})
