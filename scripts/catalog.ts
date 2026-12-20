// Reads games/*/game.json, checks every manifest, and writes the catalog:
// public/catalog.json and each thumbnail at public/thumbs/<id>.<ext>. Both
// outputs are generated (gitignored). nuxt.config.ts runs it before every
// dev start and build; test/catalog.test.ts runs the same checks.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Catalog, GameManifest } from '../shared/catalog'
import { byStarted, manifestProblems, thumbnailPath, toCatalogGame } from '../shared/catalog'

/**
 * `uploaded`: also check each game's media is uploaded (media.json). The
 * tests do, so a deploy can't go out without it; the build doesn't, so a
 * checkout can install and build before the upload.
 */
export function readGames(root: string, { uploaded = false } = {}): GameManifest[] {
  const dir = join(root, 'games')
  const problems: string[] = []
  const games: GameManifest[] = []
  for (const folder of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
    const file = join(dir, folder, 'game.json')
    if (!existsSync(file)) {
      problems.push(`${folder}: no game.json`)
      continue
    }
    let m: unknown
    try {
      m = JSON.parse(readFileSync(file, 'utf8'))
    }
    catch (e) {
      problems.push(`${folder}: game.json is not valid JSON (${(e as Error).message})`)
      continue
    }
    const found = manifestProblems(m, folder)
    const g = m as GameManifest
    if (!found.length && !existsSync(join(dir, folder, g.thumbnail))) found.push(`${folder}: thumbnail ${g.thumbnail} is missing`)
    // a static game is built from its own workspace (scripts/games.ts)
    // media in the bucket: media.json says what was uploaded (scripts/media.ts)
    if (uploaded && !found.length && g.media !== undefined) {
      const list = join(dir, folder, 'media.json')
      const uploaded = existsSync(list) ? (JSON.parse(readFileSync(list, 'utf8')) as { version?: string }).version : undefined
      if (uploaded !== g.media) found.push(`${folder}: media ${g.media} is not uploaded (media.json says ${uploaded ?? 'nothing'}); run scripts/media.ts`)
    }
    if (!found.length && g.kind === 'static' && !existsSync(join(dir, folder, 'package.json'))) found.push(`${folder}: a static game needs its own package.json`)
    problems.push(...found)
    if (!found.length) games.push(g)
  }
  if (problems.length) throw new Error(`Bad game manifests:\n- ${problems.join('\n- ')}`)
  return games.sort(byStarted)
}

export function writeCatalog(root: string) {
  const games = readGames(root)
  const thumbs = join(root, 'public', 'thumbs')
  rmSync(thumbs, { recursive: true, force: true })
  mkdirSync(thumbs, { recursive: true })
  for (const g of games) copyFileSync(join(root, 'games', g.id, g.thumbnail), join(root, 'public', thumbnailPath(g)))
  const catalog: Catalog = { version: 1, games: games.map(toCatalogGame) }
  writeFileSync(join(root, 'public', 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`)
  return catalog
}
