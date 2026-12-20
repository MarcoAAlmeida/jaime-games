// Two pages: the game (index.html) and the standalone end credits (credits.html).
// The story is compiled from story/*.ink at every build and dev start.
// Pictures, sound and video are in the media bucket (game.json "media"):
// scripts/games.ts sets import.meta.env.MEDIA for the site; working on the
// game alone (npm run dev -w games/last-fare) uses the live site's copy.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;
const { media } = JSON.parse(readFileSync(resolve(here, "game.json"), "utf8"));

export default defineConfig({
  define: { "import.meta.env.MEDIA": JSON.stringify(`https://games.jaime.stream/media/last-fare/${media}/`) },
  plugins: [{ name: "ink", buildStart: () => { execFileSync(process.execPath, [resolve(here, "scripts/compile.mjs")], { stdio: "inherit" }); } }],
  build: {
    rollupOptions: {
      input: {
        main: resolve(here, "index.html"),
        credits: resolve(here, "credits.html"),
      },
    },
  },
});
