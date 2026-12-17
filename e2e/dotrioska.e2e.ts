import { expect, type Page } from '@playwright/test'
import type { Mine } from '../shared/dotrioska'
import { expectFits, person, PHONE, SMALL_PHONE, test } from './helpers'

type Game = { __game: { mine: Mine } }
const see = (p: Page) => p.evaluate(() => {
  const { x, y, sticks, lives, over, bats, flying } = (globalThis as unknown as Game).__game.mine
  return { x, y, sticks, lives, over, bats: bats.length, flying }
})
const put = (p: Page, col: number, row: number) => p.evaluate(([col, row]) => {
  const m = (globalThis as unknown as Game).__game.mine
  m.x = (col! + 0.5) * 40
  m.y = (row! + 1) * 40
  m.vx = m.vy = 0
}, [col, row])

test('walk, fly, shoot, blow up a wall, and save the dot', async ({ browser }) => {
  const small = (await person(browser, SMALL_PHONE)).page
  await small.goto('/dotrioska', { waitUntil: 'networkidle' })
  await expectFits(small)

  const p = (await person(browser, PHONE)).page
  const shot = (name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
  await p.goto('/dotrioska', { waitUntil: 'networkidle' })
  await shot('panel')
  await p.getByRole('button', { name: 'Normal' }).tap()
  await expect(p.getByTestId('panel')).toBeHidden()
  await expect(p.getByTestId('hint-walk')).toBeVisible()

  const cdp = await p.context().newCDPSession(p)
  type Finger = { x: number, y: number, id: number }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = (x: number) => ({ x, y: 220, id: 1 })
  const right = (y: number) => ({ x: 520, y, id: 2 })
  await touch('touchStart', [left(80)])
  await touch('touchMove', [left(110)])
  await expect.poll(async () => (await see(p)).x).toBeGreaterThan(200)
  await touch('touchStart', [left(110), right(200)])
  await expect.poll(async () => (await see(p)).y, { intervals: [30] }).toBeLessThan(220)
  await shot('fly')
  await touch('touchEnd', [])

  await put(p, 45, 5)
  await expect(p.getByTestId('hint')).toContainText('dynamite')
  await touch('touchStart', [right(150)])
  await touch('touchMove', [right(165)])
  await touch('touchMove', [right(190)])
  await touch('touchEnd', [])
  await expect.poll(async () => (await see(p)).sticks).toBe(2)
  await put(p, 42, 5)
  await p.waitForTimeout(600)
  await shot('wall')
  await expect.poll(() => p.evaluate(() => (globalThis as unknown as Game).__game.mine.tile(48, 5)), { intervals: [30] }).toBe('%')
  await put(p, 46, 5)
  await touch('touchStart', [right(150)])
  await touch('touchMove', [right(165)])
  await touch('touchMove', [right(190)])
  await touch('touchEnd', [])
  await put(p, 42, 5)
  await expect.poll(() => p.evaluate(() => (globalThis as unknown as Game).__game.mine.tile(48, 5)), { intervals: [30] }).toBe('.')
  await shot('blast')

  const { bats } = await see(p)
  await put(p, 69, 3)
  await touch('touchStart', [right(150)])
  await p.waitForTimeout(60)
  await shot('laser')
  await touch('touchEnd', [])
  expect(bats).toBeGreaterThan(0)
  await put(p, 97, 8)
  await expect(p.getByTestId('panel')).toContainText('You found the lost dot!')
  await expectFits(p)
  await shot('saved')
})
