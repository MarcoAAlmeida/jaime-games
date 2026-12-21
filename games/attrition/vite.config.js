import { defineConfig } from 'vite'

// scripts/games.ts builds this at /attrition/ for the site; `npm run dev -w games/attrition`
// serves it on its own, also to phones on the local network (--host).
export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
})
