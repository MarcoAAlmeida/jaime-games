// Prints the tap-by-tap beats of one path (choice indexes as args), the way the player groups
// them, minus the box-size limit: lines are grouped until a shot change, a "# beat" or a choice.
// Usage: node scripts/beats.mjs 0 0 0 0 0 0
import { readFileSync } from "node:fs";
import { Compiler } from "inkjs/compiler/Compiler";
const src = readFileSync(new URL("../story/pt.ink", import.meta.url), "utf8");
const story = new Compiler(src).Compile();
const picks = process.argv.slice(2).map(Number);
let shot = "", box = [], n = 0;
const flush = () => { if (box.length) console.log(`${String(++n).padStart(2)} [${shot}] ${box.join(" / ")}`); box = []; };
for (;;) {
  while (story.canContinue) {
    const line = story.Continue().trim();
    const tags = story.currentTags.map((t) => t.trim());
    const s = tags.find((t) => /^(cutscene|clip):/.test(t));
    if (s) { flush(); shot = s.split(":")[1].trim(); }
    if (line) box.push(line);
    if (tags.includes("beat")) flush();
  }
  flush();
  if (!story.currentChoices.length) break;
  const i = picks.shift() ?? 0;
  console.log(`   >> ${story.currentChoices.map((c, k) => (k === i ? `[${c.text}]` : c.text)).join(" | ")}`);
  story.ChooseChoiceIndex(i);
}
