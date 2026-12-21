import { defineConfig } from 'vite';

// scripts/games.ts builds this at /jah-platformer/ for the site; `npm run dev -w games/jah-platformer` serves it on its own.
// es2022 allows top-level await (used in src/main.js)
export default defineConfig({
  build: { target: 'es2022' },
});
