import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { workspaceGames } from '../scripts/games'

// A game with its own build can have its own checks: a "check" script in its
// package.json (The Last Fare walks every path of its story). They run here,
// so a failing one stops the deploy.
const ROOT = join(import.meta.dirname, '..')
for (const id of workspaceGames(ROOT)) {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'games', id, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }
  if (!pkg.scripts?.check) continue
  it(`${id} passes its own check`, () => {
    // On Windows npm is npm.cmd, which Node starts only through a shell.
    expect(() => execFileSync('npm', ['run', 'check', '-w', `games/${id}`], { cwd: ROOT, stdio: 'pipe', shell: process.platform === 'win32' })).not.toThrow()
  }, 120_000)
}
