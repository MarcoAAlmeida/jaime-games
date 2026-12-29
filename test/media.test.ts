import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { manifestProblems } from '../shared/catalog'
import { mediaBase, mediaKey, mediaType } from '../shared/media'
import { readGames } from '../scripts/catalog'

const good = { id: 'demo', title: 'Demo', about: 'A demo.', how: '1 player', status: 'playable', started: '2026-12-20', tags: ['arcade'], kind: 'page', entry: '/demo', thumbnail: 'thumb.png' }

describe('mediaKey', () => {
  it('takes <id>/<version>/<file...>', () => {
    expect(mediaKey('last-fare/1/shots/s01.jpg')).toBe('last-fare/1/shots/s01.jpg')
    expect(mediaKey('last-fare/2026-12-20/a.mp3')).toBe('last-fare/2026-12-20/a.mp3')
  })
  it('refuses anything else', () => {
    for (const bad of [undefined, '', 'last-fare/1', 'last-fare//a.jpg', 'last-fare/1/../x', 'Last/1/a', 'last-fare/V1/a', 'a/1/b\\c'])
      expect(mediaKey(bad), String(bad)).toBeUndefined()
  })
})

it('serves media under the game and version', () => {
  expect(mediaBase('last-fare', '1')).toBe('/media/last-fare/1/')
  expect(mediaType('x/a.MP3')).toBe('audio/mpeg')
  expect(mediaType('a.bin')).toBe('application/octet-stream')
})

describe('the media field', () => {
  it('is a version', () => {
    expect(manifestProblems({ ...good, media: '1' }, 'demo')).toEqual([])
    expect(manifestProblems({ ...good, media: 'v 1' }, 'demo')).toEqual(['demo: media must be a version like 1 or 2026-12-20'])
  })
  it('must be uploaded, as media.json says', () => {
    const root = mkdtempSync(join(tmpdir(), 'media-'))
    const dir = join(root, 'games', 'demo')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'thumb.png'), '')
    writeFileSync(join(dir, 'game.json'), JSON.stringify({ ...good, media: '2' }))
    expect(() => readGames(root, { uploaded: true })).toThrow(/demo: media 2 is not uploaded \(media.json says nothing\)/)
    expect(readGames(root).map(g => g.id)).toEqual(['demo']) // the build doesn't wait for the upload
    writeFileSync(join(dir, 'media.json'), JSON.stringify({ version: '1', files: [] }))
    expect(() => readGames(root, { uploaded: true })).toThrow(/media.json says 1/)
    writeFileSync(join(dir, 'media.json'), JSON.stringify({ version: '2', files: [] }))
    expect(readGames(root, { uploaded: true }).map(g => g.id)).toEqual(['demo'])
  })
})
