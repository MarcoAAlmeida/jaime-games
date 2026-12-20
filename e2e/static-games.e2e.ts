import { expect } from '@playwright/test'
import { readGames } from '../scripts/catalog'
import { person, PHONE, test } from './helpers'

// Smoke test for every game with its own build (kind static, built by
// scripts/games.ts): its catalog card opens it at /<id>/, every file it asks
// for is there, and it draws without errors.
const root = new URL('..', import.meta.url).pathname
for (const game of readGames(root).filter(g => g.kind === 'static')) {
  test(`${game.id} opens from the catalog and draws`, async ({ browser }) => {
    const p = (await person(browser, PHONE)).page
    const errors: string[] = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))

    await p.goto('/', { waitUntil: 'networkidle' })
    await p.getByTestId('game').filter({ hasText: game.title }).click()
    await expect(p).toHaveURL(new RegExp(`${game.entry}$`))
    await expect(p.locator('canvas')).toBeVisible()
    await p.waitForLoadState('networkidle')
    await p.screenshot({ path: test.info().outputPath(`${game.id}.png`) })
    expect(errors).toEqual([])
  })
}
