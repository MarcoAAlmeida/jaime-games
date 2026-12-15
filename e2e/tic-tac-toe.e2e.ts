import { expect, type Page, test } from '@playwright/test'
import { avatars, DESKTOP, expectFits, listen, person, PHONE, playerId, readQR, sendRaw, SMALL_PHONE } from './helpers'

const cell = (p: Page, i: number) => p.getByTestId('board').locator('button').nth(i)
const status = (p: Page) => p.getByTestId('status')
/** the board as text: X, O or e for empty */
const marks = (p: Page) => p.getByTestId('board').locator('button').evaluateAll(b => b.map(x => x.getAttribute('aria-label')!.split(': ')[1]![0]).join(''))
const expectMarks = (p: Page, want: string) => expect.poll(() => marks(p)).toBe(want)
const play = async (first: Page, second: Page, cells: number[]) => {
  for (const [n, c] of cells.entries()) await cell(n % 2 ? second : first, c).click()
}

async function startMatch(p: Page) {
  await p.goto('/tic-tac-toe', { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: 'Start a match' }).click()
  await p.waitForURL(/tic-tac-toe\/\w+/)
  await expect(p.getByTestId('share')).toBeVisible()
}

test('a whole match: QR code, watching, coming back, rounds and score', async ({ browser }) => {
  const x = (await person(browser, DESKTOP)).page
  const phone = await person(browser, PHONE)
  const w = (await person(browser, { viewport: { width: 1000, height: 600 }, colorScheme: 'dark' })).page
  let o = phone.page

  await startMatch(x)
  await expect(status(x)).toHaveText('Waiting for another player')
  await x.waitForTimeout(500)
  expect(await readQR(x)).toBe(x.url())

  await o.goto(x.url())
  await expect(x.getByTestId('share')).toBeHidden()
  await expect(status(x)).toHaveText('Your turn')
  await expect(status(o)).toHaveText('Their turn')
  await expect(cell(o, 0)).toBeDisabled()

  await w.goto(x.url())
  await expect(w.getByTestId('watching')).toBeVisible()
  await expect(cell(w, 0)).toBeDisabled()
  await expect(w.getByTestId('share')).toBeHidden()

  await play(x, o, [0, 3, 1, 4])
  await expectMarks(w, 'XXeOOeeee')
  await expectFits(o)
  await o.getByRole('button', { name: 'Share' }).tap()
  await expectFits(o)
  expect(await readQR(o)).toBe(x.url())
  await o.getByRole('button', { name: 'Close' }).tap()
  await expect(o.getByTestId('share')).toBeHidden()
  expect(await o.evaluate(() => !!document.fullscreenElement)).toBe(true)

  // the phone goes away and comes back
  await o.close()
  await expect(x.getByTestId('away')).toContainText('disconnected')
  await expect(x.getByTestId('players')).toContainText('offline')
  await cell(x, 8).click()
  o = await phone.page.context().newPage()
  listen(o, phone.received)
  await o.goto(x.url())
  await expectMarks(o, 'XXeOOeeeX')
  await expect(status(o)).toHaveText('Your turn')
  await o.reload()
  await expect(status(o)).toHaveText('Your turn')

  await cell(o, 5).tap()
  await expect(status(o)).toHaveText('You won!')
  await expect(status(x)).toHaveText('You lost')
  await expect(status(w)).toHaveText('O won!')
  await expectFits(o)
  const tiny = (await person(browser, SMALL_PHONE)).page
  await tiny.goto(x.url())
  await expect(tiny.getByTestId('watching')).toBeVisible()
  await expectFits(tiny)
  await expect(w.getByRole('button', { name: 'Play again' })).toBeHidden()

  // both ask at once: one new round, and the other player starts
  await Promise.all([x, o].map(p => p.getByRole('button', { name: 'Play again' }).click({ timeout: 3000 }).catch(() => {})))
  await expectMarks(w, 'eeeeeeeee')
  await expect(status(o)).toHaveText('Your turn')
  await play(o, x, [0, 1, 2, 4, 3, 5, 7, 6, 8])
  await expect(status(x)).toHaveText('It\'s a draw')
  await expect(w.getByTestId('players')).toContainText('Draws: 1')
})

test('nobody can cheat, and player ids stay secret', async ({ browser }) => {
  const people = await Promise.all([DESKTOP, DESKTOP, DESKTOP].map(o => person(browser, o)))
  const [x, o, w] = people.map(p => p.page) as [Page, Page, Page]
  await startMatch(x)
  await o.goto(x.url())
  await expect(status(x)).toHaveText('Your turn')
  await w.goto(x.url())
  await expect(w.getByTestId('watching')).toBeVisible()

  await sendRaw(w, 'tic-tac-toe-room', ['{"type":"move","cell":0}', '{"type":"again"}', 'junk', 'null', '{"type":"avatar","seed":"hackedhacked"}'])
  await sendRaw(o, 'tic-tac-toe-room', ['{"type":"move","cell":0}', '{"type":"move","cell":99}', '[]', '{"type":"avatar","seed":"<script>"}', '{"type":"avatar"}'])
  await expectMarks(x, 'eeeeeeeee')
  await expect(status(x)).toHaveText('Your turn')
  for (const seed of await avatars(x)) expect(seed).toMatch(/^[a-z0-9]{12}$/)
  expect(await avatars(x)).not.toContain('hackedhacked')

  const all = people.flatMap(p => p.received).join('\n')
  expect(all).toContain('"state"')
  for (const { page } of people) expect(all).not.toContain(await playerId(page))
})

test('avatars: shared, swapped with a tap, remembered', async ({ browser }) => {
  const x = (await person(browser, DESKTOP)).page
  const o = (await person(browser, PHONE)).page
  await startMatch(x)
  await o.goto(x.url())
  await expect.poll(async () => (await avatars(x)).length).toBe(2)
  const before = await avatars(x)
  expect(before[0]).not.toBe(before[1])
  expect(await x.getByTestId('players').locator('img').evaluateAll(l => l.every(i => (i as HTMLImageElement).naturalWidth > 0))).toBe(true)

  await o.getByTestId('my-avatar').tap()
  await expect.poll(async () => (await avatars(x))[1]).not.toBe(before[1])
  const after = await avatars(x)
  expect(after[0]).toBe(before[0])
  await o.goto(`/tic-tac-toe/${Math.random().toString(36).slice(2, 12)}`)
  await expect.poll(async () => (await avatars(o))[0]).toBe(after[1])
})

test('avatar addresses check the seed', async ({ request }) => {
  expect((await request.get('/api/avatar/critters/a1b2c3d4')).status()).toBe(200)
  for (const bad of ['x', 'a%2F..%2Fb12']) expect((await request.get(`/api/avatar/critters/${bad}`)).status()).toBe(404)
})

test('an upright phone is asked to turn', async ({ browser }) => {
  const p = (await person(browser, { ...PHONE, viewport: { width: 390, height: 844 } })).page
  await p.goto('/tic-tac-toe')
  await expect(p.getByTestId('turn-phone')).toBeVisible()
})
