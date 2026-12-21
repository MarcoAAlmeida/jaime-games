import { expect, type Page } from '@playwright/test'
import { DESKTOP, person, PHONE, test } from './helpers'

// jah's platformer on a phone: buttons over the game, the panel behind ☰,
// and a prompt to turn the phone when it's held upright.
type Game = { __game: { player: { x: number, y: number } } }
const where = (p: Page) => p.evaluate(() => {
  const { x, y } = (globalThis as unknown as Game).__game.player
  return { x, y }
})
const hold = async (p: Page, name: string, ms: number) => {
  const box = (await p.getByRole('button', { name }).boundingBox())!
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.waitForTimeout(ms)
  await p.mouse.up()
}

test('on a phone, the buttons run and jump, and the panel folds away', async ({ browser }) => {
  const p = (await person(browser, PHONE)).page
  await p.goto('/jah-platformer/', { waitUntil: 'networkidle' })
  await expect(p.getByRole('button', { name: 'Run right' })).toBeVisible()
  await expect(p.locator('#panel')).toBeHidden()
  const canvas = (await p.locator('canvas').boundingBox())!
  expect(canvas.width).toBeGreaterThan(560) // fills the 660×330 screen at 16:9

  await p.waitForTimeout(500) // jah lands
  const start = await where(p)
  await hold(p, 'Run right', 600)
  const ran = await where(p)
  expect(ran.x).toBeGreaterThan(start.x + 40)

  await hold(p, 'Jump', 150)
  await p.waitForTimeout(150)
  expect((await where(p)).y).toBeLessThan(ran.y - 20)

  await p.getByRole('button', { name: 'Settings' }).click()
  await expect(p.locator('#panel')).toBeVisible()
  await expect(p.getByRole('button', { name: 'Jump' })).toBeHidden()
  await p.screenshot({ path: test.info().outputPath('phone.png') })
})

test('a phone held upright is asked to turn', async ({ browser }) => {
  const p = (await person(browser, { ...PHONE, viewport: { width: 390, height: 844 } })).page
  await p.goto('/jah-platformer/')
  await expect(p.getByTestId('turn-phone')).toBeVisible()
})

test('a desktop keeps the keyboard, the hints and the panel', async ({ browser }) => {
  const p = (await person(browser, DESKTOP)).page
  await p.goto('/jah-platformer/', { waitUntil: 'networkidle' })
  await expect(p.locator('#panel')).toBeVisible()
  await expect(p.locator('#hud')).toBeVisible()
  await expect(p.getByRole('button', { name: 'Run right' })).toBeHidden()
})
