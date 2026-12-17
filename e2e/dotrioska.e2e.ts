import { expect, type Page } from '@playwright/test'
import type { Mine } from '../shared/dotrioska'
import { expectFits, person, PHONE, readQR, SMALL_PHONE, test } from './helpers'

type Game = { __game: { mine: Mine } }
const see = (p: Page) => p.evaluate(() => {
  const { x, y, sticks, lives, over, foes, flying } = (globalThis as unknown as Game).__game.mine
  return { x, y, sticks, lives, over, foes: foes.length, flying }
})
const put = (p: Page, col: number, row: number) => p.evaluate(([col, row]) => {
  const m = (globalThis as unknown as Game).__game.mine
  m.x = (col! + 0.5) * 40
  m.y = (row! + 1) * 40
  m.vx = m.vy = 0
}, [col, row])

test('walk, fly, see the key, blow up a wall, open a door, and go down', async ({ browser }) => {
  const small = (await person(browser, SMALL_PHONE)).page
  await small.goto('/dotrioska', { waitUntil: 'networkidle' })
  await expectFits(small)
  await small.getByRole('button', { name: 'Tap for full screen' }).tap()
  await expect(small.getByTestId('splash')).toBeVisible() // the first tap only goes full screen
  await small.waitForTimeout(700)
  await small.getByRole('button', { name: 'Tap to start' }).tap()
  await expect(small.getByTestId('status')).toBeVisible()

  const p = (await person(browser, PHONE)).page
  const shot = (name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
  await p.goto('/', { waitUntil: 'networkidle' })
  await shot('list')
  await p.getByTestId('game').filter({ has: p.getByText('Dotrioska', { exact: true }) }).click()
  await expect(p.getByTestId('splash')).toBeVisible()
  await p.waitForTimeout(2200)
  await shot('splash')
  await p.getByTestId('share-game').click()
  await expect(p.getByTestId('share')).toBeVisible()
  await p.waitForTimeout(500) // the window's animation
  expect(await readQR(p)).toBe(new URL('/dotrioska', p.url()).href)
  await shot('share')
  await p.getByRole('button', { name: 'Close' }).click()
  await expect(p.getByTestId('splash')).toBeVisible()
  // the first tap only goes full screen, unless the share button's tap already did
  if (await p.getByRole('button', { name: 'Tap for full screen' }).isVisible()) {
    await p.getByRole('button', { name: 'Tap for full screen' }).tap()
    await expect(p.getByTestId('splash')).toBeVisible()
    await p.waitForTimeout(700)
  }
  await p.getByRole('button', { name: 'Tap to start' }).tap()
  await p.waitForTimeout(500)
  await shot('opening')
  await expect(p.getByTestId('status')).toBeVisible()
  await expect(p.getByTestId('hint-walk')).toBeVisible()

  const cdp = await p.context().newCDPSession(p)
  type Finger = { x: number, y: number, id: number }
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const left = (x: number) => ({ x, y: 220, id: 1 })
  const left2 = (x: number, y: number) => ({ x, y, id: 1 })
  const right = (y: number) => ({ x: 520, y, id: 2 })
  await touch('touchStart', [left(80)])
  await touch('touchMove', [left(110)])
  await expect.poll(async () => (await see(p)).x).toBeGreaterThan(200)
  // push up: the helicopter; the right thumb only shoots
  await touch('touchMove', [left2(110, 190)])
  await expect.poll(async () => (await see(p)).y, { intervals: [30] }).toBeLessThan(220)
  await shot('fly')
  await touch('touchEnd', [])

  // the enemies, then none: the rest shouldn't depend on their luck
  await put(p, 52, 37)
  await p.evaluate(() => {
    const m = (globalThis as unknown as Game).__game.mine
    const stalker = m.foes.find(f => f.kind === 'stalker')!
    Object.assign(stalker, { x: 50 * 40, y: 38 * 40, awake: true })
    stalker.home = { x: 50 * 40, y: 38 * 40 }
  })
  await p.waitForTimeout(150)
  await shot('enemies')
  await p.evaluate(() => { (globalThis as unknown as Game).__game.mine.foes = [] })
  await p.waitForTimeout(1200) // in case they got us

  // the key can be seen through the bars, long before it can be reached
  await put(p, 27, 7)
  await p.waitForTimeout(200)
  await shot('bars')
  await put(p, 56, 5)
  await touch('touchStart', [left(80)])
  await touch('touchMove', [left(110)])
  await expect(p.getByTestId('message')).toContainText('yellow key')
  await shot('locked')
  await touch('touchEnd', [])

  const wall = () => p.evaluate(() => (globalThis as unknown as Game).__game.mine.tile(28, 27))
  await put(p, 30, 27)
  await expect(p.getByTestId('hint')).toContainText('dynamite')
  await touch('touchStart', [right(150)])
  await touch('touchMove', [right(165)])
  await touch('touchMove', [right(190)])
  await touch('touchEnd', [])
  await expect.poll(async () => (await see(p)).sticks).toBe(2)
  await put(p, 37, 23)
  await p.waitForTimeout(500)
  await shot('wall')
  await expect.poll(wall, { intervals: [30] }).toBe('.')
  await shot('blast')

  await put(p, 29, 11)
  await expect(p.getByLabel('Yellow key')).toBeVisible()
  await put(p, 43, 14)
  await p.waitForTimeout(200)
  await shot('opened')
  await put(p, 17, 38)
  await expect(p.getByLabel('Blue key')).toBeVisible()
  await put(p, 74, 33)
  await p.waitForTimeout(300)
  await shot('shaft')
  await put(p, 71, 38)
  await expect(p.getByTestId('panel')).toContainText('You found the big shaft!')
  await expectFits(p)
  await shot('panel2')
  await p.getByRole('button', { name: 'Play again' }).tap()
  await expect(p.getByTestId('panel')).toBeHidden()
  await expect.poll(async () => (await see(p)).over).toBe('')
})
