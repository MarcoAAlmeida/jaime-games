// Waits until games.jaime.stream serves the build in .output: a deploy takes a while to reach
// everywhere, and some requests still get the old version meanwhile. Needs 5 matches in a row.
import { readFileSync } from 'node:fs'

const { id } = JSON.parse(readFileSync('.output/public/_nuxt/builds/latest.json', 'utf8'))
let inARow = 0
for (let i = 0; i < 90 && inARow < 5; i++) {
  const page = await fetch(`https://games.jaime.stream/?check=${i}`).then(r => r.text()).catch(() => '')
  inARow = page.includes(id) ? inARow + 1 : 0
  await new Promise(r => setTimeout(r, 1000))
}
if (inARow < 5) {
  console.error(`Build ${id} is not live everywhere yet`)
  process.exit(1)
}
console.log(`Live: build ${id}`)
