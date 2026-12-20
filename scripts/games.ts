// Games with their own build: a games/<id>/ folder with a package.json is an
// npm workspace (a Vite project). buildGames() builds each one with base
// /<id>/ into .games/<id>/ (gitignored); nuxt.config.ts serves that folder at
// /<id>/ and runs buildGames before every dev start and build. A game with
// media (shared/media.ts) gets its address as import.meta.env.MEDIA.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mediaBase } from '../shared/media'

export const OUT = '.games'

/** ids of the games/<id>/ folders that are workspaces, sorted */
export function workspaceGames(root: string): string[] {
  const dir = join(root, 'games')
  return readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(dir, d.name, 'package.json')))
    .map(d => d.name)
    .sort()
}

export async function buildGames(root: string) {
  const { build } = await import('vite')
  for (const id of workspaceGames(root)) {
    const dir = join(root, 'games', id)
    const config = join(dir, 'vite.config.js')
    const { media } = JSON.parse(readFileSync(join(dir, 'game.json'), 'utf8')) as { media?: string }
    await build({
      root: dir,
      configFile: existsSync(config) ? config : false,
      base: `/${id}/`,
      logLevel: 'warn',
      // the game's media in the bucket: fetch(import.meta.env.MEDIA + 'shots/s01.jpg')
      define: { 'import.meta.env.MEDIA': JSON.stringify(media ? mediaBase(id, media) : '') },
      build: { outDir: join(root, OUT, id), emptyOutDir: true }
    })
  }
}
