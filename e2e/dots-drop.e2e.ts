import { expect, type Page } from '@playwright/test'
import type { Drop } from '../shared/drop'
import { expectFits, person, test } from './helpers'

// an iPhone held upright, with Safari's bars showing
const UPRIGHT = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
type Game = { __game: { drop: Drop } }
const drop = (p: Page) => p.evaluate(() => {
  const { x, y, vx, vy, fuel, over, ground } = (globalThis as unknown as Game).__game.drop
  return { x, y, vx, vy, fuel, over, ground }
})

test('fall, brake, kick, crash, again; the best depth is kept', async ({ browser }) => {
  const p = (await person(browser, UPRIGHT)).page
  const shot = (name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
  await p.goto('/', { waitUntil: 'networkidle' })
  await shot('list')
  await p.getByTestId('game').filter({ has: p.getByText('Dots Drop', { exact: true }) }).click()
  await p.waitForFunction(() => '__game' in globalThis)
  await p.touchscreen.tap(100, 400) // the first finger lift goes full screen
  await p.waitForTimeout(700)
  await expect(p.getByTestId('hint-steer')).toBeVisible()
  await expectFits(p)
  await shot('start')

  // a clear shaft below, so that the test doesn't depend on luck
  await p.evaluate(() => {
    const { drop } = (globalThis as unknown as Game).__game
    drop.rows = [drop.rows[0]!, { ...drop.rows[0]!, y: 3000, x: 210, w: 420 }, { ...drop.rows[0]!, y: 9000 }]
    drop.cells = []
  })
  const cdp = await p.context().newCDPSession(p)
  type Finger = { x: number, y: number, id: number }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = (x: number) => ({ x, y: 500, id: 1 })
  const right = (y: number) => ({ x: 300, y, id: 2 })
  await touch('touchStart', [left(80)])
  await touch('touchMove', [left(110)])
  await expect.poll(async () => (await drop(p)).vy, { intervals: [30] }).toBeGreaterThan(300)
  await touch('touchStart', [left(110), right(520)])
  await expect.poll(async () => (await drop(p)).vy, { intervals: [30] }).toBe(150)
  await shot('brake')
  expect((await drop(p)).fuel).toBeLessThan(1)
  await touch('touchMove', [left(110), right(505)])
  await touch('touchMove', [left(110), right(480)])
  await expect.poll(async () => (await drop(p)).vy, { intervals: [20] }).toBeLessThan(0)
  await touch('touchEnd', [])

  await expect(p.getByTestId('over')).toContainText('Too fast!')
  await expect(p.getByTestId('over')).toContainText('75 m')
  await expectFits(p)
  await shot('over')
  await p.waitForTimeout(400)
  await p.touchscreen.tap(200, 300)
  await expect(p.getByTestId('over')).toBeHidden()
  expect((await drop(p)).ground).toBe(true)
  await p.reload({ waitUntil: 'networkidle' })
  await expect(p.getByTestId('depth')).toContainText('best 75 m')

  await p.setViewportSize({ width: 660, height: 330 })
  await expect(p.getByText('Hold your phone upright')).toBeVisible()
})
