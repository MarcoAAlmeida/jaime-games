// Background music with Strudel. Patterns are plain Strudel code in public/music/<id>.strudel,
// listed with credits in public/music/index.json.
// Setup mirrors jaime's app/lib/prebake.ts (eval scopes, synth voices, dirt-samples bank).
// Strudel is AGPL-3.0; the patterns carry their own licenses (see index.json).
import { evalScope } from '@strudel/core';
import { miniAllStrings } from '@strudel/mini';
import { transpiler } from '@strudel/transpiler';
import {
  getAudioContext,
  getSuperdoughAudioController,
  initAudio,
  registerSynthSounds,
  samples,
  webaudioRepl,
} from '@strudel/webaudio';

let ready; // promise: engine + sounds loaded
let repl;
let audioUnlocked = false;

async function prebake() {
  await evalScope(
    import('@strudel/core'),
    import('@strudel/mini'),
    import('@strudel/tonal'),
    import('@strudel/webaudio'),
  );
  miniAllStrings();
  registerSynthSounds();
  try {
    await samples('github:tidalcycles/dirt-samples');
  } catch (e) {
    console.warn('[music] dirt-samples failed to load', e);
  }
}

export class Music {
  constructor() {
    this.tracks = [];
    this.current = null;
    this.playing = false;
    this.volume = 0.6;
    this.muted = false;
    this.error = '';
  }

  async loadList() {
    this.tracks = await fetch('music/index.json').then((r) => r.json());
    return this.tracks;
  }

  // Browsers only allow audio after a click or key press: call this from one.
  async unlock() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    await initAudio();
    ready ??= prebake();
    await ready;
    repl ??= webaudioRepl({ transpiler, onEvalError: (e) => (this.error = e.message) });
    this.applyVolume();
  }

  async play(id = this.current ?? this.tracks[0]?.id) {
    if (!id) return;
    await this.unlock();
    this.error = '';
    const code = await fetch(`music/${id}.strudel`).then((r) => r.text());
    this.current = id;
    await repl.evaluate(code);
    this.playing = !this.error;
    this.applyVolume();
  }

  stop() {
    repl?.stop();
    this.playing = false;
  }

  setVolume(v) {
    this.volume = v;
    this.applyVolume();
  }

  setMuted(m) {
    this.muted = m;
    this.applyVolume();
  }

  // current output gain (for tests and the console)
  gainNow() {
    return getSuperdoughAudioController().output.destinationGain?.gain.value;
  }

  // master volume = Strudel's output gain node, so it works for any pattern without re-evaluating
  applyVolume() {
    if (!audioUnlocked) return;
    const gain = getSuperdoughAudioController().output.destinationGain?.gain;
    if (gain) gain.setTargetAtTime(this.muted ? 0 : this.volume, getAudioContext().currentTime, 0.05);
  }
}
