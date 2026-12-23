import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// scripts/games.ts builds this at /attrition/ for the site; `npm run dev -w games/attrition`
// serves it on its own, also to phones on the local network (--host).
// The portraits are in the media bucket (game.json "media"): the site's build sets
// import.meta.env.MEDIA; working on the game alone uses the live site's copy.
const { media } = JSON.parse(readFileSync(resolve(import.meta.dirname, 'game.json'), 'utf8'))

export default defineConfig({
  define: { 'import.meta.env.MEDIA': JSON.stringify(media ? `https://games.jaime.stream/media/attrition/${media}/` : '') },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
})
