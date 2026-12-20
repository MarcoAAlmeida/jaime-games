import { expect } from '@playwright/test'
import { person, PHONE, test } from './helpers'

// Smoke test for a game with its own build (games/atelier, built by
// scripts/games.ts): the catalog card opens it at /atelier/, every file it
// asks for is there, and it draws without errors.
test('the runner opens from the catalog and draws Tia', async ({ browser }) => {
  const p = (await person(browser, PHONE)).page
  const errors: string[] = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))

  await p.goto('/', { waitUntil: 'networkidle' })
  await p.getByTestId('game').filter({ hasText: "Tia's Atelier (runner)" }).click()
  await expect(p).toHaveURL(/\/atelier\/$/)
  await expect(p.locator('#game canvas')).toBeVisible()
  await p.waitForLoadState('networkidle')
  await p.screenshot({ path: test.info().outputPath('atelier.png') })
  expect(errors).toEqual([])
})
