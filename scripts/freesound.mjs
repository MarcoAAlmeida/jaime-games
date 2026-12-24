// Fetches original sound files from Freesound, CC0 only, for a game's sounds.
// Freesound gives originals only through OAuth2: you authorise this script
// once in your own browser (no password here), and it keeps a 24-hour token.
// Freesound requires PKCE: auth makes a one-time verifier (kept in the .env)
// and sends its SHA-256 in the link; code sends the verifier back.
// The credentials and the token live in localdev/.env (gitignored; see
// localdev/.env.example) and are never printed.
//
//   node scripts/freesound.mjs auth                 prints the link to authorise in your browser
//   node scripts/freesound.mjs code <code>          trades the code Freesound shows for a token
//   node scripts/freesound.mjs get <folder> <id>…   downloads each sound if its own licence is CC0,
//                                                   and records it in <folder>/sources.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'

const API = 'https://freesound.org/apiv2'
const ENV = join(import.meta.dirname, '..', 'localdev', '.env')
const CC0 = /publicdomain\/zero/i

function readEnv() {
  if (!existsSync(ENV)) fail('no localdev/.env: copy localdev/.env.example and fill it in')
  const env = {}
  for (const line of readFileSync(ENV, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}
function setEnv(values) { // rewrites or appends lines, keeping the rest of the file as it is
  let text = readFileSync(ENV, 'utf8')
  for (const [k, v] of Object.entries(values)) {
    const line = `${k}=${v}`
    text = new RegExp(`^${k}=.*$`, 'm').test(text) ? text.replace(new RegExp(`^${k}=.*$`, 'm'), line) : `${text.replace(/\s*$/, '')}\n${line}\n`
  }
  writeFileSync(ENV, text)
}
// keeps the access token and the refresh token, so the browser step happens only once
function saveToken(out) {
  setEnv({ FREESOUND_TOKEN: out.access_token, FREESOUND_TOKEN_EXPIRES: new Date(Date.now() + (out.expires_in || 86400) * 1000).toISOString(), ...(out.refresh_token ? { FREESOUND_REFRESH: out.refresh_token } : {}) })
}
async function refresh(env) {
  const body = new URLSearchParams({ client_id: need(env, 'FREESOUND_CLIENT_ID'), client_secret: need(env, 'FREESOUND_CLIENT_SECRET'), grant_type: 'refresh_token', refresh_token: need(env, 'FREESOUND_REFRESH') })
  const res = await fetch(`${API}/oauth2/access_token/`, { method: 'POST', body })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.access_token) fail(`couldn't renew the token (HTTP ${res.status}): run auth and code again`)
  saveToken(out)
  console.log('token renewed')
  return out.access_token
}
function fail(why) { console.error(`freesound: ${why}`); process.exit(1) }
const need = (env, k) => env[k] || fail(`${k} is empty in localdev/.env`)

const [cmd, ...args] = process.argv.slice(2)
const env = readEnv()

if (cmd === 'auth') {
  const id = need(env, 'FREESOUND_CLIENT_ID')
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  setEnv({ FREESOUND_PKCE_VERIFIER: verifier })
  console.log('Open this in the browser where you are signed in to Freesound, and authorise:')
  console.log(`  ${API}/oauth2/authorize/?client_id=${encodeURIComponent(id)}&response_type=code&code_challenge=${challenge}&code_challenge_method=S256`)
  console.log('Then, within 10 minutes:  node scripts/freesound.mjs code <the code it shows>')
}
else if (cmd === 'code') {
  const code = args[0] || fail('usage: node scripts/freesound.mjs code <code>')
  const body = new URLSearchParams({ client_id: need(env, 'FREESOUND_CLIENT_ID'), client_secret: need(env, 'FREESOUND_CLIENT_SECRET'), grant_type: 'authorization_code', code, code_verifier: need(env, 'FREESOUND_PKCE_VERIFIER') })
  const res = await fetch(`${API}/oauth2/access_token/`, { method: 'POST', body })
  const out = await res.json().catch(() => ({}))
  if (!res.ok || !out.access_token) fail(`Freesound refused the code (HTTP ${res.status}${out.error ? `, ${out.error}` : ''}): authorise again for a fresh one`)
  saveToken(out)
  console.log(`token saved in localdev/.env, good until ${new Date(Date.now() + (out.expires_in || 86400) * 1000).toLocaleString()}`)
}
else if (cmd === 'get') {
  const [folder, ...ids] = args
  if (!folder || !ids.length) fail('usage: node scripts/freesound.mjs get <folder> <id>…')
  const stale = !env.FREESOUND_TOKEN || (env.FREESOUND_TOKEN_EXPIRES && new Date(env.FREESOUND_TOKEN_EXPIRES) < new Date(Date.now() + 60000))
  const token = stale && env.FREESOUND_REFRESH ? await refresh(env) : need(env, 'FREESOUND_TOKEN')
  const auth = { Authorization: `Bearer ${token}` }
  mkdirSync(folder, { recursive: true })
  const list = join(folder, 'sources.json')
  const sources = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : []
  const today = new Date().toISOString().slice(0, 10)
  for (const id of ids) {
    const res = await fetch(`${API}/sounds/${id}/?fields=id,name,username,license,type,channels,samplerate,bitdepth,duration,url`, { headers: auth })
    if (!res.ok) { console.log(`${id}: skipped, HTTP ${res.status} reading its record`); continue }
    const s = await res.json()
    if (!CC0.test(s.license)) { console.log(`${id} "${s.name}" by ${s.username}: skipped, licence is ${s.license}, not CC0`); continue }
    const file = `${s.id}-${s.name.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()}.${s.type}`
    const dl = await fetch(`${API}/sounds/${id}/download/`, { headers: auth, redirect: 'follow' })
    if (!dl.ok) { console.log(`${id}: download failed, HTTP ${dl.status}`); continue }
    writeFileSync(join(folder, file), Buffer.from(await dl.arrayBuffer()))
    const entry = { id: s.id, name: s.name, author: s.username, licence: s.license, page: s.url, file, type: s.type, channels: s.channels, samplerate: s.samplerate, bitdepth: s.bitdepth, duration: s.duration, checked: today }
    const i = sources.findIndex(x => x.id === s.id)
    if (i >= 0) sources[i] = entry; else sources.push(entry)
    console.log(`${id} "${s.name}" by ${s.username}: CC0, saved ${file} (${s.duration.toFixed(1)} s, ${s.channels} ch, ${s.samplerate} Hz)`)
    await new Promise(r => setTimeout(r, 1200)) // gently: Freesound limits requests
  }
  writeFileSync(list, `${JSON.stringify(sources, null, 2)}\n`)
}
else fail('usage: auth | code <code> | get <folder> <id>…')
