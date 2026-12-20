// Compiles story/<lang>.ink to src/generated/<lang>.json for the player.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { Compiler } from "inkjs/compiler/Compiler";

const root = new URL("..", import.meta.url);
const out = new URL("src/generated/", root);
mkdirSync(out, { recursive: true });

const langs = [];
for (const file of readdirSync(new URL("story/", root)).filter((f) => f.endsWith(".ink"))) {
  const compiler = new Compiler(readFileSync(new URL(`story/${file}`, root), "utf8"));
  const story = compiler.Compile();
  if (compiler.errors.length) {
    console.error(`${file}:\n${compiler.errors.join("\n")}`);
    process.exit(1);
  }
  const lang = file.replace(/\.ink$/, "");
  writeFileSync(new URL(`${lang}.json`, out), story.ToJson());
  langs.push(lang);
}
// Index of available languages, so the player can grey out missing ones.
writeFileSync(new URL("index.js", out), langs.map((l) => `export { default as ${l} } from "./${l}.json";`).join("\n") + "\n");
console.log(`compiled: ${langs.join(", ")}`);
