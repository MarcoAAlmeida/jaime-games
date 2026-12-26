import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { mediaBase, type MediaList } from '../shared/media'
import { readGames } from '../scripts/catalog'
import { person, PHONE, test } from './helpers'

// Smoke test for every game with its own build (kind static, built by
// scripts/games.ts): its catalog card opens it at /<id>/, every file it asks
// for is there, and it draws without errors; and every file its media.json
// lists is served from the bucket.
const root = fileURLToPath(new URL('..', import.meta.url))
for (const game of readGames(root).filter(g => g.kind === 'static')) {
  test(`${game.id} opens from the catalog and draws`, async ({ browser }) => {
    const p = (await person(browser, PHONE)).page
    const errors: string[] = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))

    await p.goto('/', { waitUntil: 'networkidle' })
    await p.getByTestId('game').filter({ hasText: game.title }).click()
    await expect(p).toHaveURL(new RegExp(`${game.entry}$`))
    // a canvas (PixiJS games) or a picture (The Last Fare's cover)
    await expect(p.locator('canvas, img, [style*="background-image"]').first()).toBeVisible()
    await p.waitForLoadState('networkidle')
    await p.screenshot({ path: test.info().outputPath(`${game.id}.png`) })
    expect(errors).toEqual([])
  })
}

for (const game of readGames(root).filter(g => g.media)) {
  test(`${game.id}'s media is all in the bucket`, async ({ request }) => {
    const file = `${root}games/${game.id}/media.json`
    const list = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { files: [] }) as MediaList
    for (const f of list.files) {
      // one byte is enough: content-range gives the size (HEAD loses its length on Cloudflare)
      const r = await request.get(mediaBase(game.id, game.media!) + f.path, { headers: { range: 'bytes=0-0' } })
      expect(r.status(), f.path).toBe(206)
      expect(r.headers()['content-range'], f.path).toBe(`bytes 0-0/${f.bytes}`)
      expect(r.headers()['content-type'], f.path).toBe(f.type)
    }
  })
}
