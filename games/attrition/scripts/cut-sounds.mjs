// Makes Attrition's sound files from their sources, as listed in sounds.json:
// each is decoded, cut, mixed to mono, resampled, faded and peak-normalised
// with Web Audio in Chromium (as The Last Fare's were), then written as a
// 16-bit WAV, because Ogg isn't safe on every iPhone. Loops are crossfaded
// end into start, so they repeat without a seam.
//
//   node games/attrition/scripts/cut-sounds.mjs <sources> [<media>]
//
// <sources>: the folder holding the downloads (sounds.json's "file" paths are
// relative to it); <media>: where the 'media' cuts go, under sounds/, ready for
// scripts/media.ts (without it they are skipped). 'public' cuts go to public/sounds/.
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const here = join(import.meta.dirname, '..')
const [sources, media] = process.argv.slice(2)
if (!sources) { console.error('usage: node games/attrition/scripts/cut-sounds.mjs <sources> [<media>]'); process.exit(1) }
const { sources: from, sounds } = JSON.parse(readFileSync(join(here, 'sounds.json'), 'utf8'))
const PEAK = 0.891 // -1 dBFS

function wav(samples, rate) { // mono, 16-bit PCM
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8)
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s * 32767))), 44 + i * 2))
  return b
}

const browser = await chromium.launch(), page = await browser.newPage()
await page.goto('about:blank')
for (const [name, s] of Object.entries(sounds)) {
  if (s.to === 'media' && !media) { console.log(`${name}: skipped (no media folder given)`); continue }
  const src = from[s.source]
  const file = join(sources, src.file, s.file || '')
  const out = await page.evaluate(async ({ b64, s, PEAK }) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer)
    // mono: the channels averaged
    const all = new Float32Array(buf.length)
    for (let c = 0; c < buf.numberOfChannels; c++) buf.getChannelData(c).forEach((v, i) => { all[i] += v / buf.numberOfChannels })
    const r = buf.sampleRate, start = Math.round((s.start || 0) * r)
    const length = Math.round((s.length ?? (buf.duration - (s.start || 0))) * r)
    const xf = s.loop ? Math.round((s.crossfade || 1) * r) : 0
    let cut = all.slice(start, start + length + xf)
    if (s.loop) { // the tail laid over the head, equal power, so the end runs into the start
      const head = cut.slice(0, length)
      for (let i = 0; i < xf; i++) { const t = i / xf; head[i] = cut[length + i] * Math.cos(t * Math.PI / 2) + cut[i] * Math.sin(t * Math.PI / 2) }
      cut = head
    }
    // resampled by Web Audio
    const one = new AudioBuffer({ length: cut.length, numberOfChannels: 1, sampleRate: r }); one.copyToChannel(cut, 0)
    const ctx = new OfflineAudioContext(1, Math.ceil(cut.length * s.rate / r), s.rate)
    const node = ctx.createBufferSource(); node.buffer = one; node.connect(ctx.destination); node.start()
    const d = (await ctx.startRendering()).getChannelData(0)
    // fades, then the peak to -1 dBFS
    const fi = Math.round((s.fadeIn || 0.003) * s.rate), fo = Math.round((s.fadeOut || 0.01) * s.rate)
    if (!s.loop) {
      for (let i = 0; i < fi && i < d.length; i++) d[i] *= i / fi
      for (let i = 0; i < fo && i < d.length; i++) d[d.length - 1 - i] *= i / fo
    }
    let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v))
    const k = peak ? PEAK / peak : 1
    return { samples: Array.from(d, v => v * k), gainDb: 20 * Math.log10(k) }
  }, { b64: readFileSync(file).toString('base64'), s, PEAK })
  const dir = s.to === 'media' ? join(media, 'sounds') : join(here, 'public', 'sounds')
  mkdirSync(dir, { recursive: true })
  const bytes = wav(out.samples, s.rate)
  writeFileSync(join(dir, `${name}.wav`), bytes)
  console.log(`${name}: ${(out.samples.length / s.rate).toFixed(2)} s, ${Math.round(bytes.length / 1024)} KB, ${out.gainDb >= 0 ? '+' : ''}${out.gainDb.toFixed(1)} dB → ${s.to}`)
}
await browser.close()
