import { type Browser, type BrowserContextOptions, expect, type Page } from '@playwright/test'
import { MAP, touching, way } from '../shared/dots-chase'
import { DESKTOP, expectFits, listen, person, PHONE, playerId, sendRaw, SMALL_PHONE, test } from './helpers'

const PARTY = 'dots-chase-room'
interface Game { phase: string, run: number, view: { places: [{ x: number, y: number }, { x: number, y: number }] }, stats: { delay: number, worst: number, corrections: number, biggest: number, behind: number, gaps: number } }
const places = (p: Page) => p.evaluate(() => (globalThis as unknown as { __game: Game }).__game.view.places)
const stats = (p: Page) => p.evaluate(() => ({ ...(globalThis as unknown as { __game: Game }).__game.stats }))
const status = (p: Page) => p.getByTestId('status')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

/** A slower, uneven network: each way takes `delay` ms plus up to `jitter`, in order. */
async function slow(page: Page, delay: number, jitter: number) {
  await page.routeWebSocket(/parties/, (ws) => {
    const server = ws.connectToServer()
    const later = (send: (m: string | Buffer) => void) => {
      const waiting: (string | Buffer)[] = []
      return (m: string | Buffer) => {
        // whichever timer fires first sends the oldest: a real connection never swaps messages
        waiting.push(m)
        setTimeout(() => send(waiting.shift()!), delay + Math.random() * jitter)
      }
    }
    ws.onMessage(later(m => server.send(m)))
    server.onMessage(later(m => ws.send(m)))
  })
}

const playing = (p: Page) => expect.poll(() => p.evaluate(() => (globalThis as unknown as { __game: Game }).__game.phase), { intervals: [50] }).toBe('play')

async function start(browser: Browser, second: BrowserContextOptions = DESKTOP, delay = 0, jitter = 0) {
  const a = await person(browser, DESKTOP)
  const b = await person(browser, second)
  if (delay) for (const p of [a, b]) await slow(p.page, delay, jitter)
  const url = `/dots-chase/test${Date.now()}${Math.floor(Math.random() * 1000)}`
  await a.page.goto(url)
  await expect(a.page.getByTestId('share')).toBeVisible()
  await b.page.goto(url)
  await expect(status(a.page)).toHaveText('You\'re the square. Touch the circle!')
  await expect(status(b.page)).toHaveText('You\'re the circle. Run!')
  await expect(a.page.getByTestId('share')).toBeHidden()
  await playing(a.page)
  await playing(b.page)
  return { a, b, url }
}

/** Drives this player's shape to the other one, hopping all the way. */
async function chase(p: Page, me: 0 | 1) {
  const over = () => p.evaluate(() => (globalThis as unknown as { __game: Game }).__game.phase === 'over')
  let held = ''
  while (!(await over())) {
    const at = await places(p)
    const key = way(at[me].x, at[me ? 0 : 1].x) > 0 ? 'ArrowRight' : 'ArrowLeft'
    if (key !== held) {
      if (held) await p.keyboard.up(held)
      await p.keyboard.down(key)
      held = key
    }
    await p.keyboard.down('Space')
    await p.waitForTimeout(120)
    await p.keyboard.up('Space')
    await p.waitForTimeout(60)
  }
  await p.keyboard.up(held)
}

for (const [delay, jitter] of [[0, 0], [50, 20], [100, 40]] as const) {
  test(`${delay * 2} ms there and back: moves at once, agrees with the room, looks smooth`, async ({ browser }) => {
    const { a, b } = await start(browser, DESKTOP, delay, jitter)
    const x = a.page
    // how many frames until my own shape reacts
    await x.evaluate(() => {
      const w = globalThis as unknown as { reacted: Promise<number> }
      w.reacted = new Promise<number>((resolve) => {
      const g = (globalThis as unknown as { __game: Game }).__game
      const from = g.view.places[0].x
      addEventListener('keydown', () => {
        let n = 0
        const look = () => g.view.places[0].x !== from ? resolve(n) : (n++, requestAnimationFrame(look))
        requestAnimationFrame(look)
      }, { once: true })
      })
    })
    await x.keyboard.down('ArrowLeft')
    expect(await x.evaluate(() => (globalThis as unknown as { reacted: Promise<number> }).reacted)).toBeLessThanOrEqual(4)

    // meanwhile, the other screen: the furthest it moves between two frames, and the longest wait
    const seen = b.page.evaluate(() => new Promise<{ x: number, t: number }[]>((resolve) => {
      const g = (globalThis as unknown as { __game: Game }).__game
      const all: { x: number, t: number }[] = []
      const look = (t: number) => {
        all.push({ x: g.view.places[0].x, t })
        if (all.length < 180) requestAnimationFrame(look)
        else resolve(all)
      }
      requestAnimationFrame(look)
    }))
    for (let i = 0; i < 5; i++) {
      await x.keyboard.down('Space')
      await x.waitForTimeout(350)
      await x.keyboard.up('Space')
      await x.waitForTimeout(250)
    }
    const speeds = (await seen).slice(1).map((s, i, all) => {
      const before = i ? all[i - 1]! : s
      return i ? Math.abs(way(before.x, s.x)) / Math.max(1, s.t - before.t) * 1000 : 0
    })
    expect(Math.max(...speeds)).toBeLessThan(260 * 1.6) // it runs at 260 px a second
    await x.keyboard.up('ArrowLeft')
    await x.waitForTimeout(1000 + delay * 2)

    const s = await stats(x)
    console.log(`  added ${delay * 2} ms:`, JSON.stringify(s), 'other:', JSON.stringify(await stats(b.page)))
    expect(s.corrections).toBe(0)
    expect(s.delay).toBeGreaterThanOrEqual(delay * 2)
    // both screens end up with the square in the same place
    const [mine, theirs] = [(await places(x))[0], (await places(b.page))[0]]
    expect(Math.abs(way(mine.x, theirs.x))).toBeLessThan(1)
    expect(mine.y).toBe(theirs.y)
  })
}

test('two thumbs on a phone: run and jump together, slide, let go', async ({ browser }) => {
  const { b } = await start(browser, PHONE)
  const p = b.page
  await p.touchscreen.tap(330, 100) // the first finger lift goes full screen
  await p.waitForTimeout(700)
  const center = async (id: string, part: number) => {
    const r = (await p.getByTestId(id).boundingBox())!
    return { x: r.x + r.width * part, y: r.y + r.height * 0.8 }
  }
  const cdp = await p.context().newCDPSession(p)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number, y: number, id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = { ...await center('walk', 0.25), id: 1 }
  const right = { ...await center('walk', 0.75), id: 1 }
  const jump = { ...await center('jump', 0.5), id: 2 }

  await p.getByTestId('jump').evaluate(e => e.addEventListener('pointerdown', (d) => { (globalThis as unknown as { finger: number }).finger = (d as PointerEvent).pointerId }))

  const from = (await places(p))[1]
  await touch('touchStart', [right])
  await p.waitForTimeout(200)
  await touch('touchStart', [right, jump])
  await p.waitForTimeout(200)
  const mid = (await places(p))[1]
  expect(way(from.x, mid.x)).toBeGreaterThan(40)
  expect(mid.y).toBeLessThan(MAP.floor - 30)
  const on = (pad: string) => p.getByTestId(pad).locator('.on')
  await expect(on('jump')).toHaveCount(1)
  // jump let go, still running. The test tool can only lift all fingers, so this lift is made by hand
  await p.evaluate(() => document.querySelector('[data-testid=jump]')!.dispatchEvent(new PointerEvent('pointerup', { pointerId: (globalThis as unknown as { finger: number }).finger })))
  await expect(on('jump')).toHaveCount(0)
  await expect(on('walk')).toHaveCount(1)
  await p.waitForTimeout(400)
  const later = (await places(p))[1]
  expect(way(mid.x, later.x)).toBeGreaterThan(40)
  await touch('touchMove', [left]) // the thumb slides to the other side
  await p.waitForTimeout(500)
  expect(way(later.x, (await places(p))[1].x)).toBeLessThan(-20)
  await touch('touchEnd', [])
  await p.waitForTimeout(400)
  const stopped = (await places(p))[1].x
  await p.waitForTimeout(200)
  expect((await places(p))[1].x).toBe(stopped)
})

test('nobody can cheat, and player ids stay secret', async ({ browser }) => {
  const { a, b, url } = await start(browser)
  const w = await person(browser, DESKTOP)
  await w.page.goto(url)
  await expect(w.page.getByTestId('players')).toBeVisible()
  await w.page.waitForTimeout(300)
  const [square, circle] = await places(w.page)

  const run = await w.page.evaluate(() => (globalThis as unknown as { __game: Game }).__game.run)
  await sendRaw(w.page, PARTY, [`{"type":"input","run":${run},"n":999,"keys":[2,2,2,2,2,2]}`, '{"type":"next"}'])
  const second = JSON.stringify({ type: 'input', run, n: 60, keys: Array(60).fill(1) })
  await sendRaw(a.page, PARTY, [
    '{"type":"move","seat":0,"n":1,"body":{"x":2000,"y":0}}', '{"type":"input","n":1,"keys":[9]}', '{"type":"input"}', '{"type":"next"}', '{"type":"replay","trails":[[],[]]}', 'junk',
    JSON.stringify({ type: 'input', run: run - 1, n: 60, keys: Array(60).fill(1) }),
    ...Array(20).fill(second) // twenty seconds of running, at once
  ])
  await a.page.waitForTimeout(500)
  const [now, other] = await places(w.page)
  expect(Math.abs(way(square.x, now.x))).toBeLessThan(260 * 6) // at most what time allowed
  expect(other.x).toBe(circle.x)

  const all = [a, b, w].flatMap(p => p.received).join('\n')
  for (const p of [a, b, w]) expect(all).not.toContain(await playerId(p.page))
})

test('rounds: a catch with its photo finish, swapped roles, a pause, and time running out', async ({ browser }) => {
  test.setTimeout(180_000)
  const { a, b, url } = await start(browser)
  const w = await person(browser, SMALL_PHONE)
  await w.page.goto(url)
  await expect(w.page.getByTestId('players')).toBeVisible()
  const score = (p: Page) => p.getByTestId('score').allInnerTexts()

  await chase(a.page, 0)
  for (const p of [a, b, w]) await expect(status(p.page)).toHaveText('Photo finish')
  await expect(a.page.getByTestId('score')).toHaveCount(0) // nothing gives the result away
  await a.page.waitForTimeout(4700)
  await a.page.screenshot({ path: test.info().outputPath('photo.png') })
  await expect(status(a.page)).toHaveText('You caught them!')
  await expect(status(b.page)).toHaveText('Caught!')
  await expect(status(w.page)).toHaveText('The square caught the circle')
  expect(await score(a.page)).toEqual(['1', '0'])
  expect(await score(b.page)).toEqual(['0', '1'])
  await a.page.screenshot({ path: test.info().outputPath('over.png') })
  await expectFits(w.page)

  // everyone was sent the same replay, and it ends in a touch
  const replays = [a, b, w].map(p => p.received.filter(r => r.startsWith('{"type":"replay"')))
  expect(replays.map(r => r.length)).toEqual([1, 1, 1])
  expect(new Set(replays.flat()).size).toBe(1)
  const { trails } = JSON.parse(replays[0]![0]!) as { trails: [[number, number, number][], [number, number, number][]] }
  const [, sx, sy] = trails[0].at(-1)!
  const [, cx, cy] = trails[1].at(-1)!
  expect(touching({ x: sx, y: sy }, { x: cx, y: cy + 0.2 }) || touching({ x: sx, y: sy }, { x: cx, y: cy })).toBe(true)

  // roles swap
  await button(b.page, 'Next round').click()
  await expect(status(b.page)).toHaveText('You\'re the square. Touch the circle!')
  await expect(status(a.page)).toHaveText('You\'re the circle. Run!')
  await playing(b.page)
  await b.page.keyboard.down('ArrowLeft')
  await b.page.waitForTimeout(800)
  await b.page.keyboard.up('ArrowLeft')
  await b.page.waitForTimeout(500)

  // the phone goes away for longer than it takes the room to fall asleep
  const before = (await places(a.page))[0]
  await b.page.close()
  await expect(status(a.page)).toHaveText('They\'re disconnected. Paused.')
  await a.page.waitForTimeout(13_000)
  const back = await b.page.context().newPage()
  listen(back, b.received)
  await back.goto(url)
  await expect(status(back)).toHaveText('You\'re the square. Touch the circle!')
  await expect.poll(async () => Math.abs(way((await places(back))[0].x, before.x))).toBeLessThan(0.5)
  await playing(back)
  const left = b.received.filter(r => r.startsWith('{"type":"state"')).map(r => JSON.parse(r).game.left as number).at(-1)!
  expect(left).toBeLessThan(44_000)
  expect(left).toBeGreaterThan(36_000) // the pause took no time off

  // nobody moves: time runs out, and there is no replay
  await expect(status(a.page)).toHaveText('You got away!', { timeout: 50_000 })
  await expect(status(back)).toHaveText('They got away')
  expect(await score(a.page)).toEqual(['2', '0'])

  // someone arriving later gets the result, not the replay
  await back.reload()
  await expect(status(back)).toHaveText('They got away')
  const ids = await Promise.all([a.page, back, w.page].map(playerId))
  for (const id of ids) expect([a, b, w].flatMap(p => p.received).join()).not.toContain(id)
})

test('the photo finish can be skipped, and sound can be muted', async ({ browser }) => {
  const { a, b } = await start(browser)
  for (const { page } of [a, b]) {
    await page.evaluate(() => {
      const w = globalThis as unknown as { sounds: number }
      w.sounds = 0
      const play = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) { w.sounds++; return play.apply(this, args) }
    })
  }
  const sounds = (p: Page) => p.evaluate(() => (globalThis as unknown as { sounds: number }).sounds)
  await button(a.page, 'Mute').click()
  await b.page.keyboard.press('ArrowUp') // sound is allowed after the first key or tap
  await b.page.waitForTimeout(700)
  await expect(button(a.page, 'Turn sound on')).toBeVisible()
  await chase(a.page, 0)
  await expect(status(b.page)).toHaveText('Photo finish')
  await b.page.waitForTimeout(500)
  expect(await sounds(b.page)).toBeGreaterThanOrEqual(2) // the touch, and the replay starting
  expect(await sounds(a.page)).toBe(0)
  await button(b.page, 'Next round').click()
  for (const p of [a, b]) await expect(status(p.page)).toHaveText(/You're the/)
  await a.page.reload()
  await expect(button(a.page, 'Turn sound on')).toBeVisible()
})

test('it fits phones, and everyone sees the same width of the map', async ({ browser }) => {
  for (const phone of [PHONE, SMALL_PHONE]) {
    const { a, b } = await start(browser, phone)
    await expectFits(b.page)
    for (const p of [a.page, b.page]) {
      const r = (await p.locator('canvas').boundingBox())!
      expect(r.width / r.height).toBeCloseTo(2, 1)
    }
    await b.page.screenshot({ path: test.info().outputPath(`phone-${phone.viewport!.width}.png`) })
    await chase(a.page, 0)
    await b.page.waitForTimeout(5000)
    await b.page.screenshot({ path: test.info().outputPath(`photo-${phone.viewport!.width}.png`) })
    await expect(status(b.page)).toHaveText('Caught!')
    await expectFits(b.page)
    await b.page.screenshot({ path: test.info().outputPath(`over-${phone.viewport!.width}.png`) })
  }
})
