// Sound for the player, driven by ink tags:
//   # music: <id>|none   one music track at a time, crossfaded
//   # amb: <id>|none     one ambience loop at a time, crossfaded
//   # sfx: <id>          one-shot effect or stinger
//   # hum: on|up|swell|off   the suitcase leitmotif, made with Web Audio (no file)
// Cues live in sounds.json. A cue with neither "file" nor "synth" shows a caption instead, so the
// game stays playable (and readable without sound) while assets are missing.
import soundList from "../sounds.json";

const FADE = 1.5; // seconds
// art/, audio/ and video/ are in the media bucket (vite.config.js)
const url = (f) => import.meta.env.MEDIA + f.replace(/^\//, "");

let ctx = null;
let master = null;
// Volume and mute are kept between visits. The slider's full range is scaled by HEADROOM:
// AI music comes out mastered loud, so 100% on the slider is still moderate.
const HEADROOM = 0.5;
let muted = localStorage.getItem("lf-muted") === "1";
let volume = Number(localStorage.getItem("lf-volume") ?? 0.25);
const level = () => (muted ? 0 : volume * HEADROOM);
let lang = "pt";
let captionBox = null;
const channels = { music: null, amb: null }; // { id, el, gain }
let hum = null; // { nodes, gain }

export function initAudio(language, box) {
  lang = language;
  captionBox = box;
  if (!ctx) {
    // Must run inside a user gesture (the Start button), or browsers keep audio locked.
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  ctx.resume();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(level(), ctx.currentTime);
}
// for tests: the music element's state
window.__music = () => channels.music?.el && { paused: channels.music.el.paused, t: channels.music.el.currentTime };

// A hidden tab is silent: the audio clock pauses and resumes when the tab comes back.
// Muted or hidden, the music pauses (instead of playing on in silence and running out), and
// resumes where it stopped.
function holdMusic(hold) {
  for (const ch of Object.values(channels)) {
    if (!ch?.el) continue;
    if (hold) {
      if (!ch.el.paused) {
        ch.held = true;
        ch.el.pause();
      }
    } else if (ch.held) {
      ch.held = false;
      ch.el.play().catch(() => {});
    }
  }
}
document.addEventListener("visibilitychange", () => {
  if (!ctx) return;
  if (document.hidden) {
    holdMusic(true);
    ctx.suspend();
  } else {
    ctx.resume();
    if (!muted) holdMusic(false);
  }
});

export function setMuted(m) {
  muted = m;
  localStorage.setItem("lf-muted", m ? "1" : "0");
  if (!master) return;
  ctx.resume();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(level(), ctx.currentTime, 0.1);
  holdMusic(m);
}
export const isMuted = () => muted;
export function setVolume(v) {
  volume = v;
  localStorage.setItem("lf-volume", String(v));
  if (v > 0 && muted) setMuted(false);
  if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
}
export const getVolume = () => volume;

export function stopAll() {
  for (const ch of Object.keys(channels)) fadeOut(ch);
  humTo("off");
}

// Captions for sounds not made yet: off by default (they cover the art); add ?captions to the URL.
const CAPTIONS = new URLSearchParams(location.search).has("captions");

function caption(cue, persistent, channel) {
  if (!captionBox || !CAPTIONS) return;
  const text = (lang === "en" ? cue.caption_en : cue.caption_pt) || cue.caption_pt || "";
  const el = document.createElement("div");
  el.className = "caption " + cue.type;
  el.textContent = (cue.type === "music" ? "♪ " : "") + text;
  if (persistent) {
    captionBox.querySelector(`[data-ch="${channel}"]`)?.remove();
    el.dataset.ch = channel;
  } else {
    setTimeout(() => el.remove(), 3500);
  }
  captionBox.append(el);
  // Fast tapping can stack captions: keep at most 4 one-shots on screen.
  const shots = [...captionBox.querySelectorAll(".caption:not([data-ch])")];
  shots.slice(0, Math.max(0, shots.length - 4)).forEach((x) => x.remove());
}

function fadeOut(ch) {
  const cur = channels[ch];
  captionBox?.querySelector(`[data-ch="${ch}"]`)?.remove();
  if (!cur) return;
  channels[ch] = null;
  if (cur.gain) {
    const t = ctx.currentTime;
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + FADE);
    setTimeout(() => (cur.el ? cur.el.pause() : cur.stop?.()), FADE * 1000 + 50);
  }
}

function playLoop(ch, id) {
  if (channels[ch]?.id === id) return;
  fadeOut(ch);
  if (id === "none") return;
  const cue = soundList.cues[id];
  if (!cue) return console.warn("unknown sound", id);
  if (cue.off) return; // parked for now, no sound and no caption
  if (cue.synth) {
    channels[ch] = { id, ...startSynth(cue.synth, cue.volume ?? 0.5) };
    return;
  }
  if (!cue.file) {
    channels[ch] = { id, el: null, gain: null };
    caption(cue, true, ch);
    return;
  }
  const el = new Audio(url(cue.file));
  el.loop = cue.loop === true; // music plays once, then silence, unless a cue asks to loop
  if (cue.start) el.currentTime = cue.start;
  const src = ctx.createMediaElementSource(el);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(gain).connect(master);
  gain.gain.linearRampToValueAtTime(cue.volume ?? 0.8, ctx.currentTime + FADE);
  channels[ch] = { id, el, gain, held: muted };
  if (!muted) el.play().catch(() => {});
}

function playOnce(id) {
  const cue = soundList.cues[id];
  if (!cue) return console.warn("unknown sound", id);
  if (cue.synth) {
    return oneShot(cue.synth, cue.volume ?? 0.6);
  }
  if (!cue.file) return caption(cue, false);
  const el = new Audio(url(cue.file));
  if (cue.start) el.currentTime = cue.start;
  const src = ctx.createMediaElementSource(el);
  const gain = ctx.createGain();
  gain.gain.value = cue.volume ?? 1;
  src.connect(gain).connect(master);
  el.play().catch(() => {});
  if (cue.max) {
    // Long takes used as stingers: keep the first "max" seconds, then fade out.
    setTimeout(() => {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.6);
      setTimeout(() => el.pause(), 3000);
    }, cue.max * 1000);
  }
}

// The suitcase: two low detuned sines (a slow beat), a little filtered noise, and on "swell"
// a theremin-like sine with vibrato gliding upward. Levels: on (faint), up (present), swell (ending).
function humTo(level) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (level === "off") {
    if (hum) {
      hum.gain.gain.setTargetAtTime(0, t, 1.2);
      const h = hum;
      setTimeout(() => h.nodes.forEach((n) => n.stop?.()), 6000);
      hum = null;
    }
    return;
  }
  if (!hum) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const a = ctx.createOscillator();
    a.frequency.value = 55;
    const b = ctx.createOscillator();
    b.frequency.value = 55.7;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 180;
    const ng = ctx.createGain();
    ng.gain.value = 0.15;
    a.connect(gain);
    b.connect(gain);
    noise.connect(lp).connect(ng).connect(gain);
    [a, b, noise].forEach((n) => n.start());
    hum = { gain, nodes: [a, b, noise], theremin: null };
  }
  const target = { on: 0.06, up: 0.14, swell: 0.22 }[level] ?? 0.06;
  hum.gain.gain.setTargetAtTime(target, t, 1.5);
  if (level === "swell" && !hum.theremin) {
    const th = ctx.createOscillator();
    th.type = "sine";
    th.frequency.setValueAtTime(330, t);
    th.frequency.exponentialRampToValueAtTime(660, t + 8);
    const vib = ctx.createOscillator();
    vib.frequency.value = 6;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = 8;
    vib.connect(vibAmt).connect(th.frequency);
    const tg = ctx.createGain();
    tg.gain.value = 0;
    tg.gain.linearRampToValueAtTime(0.12, t + 4);
    th.connect(tg).connect(hum.gain);
    th.start();
    vib.start();
    hum.nodes.push(th, vib);
    hum.theremin = th;
  }
}

// Typewriter, made in code: a key is a short filtered noise click with a little thump;
// the return is a longer noise sweep; the bell is two decaying sines.
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  return n;
}
function burst(freq, q, level, decay, offset = 0) {
  const t = ctx.currentTime + offset;
  const n = noise();
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  n.connect(f).connect(g).connect(master);
  n.start(t, Math.random() * 0.4);
  n.stop(t + decay + 0.02);
}
export function typeKey() {
  if (!ctx || muted) return;
  burst(1800 + Math.random() * 1400, 1.2, 0.18, 0.025);
  burst(180 + Math.random() * 60, 2, 0.12, 0.04);
}
export function typeReturn() {
  if (!ctx || muted) return;
  burst(900, 0.8, 0.12, 0.18);
  burst(2600, 1, 0.08, 0.12, 0.05);
}
export function typeBell() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  for (const [fq, lv] of [[2350, 0.05], [3520, 0.025]]) {
    const o = ctx.createOscillator();
    o.frequency.value = fq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(lv, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 1);
  }
}

// ---- Ambience and a few effects made in code (no files): enough for the demo. ----
function filtered(type, freq, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
function loopNoise() {
  const n = noise();
  n.loop = true;
  n.start(0, Math.random() * 0.4);
  return n;
}
function lfo(rate, depth, target) {
  const o = ctx.createOscillator();
  o.frequency.value = rate;
  const g = ctx.createGain();
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  return o;
}
// Repeats fn every min..max seconds while the layer is alive.
function every(min, max, fn, alive) {
  const tick = () => {
    if (!alive.on) return;
    fn();
    alive.t = setTimeout(tick, (min + Math.random() * (max - min)) * 1000);
  };
  alive.t = setTimeout(tick, (min + Math.random() * (max - min)) * 500);
}
function foghorn(out) {
  const t = ctx.currentTime;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.12, t + 0.8);
  g.gain.setValueAtTime(0.12, t + 2.6);
  g.gain.linearRampToValueAtTime(0, t + 4);
  const lp = filtered("lowpass", 500);
  for (const f of [98, 98.6, 196]) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.connect(lp);
    o.start(t);
    o.stop(t + 4.1);
  }
  lp.connect(g).connect(out);
}
const LAYERS = {
  buzz(out) {
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.value = 120;
    const g = ctx.createGain();
    g.gain.value = 0.012;
    o.connect(filtered("bandpass", 240, 3)).connect(g).connect(out);
    o.start();
    return [o, lfo(0.3, 0.006, g.gain)];
  },
  water(out, alive) {
    const n = loopNoise();
    const lp = filtered("lowpass", 400);
    const g = ctx.createGain();
    g.gain.value = 0.35;
    n.connect(lp).connect(g).connect(out);
    every(14, 26, () => foghorn(out), alive);
    return [n, lfo(0.17, 0.25, g.gain), lfo(0.11, 150, lp.frequency)];
  },
  wind(out) {
    const n = loopNoise();
    const bp = filtered("bandpass", 500, 0.7);
    const g = ctx.createGain();
    g.gain.value = 0.3;
    n.connect(bp).connect(g).connect(out);
    return [n, lfo(0.07, 300, bp.frequency), lfo(0.13, 0.15, g.gain)];
  },
  engine(out) {
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = 38;
    const lp = filtered("lowpass", 180);
    const g = ctx.createGain();
    g.gain.value = 0.12;
    o.connect(lp).connect(g).connect(out);
    o.start();
    return [o, lfo(11, 0.05, g.gain), lfo(0.4, 1.5, o.frequency)];
  },
  // distant city at night: a low rumble that swells and settles, no detail
  night(out) {
    const n = loopNoise();
    const lp = filtered("lowpass", 220);
    const g = ctx.createGain();
    g.gain.value = 0.25;
    n.connect(lp).connect(g).connect(out);
    return [n, lfo(0.05, 0.1, g.gain)];
  },
};
function startSynth(spec, volume) {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(master);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + FADE);
  const alive = { on: true };
  const nodes = spec.split("+").flatMap((k) => LAYERS[k](gain, alive));
  const stop = () => {
    alive.on = false;
    clearTimeout(alive.t);
    nodes.forEach((n) => n.stop?.());
  };
  return { el: null, gain, stop };
}
// One-shot effects in code.
function oneShot(kind, volume) {
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(master);
  if (kind === "headlights") {
    // a car approaching out of the fog, and a low brass chord swelling with it
    const n = noise();
    n.loop = true;
    const lp = filtered("lowpass", 120);
    lp.frequency.linearRampToValueAtTime(700, t + 3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
    n.connect(lp).connect(g).connect(out);
    n.start(t);
    n.stop(t + 5.1);
    const blp = filtered("lowpass", 300);
    blp.frequency.linearRampToValueAtTime(1600, t + 2.6);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.09, t + 2.6);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    blp.connect(bg).connect(out);
    for (const f of [73.4, 110, 155.6, 293.7]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f;
      o.connect(blp);
      o.start(t);
      o.stop(t + 4.6);
    }
  } else if (kind === "comic") {
    // two plucks, a little clumsy: up, then a flat drop
    [[392, 0], [277, 0.22]].forEach(([f, d]) => {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.25, t + d);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(out);
      o.start(t + d);
      o.stop(t + d + 0.3);
    });
  }
}

export function handleTag(key, val) {
  if (!ctx) return false;
  if (key === "music") playLoop("music", val);
  else if (key === "amb") playLoop("amb", val);
  else if (key === "sfx") playOnce(val);
  else if (key === "hum") humTo(val);
  else return false;
  return true;
}
