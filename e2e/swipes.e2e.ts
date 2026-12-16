import { expect, type Page } from '@playwright/test'
import { MAP, way } from '../shared/dots-chase'
import { person, PHONE, test } from './helpers'

const me = (p: Page) => p.evaluate(() => ({ ...(globalThis as unknown as { __game: { me: { x: number, y: number, vx: number } } }).__game.me }))

test('two thumbs, no buttons: run, jump while running, turn, stop, double jump', async ({ browser }) => {
  const p = (await person(browser, PHONE)).page
  await p.goto('/', { waitUntil: 'networkidle' })
  await p.screenshot({ path: test.info().outputPath('list.png') })
  await p.getByTestId('game').filter({ hasText: 'Swipes' }).click()
  await expect(p.getByTestId('hint-run')).toBeVisible()
  await p.waitForFunction(() => '__game' in globalThis) // running, not just drawn
  await p.touchscreen.tap(250, 200) // the first finger lift goes full screen
  await p.waitForTimeout(700)
  await p.screenshot({ path: test.info().outputPath('start.png') })
  const cdp = await p.context().newCDPSession(p)
  type Finger = { x: number, y: number, id: number }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = (x: number) => ({ x, y: 220, id: 1 })
  const right = (y: number) => ({ x: 520, y, id: 2 })

  const from = await me(p)
  await touch('touchStart', [left(120)])
  await touch('touchMove', [left(150)])
  await p.waitForTimeout(300)
  expect(way(from.x, (await me(p)).x)).toBeGreaterThan(20)

  // land, and swipe up: a high jump, still running
  await touch('touchStart', [left(150), right(240)])
  await touch('touchMove', [left(150), right(225)])
  await touch('touchMove', [left(150), right(200)])
  await p.waitForTimeout(120)
  await p.screenshot({ path: test.info().outputPath('flame.png') })
  const up = await me(p)
  expect(up.y).toBeLessThan(MAP.floor - 70)
  expect(up.vx).toBeGreaterThan(200)
  await p.screenshot({ path: test.info().outputPath('both.png') })
  await expect(p.getByTestId('hint-run')).toBeHidden()
  await p.waitForTimeout(900)

  await touch('touchMove', [left(130), right(200)]) // a short swipe back
  await expect.poll(async () => (await me(p)).vx, { intervals: [30] }).toBeLessThan(-50)
  await touch('touchEnd', [])
  await p.waitForTimeout(400)
  expect((await me(p)).vx).toBe(0)

  // two light taps: the second jump in the air
  await p.touchscreen.tap(500, 200)
  await p.waitForTimeout(120)
  await p.touchscreen.tap(520, 180)
  await expect(p.getByTestId('jumped')).toHaveText('double jump')
  await p.waitForTimeout(80)
  await p.screenshot({ path: test.info().outputPath('double.png') })
})
