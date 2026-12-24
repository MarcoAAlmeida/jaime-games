import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// scripts/games.ts builds this at /attrition/ for the site; `npm run dev -w games/attrition`
// serves it on its own, also to phones on the local network (--host).
// The portraits and the long sound loops are in the media bucket (game.json "media"):
// the site's build sets import.meta.env.MEDIA; working on the game alone, the dev
// server passes /media/ through to the live site, so the game asks for the same
// paths as live (and fetch() needs no cross-origin headers).
const { media } = JSON.parse(readFileSync(resolve(import.meta.dirname, 'game.json'), 'utf8'))

export default defineConfig({
  define: { 'import.meta.env.MEDIA': JSON.stringify(media ? `/media/attrition/${media}/` : '') },
  server: { proxy: { '/media': { target: 'https://games.jaime.stream', changeOrigin: true } } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
})
