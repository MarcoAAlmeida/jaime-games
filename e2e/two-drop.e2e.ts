import { expect, type Page } from '@playwright/test'
import { expectFits, person, sendRaw, test } from './helpers'

const UPRIGHT = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
const SMALL = { ...UPRIGHT, viewport: { width: 375, height: 553 } }
interface Racer { x: number, y: number, vx: number, vy: number, stun: number, tumble: number }
interface Game { phase: string, me: Racer, racers: [Racer, Racer], shaft: { rows: { y: number, solid: [number, number][] }[] }, stats: { bumps: number, delay: number, biggest: number } }
const game = (p: Page) => p.evaluate(() => {
  const { phase, me, racers, stats } = (globalThis as unknown as { __game: Game }).__game
  return { phase, me: { ...me }, racers, stats: { ...stats } }
})

/** Plays by itself in the page, with the keyboard: heads for the way through, brakes before a floor. */
const autopilot = (p: Page) => p.evaluate(() => {
  const g = (globalThis as unknown as { __game: Game }).__game
  const held = new Set<string>()
  const key = (code: string, on: boolean) => {
    if (held.has(code) === on) return
    if (on) held.add(code)
    else held.delete(code)
    dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }))
  }
  const go = () => {
    requestAnimationFrame(go)
    if (g.phase !== 'play') return ['ArrowLeft', 'ArrowRight', 'Space'].forEach(k => key(k, false))
    const b = g.me
    const row = g.shaft.rows.find(r => r.y >= b.y)
    const edges = [0, ...(row?.solid.flat() ?? []), 420]
    const ways: number[] = []
    for (let i = 0; i < edges.length; i += 2) if (edges[i + 1]! - edges[i]! > 54) ways.push((edges[i]! + edges[i + 1]!) / 2)
    const to = row ? ways.sort((p, q) => Math.abs(p - b.x) - Math.abs(q - b.x))[0]! : b.x
    key('ArrowLeft', to < b.x - 10)
    key('ArrowRight', to > b.x + 10)
    key('Space', !!row && row.solid.some(([p, q]) => b.x + 22 > p && b.x - 22 < q) && row.y - b.y < 110)
  }
  go()
})

test('two phones race to the line, bump, and play another round', async ({ browser }) => {
  test.setTimeout(150_000)
  const a = await person(browser, UPRIGHT)
  const b = await person(browser, SMALL)
  const shot = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
  await a.page.goto('/two-dots-drop', { waitUntil: 'networkidle' })
  await a.page.getByRole('button', { name: 'Start a match' }).click()
  await expect(a.page.getByTestId('share')).toBeVisible()
  await expectFits(a.page)
  await shot(a.page, 'share')
  await b.page.goto(a.page.url())
  await expect(a.page.getByTestId('share')).toBeHidden()
  await expect(a.page.getByTestId('status')).toHaveText('You\'re the square')
  await expect(b.page.getByTestId('status')).toHaveText('You\'re the circle')
  await expectFits(b.page)
  for (const p of [a, b]) await expect.poll(async () => (await game(p.page)).phase, { intervals: [50] }).toBe('play')

  // the circle runs into the square on the first ledge: the room throws both apart
  await b.page.keyboard.down('ArrowLeft')
  await expect.poll(async () => (await game(a.page)).stats.bumps, { intervals: [50] }).toBeGreaterThan(0)
  await shot(a.page, 'bump')
  await b.page.keyboard.up('ArrowLeft')

  // a claimed win and a claimed place change nothing
  const before = (await game(b.page)).racers[0].y
  await sendRaw(a.page, 'two-drop-room', [JSON.stringify({ type: 'input', run: 1, n: 1, keys: [0], body: { y: 99999 } }), JSON.stringify({ type: 'next' })])
  expect((await game(b.page)).racers[0].y - before).toBeLessThan(1000)

  for (const p of [a, b]) await autopilot(p.page)
  await a.page.waitForTimeout(6000)
  await shot(a.page, 'race-a')
  await shot(b.page, 'race-b')
  for (const p of [a, b]) await expect.poll(async () => (await game(p.page)).phase, { timeout: 70_000 }).toBe('over')
  await expectFits(a.page)
  await shot(a.page, 'over')
  const scores = await a.page.getByTestId('score').allTextContents()
  expect(scores.map(Number).reduce((x, y) => x + y)).toBe(1)
  console.log(JSON.stringify([(await game(a.page)).stats, (await game(b.page)).stats]))

  await a.page.getByRole('button', { name: 'Next round' }).tap()
  for (const p of [a, b]) await expect.poll(async () => (await game(p.page)).phase).toBe('play')
  // someone leaves: the round waits for them
  const url = b.page.url()
  await b.page.goto('about:blank')
  await expect(a.page.getByTestId('status')).toContainText('Paused')
  await b.page.goto(url)
  await expect.poll(async () => (await game(a.page)).phase).toBe('play')
})
