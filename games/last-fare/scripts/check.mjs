// Compiles each story/*.ink, walks every choice path, and checks that:
// - every path reaches END,
// - every cutscene/clip tag has an entry in shots.json.
// Usage: npm run check -w games/last-fare
import { readFileSync, readdirSync } from "node:fs";
import { Compiler } from "inkjs/compiler/Compiler";

const root = new URL("..", import.meta.url);
const shots = JSON.parse(readFileSync(new URL("shots.json", root), "utf8"));
const shotIds = new Set(Object.keys(shots.shots));
const soundIds = new Set(Object.keys(JSON.parse(readFileSync(new URL("sounds.json", root), "utf8")).cues));
let failed = false;

for (const file of readdirSync(new URL("story/", root)).filter((f) => f.endsWith(".ink"))) {
  const src = readFileSync(new URL(`story/${file}`, root), "utf8");
  const compiler = new Compiler(src);
  const story = compiler.Compile();
  if (compiler.errors.length) {
    console.error(`${file}: ${compiler.errors.join("\n")}`);
    failed = true;
    continue;
  }
  const json = story.ToJson();

  const tagsSeen = new Set();
  let paths = 0;
  let words = 0;
  // Depth-first over choice sequences; RANDOM is seeded per run, so try two seeds.
  const walk = (prefix, seed) => {
    const s = new (story.constructor)(json);
    s.state.storySeed = seed;
    const play = () => {
      while (s.canContinue) {
        const line = s.Continue();
        words += line.split(/\s+/).filter(Boolean).length;
        for (const t of s.currentTags) tagsSeen.add(t.trim());
      }
    };
    play();
    for (const i of prefix) {
      s.ChooseChoiceIndex(i);
      play();
    }
    if (s.currentChoices.length === 0) {
      paths++;
      return;
    }
    for (let i = 0; i < s.currentChoices.length; i++) walk([...prefix, i], seed);
  };
  for (const seed of [1, 2, 3, 4]) walk([], seed);

  for (const t of tagsSeen) {
    const snd = t.match(/^(music|amb|sfx):\s*(\S+)$/);
    if (snd && snd[2] !== "none" && !soundIds.has(snd[2])) {
      console.error(`${file}: tag "${t}" has no entry in sounds.json`);
      failed = true;
    }
    const hm = t.match(/^hum:\s*(\S+)$/);
    if (hm && !["on", "up", "swell", "off"].includes(hm[1])) {
      console.error(`${file}: bad hum level "${t}"`);
      failed = true;
    }
    const m = t.match(/^(cutscene|clip):\s*(\S+)$/);
    if (m && !shotIds.has(m[2])) {
      console.error(`${file}: tag "${t}" has no entry in shots.json`);
      failed = true;
    }
  }
  const used = [...tagsSeen].map((t) => t.split(":")[1]?.trim()).filter(Boolean);
  const unusedSounds = [...soundIds].filter((id) => !used.includes(id) && id !== "title");
  if (unusedSounds.length) console.log(`  sounds never played: ${unusedSounds.join(", ")}`);
  const unused = [...shotIds].filter((id) => !used.includes(id));
  console.log(
    `${file}: ok, ${paths} endings walked (4 seeds), ~${Math.round(words / paths)} words per playthrough`,
  );
  if (unused.length) console.log(`  shots never shown: ${unused.join(", ")}`);
}
process.exit(failed ? 1 : 0);
