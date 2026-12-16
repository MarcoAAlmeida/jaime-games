import { type Browser, type BrowserContextOptions, expect, type Page, test } from '@playwright/test'
import { MAP, way } from '../shared/dots-chase'
import { DESKTOP, expectFits, type Person, person, PHONE, playerId, sendRaw, SMALL_PHONE } from './helpers'

const PARTY = 'dots-chase-room'
interface Game { view: { places: [{ x: number, y: number }, { x: number, y: number }] }, stats: { delay: number, worst: number, corrections: number, biggest: number, behind: number, gaps: number } }
const places = (p: Page) => p.evaluate(() => (globalThis as unknown as { __game: Game }).__game.view.places)
const stats = (p: Page) => p.evaluate(() => ({ ...(globalThis as unknown as { __game: Game }).__game.stats }))
const status = (p: Page) => p.getByTestId('status')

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

async function start(browser: Browser, second: BrowserContextOptions = DESKTOP, delay = 0, jitter = 0) {
  const a = await person(browser, DESKTOP)
  const b = await person(browser, second)
  if (delay) for (const p of [a, b]) await slow(p.page, delay, jitter)
  const url = `/dots-chase/test${Date.now()}${Math.floor(Math.random() * 1000)}`
  await a.page.goto(url)
  await expect(a.page.getByTestId('share')).toBeVisible()
  await b.page.goto(url)
  await expect(status(a.page)).toHaveText('You\'re the square')
  await expect(status(b.page)).toHaveText('You\'re the circle')
  await expect(a.page.getByTestId('share')).toBeHidden()
  return { a, b, url }
}

for (const [delay, jitter] of [[0, 0], [50, 20], [100, 40]] as const) {
  test(`${delay * 2} ms there and back: moves at once, agrees with the room, looks smooth`, async ({ browser }) => {
    const { a, b } = await start(browser, DESKTOP, delay, jitter)
    const x = a.page
    await x.waitForTimeout(1000)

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
    await x.keyboard.down('ArrowRight')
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
    expect(Math.max(...speeds)).toBeLessThan(255 * 1.6) // it runs at 255 px a second
    await x.keyboard.up('ArrowRight')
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
  await expect(status(w.page)).toHaveText('Watching')
  const [square, circle] = await places(w.page)

  await sendRaw(w.page, PARTY, ['{"type":"input","n":999,"keys":[2,2,2,2,2,2]}'])
  const second = JSON.stringify({ type: 'input', n: 60, keys: Array(60).fill(2) })
  await sendRaw(a.page, PARTY, [
    '{"type":"move","seat":0,"n":1,"body":{"x":2000,"y":0}}', '{"type":"input","n":1,"keys":[9]}', '{"type":"input"}', 'junk',
    ...Array(20).fill(second) // twenty seconds of running, at once
  ])
  await a.page.waitForTimeout(500)
  const [now, other] = await places(w.page)
  expect(Math.abs(way(square.x, now.x))).toBeLessThan(255 * 2) // at most what time allowed
  expect(other.x).toBe(circle.x)

  const all = [a, b, w].flatMap(p => p.received).join('\n')
  for (const p of [a, b, w]) expect(all).not.toContain(await playerId(p.page))
})

test('someone leaves: everything stops; they return to the same place', async ({ browser }) => {
  const { a, b, url } = await start(browser)
  await b.page.keyboard.down('ArrowRight')
  await b.page.waitForTimeout(600)
  await b.page.keyboard.up('ArrowRight')
  await b.page.waitForTimeout(500)
  const left = (await places(a.page))[1]
  const back: Person = { page: await b.page.context().newPage(), received: [] }
  await b.page.close()
  await expect(status(a.page)).toHaveText('They\'re disconnected')
  const mine = (await places(a.page))[0].x
  await a.page.keyboard.down('ArrowRight')
  await a.page.waitForTimeout(300)
  expect((await places(a.page))[0].x).toBe(mine)
  await a.page.keyboard.up('ArrowRight')

  await back.page.goto(url)
  await expect(status(back.page)).toHaveText('You\'re the circle')
  expect((await places(back.page))[1].x).toBeCloseTo(left.x, 0)
  await back.page.keyboard.down('ArrowLeft')
  await back.page.waitForTimeout(500)
  await back.page.keyboard.up('ArrowLeft')
  await back.page.waitForTimeout(600)
  // the other screen follows them again
  expect(Math.abs(way((await places(a.page))[1].x, (await places(back.page))[1].x))).toBeLessThan(1)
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
    await a.page.screenshot({ path: test.info().outputPath('desktop.png') })
  }
})
