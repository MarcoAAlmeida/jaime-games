// Uploads a game's media to the R2 bucket and records it in
// games/<id>/media.json. Run on a machine logged in to Cloudflare:
//
//   node scripts/media.ts <id> <folder>          upload to the live bucket
//   node scripts/media.ts <id> <folder> --local  the dev server's bucket only
//
// Every file under <folder> goes to <id>/<version>/<path>, where <version> is
// the `media` field of games/<id>/game.json. A version is never changed once
// uploaded: for new or changed files, raise `media` first. Commit
// media.json and game.json afterwards.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { MEDIA_BUCKET, mediaKey, mediaType, type MediaList } from '../shared/media.ts'

const [id, folder, ...flags] = process.argv.slice(2)
const local = flags.includes('--local')
if (!id || !folder) {
  console.error('usage: node scripts/media.ts <id> <folder> [--local]')
  process.exit(1)
}
const root = join(import.meta.dirname, '..')
const manifest = JSON.parse(readFileSync(join(root, 'games', id, 'game.json'), 'utf8')) as { media?: string }
const version = manifest.media
if (!version) {
  console.error(`games/${id}/game.json has no media version: add "media": "1" first`)
  process.exit(1)
}
const list = join(root, 'games', id, 'media.json')
let previous: MediaList | undefined
try {
  previous = JSON.parse(readFileSync(list, 'utf8'))
}
catch {}
if (!local && previous?.version === version) {
  console.error(`media ${version} of ${id} is already uploaded: raise "media" in game.json for new files`)
  process.exit(1)
}

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d =>
  d.name.startsWith('.') ? [] : d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)])
const files = walk(folder).sort().map((file) => {
  const path = relative(folder, file).split(sep).join('/')
  if (!mediaKey(`${id}/${version}/${path}`)) throw new Error(`can't serve ${path}: use plain file and folder names`)
  return { file, path, bytes: statSync(file).size, sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), type: mediaType(path) }
})

const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
for (const [i, f] of files.entries()) {
  console.log(`${i + 1}/${files.length} ${f.path} (${Math.round(f.bytes / 1024)} KB)`)
  execFileSync(process.execPath, [wrangler, 'r2', 'object', 'put', `${MEDIA_BUCKET}/${id}/${version}/${f.path}`,
    '--file', f.file, '--content-type', f.type, local ? '--local' : '--remote'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
}
if (!local) {
  const done: MediaList = { version, files: files.map(({ path, bytes, sha256, type }) => ({ path, bytes, sha256, type })) }
  writeFileSync(list, `${JSON.stringify(done, null, 2)}\n`)
  console.log(`wrote games/${id}/media.json: commit it with game.json`)
}
