import { defineConfig } from 'vite';

// scripts/games.ts builds this at /atelier-room/ for the site; `npm run dev -w games/atelier-room` serves it on its own.
export default defineConfig({
  build: { target: 'es2022' }, // top-level await in main.js
});
