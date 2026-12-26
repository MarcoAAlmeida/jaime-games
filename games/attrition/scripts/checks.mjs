// `npm run check`: the rules (check.mjs) and the screen (check-screen.mjs), at the same time.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const run = file => new Promise(done => spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: 'inherit' }).on('close', done))
const codes = await Promise.all(['./check.mjs', './check-screen.mjs'].map(run))
process.exit(codes.every(c => c === 0) ? 0 : 1)
