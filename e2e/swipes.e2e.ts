import { expect, type Page } from '@playwright/test'
import { MAP, way } from '../shared/dots-chase'
import { person, PHONE, test } from './helpers'

const me = (p: Page) => p.evaluate(() => ({ ...(globalThis as unknown as { __game: { me: { x: number, y: number, vx: number } } }).__game.me }))

test('two thumbs, no buttons: run, jump while running, turn, stop, and keep going', async ({ browser }) => {
  const p = (await person(browser, PHONE)).page
  await p.goto('/swipes', { waitUntil: 'networkidle' })
  await expect(p.getByTestId('hint-run')).toBeVisible()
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
  await p.waitForTimeout(400)
  expect(way(from.x, (await me(p)).x)).toBeGreaterThan(30)

  await touch('touchStart', [left(150), right(240)])
  await touch('touchMove', [left(150), right(225)])
  await touch('touchMove', [left(150), right(200)])
  await p.waitForTimeout(200)
  const up = await me(p)
  expect(up.y).toBeLessThan(MAP.floor - 40)
  expect(up.vx).toBeGreaterThan(50) // still running (a crate slowed it down)
  await p.screenshot({ path: test.info().outputPath('both.png') })
  await expect(p.getByTestId('hint-run')).toBeHidden()
  await expect(p.getByTestId('hint-jump')).toBeHidden()

  await touch('touchMove', [left(130), right(200)]) // a short swipe back
  await p.waitForTimeout(900)
  expect((await me(p)).vx).toBeLessThan(-200)
  await touch('touchEnd', [])
  await p.waitForTimeout(400)
  expect((await me(p)).vx).toBe(0)

  await p.getByRole('radio', { name: 'Keep going' }).tap()
  await touch('touchStart', [left(200)])
  await touch('touchMove', [left(160)])
  await touch('touchEnd', [])
  await p.waitForTimeout(500)
  expect((await me(p)).vx).toBeLessThan(-100)
  await p.waitForTimeout(300)
  await p.touchscreen.tap(150, 150)
  await expect.poll(async () => (await me(p)).vx).toBe(0)
})
