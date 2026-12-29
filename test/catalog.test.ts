import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { manifestProblems, SITE, toCatalogGame } from '../shared/catalog'
import { readGames } from '../scripts/catalog'

const ROOT = join(import.meta.dirname, '..')

const good = {
  id: 'demo',
  title: 'Demo',
  about: 'A demo.',
  how: '1 player · keyboard',
  status: 'playable',
  started: '2026-12-20',
  tags: ['arcade'],
  kind: 'page',
  entry: '/demo',
  thumbnail: 'thumb.png'
}

describe('the game manifests in games/', () => {
  it('are all valid, with their thumbnails present', () => {
    const games = readGames(ROOT, { uploaded: true })
    expect(games.length).toBeGreaterThan(0)
  })

  it('are listed newest first', () => {
    const started = readGames(ROOT, { uploaded: true }).map(g => g.started)
    expect(started).toEqual([...started].sort().reverse())
  })
})

describe('manifestProblems', () => {
  it('accepts a good manifest', () => {
    expect(manifestProblems(good, 'demo')).toEqual([])
  })

  it('names every problem', () => {
    const p = manifestProblems({ ...good, id: 'other', status: 'done', started: '20 Dec', extra: 1 }, 'demo')
    expect(p.join('\n')).toMatch(/id must equal the folder name/)
    expect(p.join('\n')).toMatch(/status must be one of/)
    expect(p.join('\n')).toMatch(/started must be YYYY-MM-DD/)
    expect(p.join('\n')).toMatch(/unknown field extra/)
  })

  it('needs at least one well-formed tag, and none twice', () => {
    for (const tags of [undefined, [], 'arcade', ['Two Player'], ['arcade', 'arcade']])
      expect(manifestProblems({ ...good, tags }, 'demo')).toHaveLength(1)
    expect(manifestProblems({ ...good, tags: ['arcade', 'two-player'] }, 'demo')).toEqual([])
  })

  it('keeps entries inside the game\'s own path, and links on https', () => {
    expect(manifestProblems({ ...good, entry: '/elsewhere' }, 'demo')).toHaveLength(1)
    expect(manifestProblems({ ...good, kind: 'link', entry: 'http://example.com/' }, 'demo')).toHaveLength(1)
    expect(manifestProblems({ ...good, kind: 'link', entry: 'https://example.com/' }, 'demo')).toEqual([])
  })
})

describe('readGames', () => {
  it('fails on a missing thumbnail or a folder without a manifest', () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'))
    mkdirSync(join(root, 'games', 'demo'), { recursive: true })
    mkdirSync(join(root, 'games', 'empty'))
    writeFileSync(join(root, 'games', 'demo', 'game.json'), JSON.stringify(good))
    expect(() => readGames(root, { uploaded: true })).toThrow(/demo: thumbnail thumb.png is missing[\s\S]*empty: no game.json/)
  })

  it('fails on a static game without its own package.json', () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'))
    mkdirSync(join(root, 'games', 'demo'), { recursive: true })
    writeFileSync(join(root, 'games', 'demo', 'game.json'), JSON.stringify({ ...good, kind: 'static', entry: '/demo/' }))
    writeFileSync(join(root, 'games', 'demo', 'thumb.png'), '')
    expect(() => readGames(root, { uploaded: true })).toThrow(/demo: a static game needs its own package.json/)
  })
})

describe('toCatalogGame', () => {
  it('makes addresses absolute', () => {
    const g = toCatalogGame(good as never)
    expect(g.url).toBe(`${SITE}/demo`)
    expect(g.thumbnail).toBe(`${SITE}/thumbs/demo.png`)
    expect(g).not.toHaveProperty('entry')
  })
})
