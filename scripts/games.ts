// Games with their own build: a games/<id>/ folder with a package.json is an
// npm workspace (a Vite project). buildGames() builds each one with base
// /<id>/ into .games/<id>/ (gitignored); nuxt.config.ts serves that folder at
// /<id>/ and runs buildGames before every dev start and build.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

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
    await build({
      root: dir,
      configFile: existsSync(config) ? config : false,
      base: `/${id}/`,
      logLevel: 'warn',
      build: { outDir: join(root, OUT, id), emptyOutDir: true }
    })
  }
}
