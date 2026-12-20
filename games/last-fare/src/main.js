// The Last Fare player: a landscape visual novel.
// - One stage, 900 logical px tall; its width follows the screen shape (3:2 to 20:9), then the
//   whole stage is scaled to fit the window (screen.js fit), so it reads the same on desktop and
//   on a phone held sideways.
// - The picture fills the stage (crossfade + slow pan between shots); the text box sits over the
//   lower third; choices appear over the picture.
// - Text is Dalva typing her account: letters with key clicks; a tap while she types finishes the
//   beat. Each tap shows the next beat (up to about BEAT characters, never across a shot change).
// - Controls: hide/show the interface (to look at the picture), sound on/off and volume,
//   fullscreen (desktop), menu. No saving: every visit starts at the beginning.
import { Story } from "inkjs";
import shotList from "../shots.json";
import * as compiled from "./generated/index.js";
import { initAudio, handleTag, stopAll, setVolume, getVolume, setMuted, isMuted, typeKey, typeReturn, typeBell } from "./audio.js";
import { fit, goFullscreen, toggleFullscreen, isTouch } from "./screen.js";

const UI = {
  pt: {
    name: "Português",
    presents: "Revista Tal Qual apresenta",
    title: "A Última Corrida",
    episode: "Episódio 1",
    tapToStart: "toque para começar",
    start: "Começar",
    menu: "Menu",
    credits: "Créditos",
    picture: "IMAGEM A GERAR",
    clip: "CLIPE A GERAR",
    hide: "Esconder textos",
    full: "Tela cheia",
    sound: "Som",
    soundOn: "Som ligado",
    soundOff: "Sem som",
    soon: "em breve",
  },
  en: {
    name: "English",
    presents: "Revista Tal Qual presents",
    title: "The Last Fare",
    episode: "Episode 1",
    tapToStart: "tap to start",
    start: "Start",
    menu: "Menu",
    credits: "Credits",
    picture: "PICTURE TO MAKE",
    clip: "CLIP TO MAKE",
    hide: "Hide the text",
    full: "Fullscreen",
    sound: "Sound",
    soundOn: "Sound on",
    soundOff: "Muted",
    soon: "soon",
  },
};

const OLD_SAVE = "lf-save-v1"; // saving was dropped (2026-12-06): clear leftovers
localStorage.removeItem(OLD_SAVE);
const BEAT = 400; // characters per tap at most; the box size usually decides first (fits)
const CPS = 45; // typing speed, letters per second
const SHOW_PROMPTS = new URLSearchParams(location.search).has("prompts");
const NAMES = { dalva: "Dalva", aurelio: "Aurélio" };
const fill = (s) => (s || "").replace(/\{(\w+)\}/g, (m, k) => NAMES[k] || m);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// art/, audio/ and video/ are in the media bucket (vite.config.js)
const url = (f) => import.meta.env.MEDIA + f.replace(/^\//, "");

const stage = document.getElementById("stage");
fit(stage);

let lang = "pt";
let ui = UI.pt;
let story = null;
let el = {}; // the game screen's elements
let pending = null; // a line whose cutscene/clip tag waits for the next tap
let shotId = null;
let musicId = null;
let history = []; // [{ text, cls }]
let taps = 0;
let lines = 0;
Object.defineProperty(window, "__taps", { get: () => ({ taps, lines }) });

// ---------- screens ----------

function splash() {
  stage.innerHTML = `
    <section class="cover">
      <div class="cover-art" style="background-image:url('${url("art/key-art.jpg")}')"></div>
      <div class="cover-text">
        <p class="kicker">Revista Tal Qual</p>
        <h1>A Última Corrida</h1>
        <p class="sub">The Last Fare</p>
        <p class="blink">toque para começar · tap to start</p>
      </div>
    </section>`;
  stage.onclick = () => {
    stage.onclick = null;
    initAudio(lang, null);
    handleTag("music", "title");
    musicId = "title";
    menu();
  };
}

function menu() {
  stage.innerHTML = `
    <section class="cover">
      <div class="cover-art" style="background-image:url('${url("art/key-art.jpg")}')"></div>
      <div class="cover-text">
        <p class="kicker">${ui.presents}</p>
        <h1>${ui.title}</h1>
        <p class="sub">${ui.episode}</p>
        <div class="menu"></div>
        ${volumeHtml()}
      </div>
    </section>`;
  const box = stage.querySelector(".menu");
  const add = (label, fn, disabled = false) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.disabled = disabled;
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
    };
    box.append(b);
  };
  for (const [code, t] of Object.entries(UI)) {
    add(compiled[code] ? `${ui.start} · ${t.name}` : `${t.name} (${t.soon})`, () => setLang(code) || play(), !compiled[code]);
  }
  // the credits page goes full screen on its own start tap
  add(ui.credits, () => (location.href = "credits.html"));
  wireVolume(stage.querySelector(".volume"));
}

// Sound control: one speaker button like the others; it opens a small panel with the
// on/off switch and the level slider. A tap anywhere else closes it.
function volumeHtml() {
  return `<div class="volume">
    <button class="b-sound" title="${ui.sound}"></button>
    <div class="vol-panel" hidden>
      <button class="b-mute"></button>
      <input type="range" min="0" max="1" step="0.05" value="${getVolume()}">
    </div></div>`;
}
function wireVolume(box) {
  const open = box.querySelector(".b-sound");
  const panel = box.querySelector(".vol-panel");
  const mute = box.querySelector(".b-mute");
  const range = box.querySelector("input");
  const show = () => {
    open.textContent = isMuted() ? "🔇" : "🔊";
    mute.textContent = isMuted() ? `🔇 ${ui.soundOff}` : `🔊 ${ui.soundOn}`;
    box.classList.toggle("muted", isMuted());
  };
  box.onclick = (e) => e.stopPropagation();
  // a tap outside closes the panel and does nothing else (it doesn't advance the story)
  const outside = (e) => {
    if (box.contains(e.target)) return;
    e.stopPropagation();
    e.preventDefault();
    toggle(false);
  };
  const toggle = (on) => {
    panel.hidden = !on;
    if (on) document.addEventListener("click", outside, true);
    else document.removeEventListener("click", outside, true);
  };
  open.onclick = () => toggle(panel.hidden);
  mute.onclick = () => {
    setMuted(!isMuted());
    show();
  };
  range.oninput = () => {
    setVolume(Number(range.value));
    show();
  };
  show();
}

function setLang(code) {
  lang = code;
  ui = UI[code];
  document.documentElement.lang = code === "pt" ? "pt-BR" : "en";
}

function play() {
  story = new Story(compiled[lang]);
  pending = null;
  history = [];
  taps = 0;
  lines = 0;
  stopTyping();
  stage.innerHTML = `
    <section class="game">
      <div class="pic"></div>
      <div class="captions"></div>
      <div class="hud">
        <button class="b-hide" title="${ui.hide}">👁</button>
        ${volumeHtml()}
        <button class="b-full" title="${ui.full}">⛶</button>
        <button class="b-menu" title="${ui.menu}">✕</button>
      </div>
      <div class="box"><div class="text"></div><div class="text measure" aria-hidden="true"></div><div class="hint">▼</div></div>
      <div class="choices"></div>
    </section>`;
  el = Object.fromEntries(
    ["pic", "captions", "box", "text", "measure", "hint", "choices"].map((k) => [k, stage.querySelector("." + k)]),
  );
  initAudio(lang, el.captions);
  const game = stage.querySelector(".game");
  const hud = stage.querySelector(".hud");
  hud.onclick = (e) => e.stopPropagation();
  wireVolume(hud.querySelector(".volume"));
  // hide the interface to look at the picture; any tap brings it back
  hud.querySelector(".b-hide").onclick = () => game.classList.add("clean");
  hud.querySelector(".b-full").onclick = toggleFullscreen;
  if (isTouch) hud.querySelector(".b-full").hidden = true; // phones go fullscreen by themselves
  hud.querySelector(".b-menu").onclick = () => {
      stopTyping();
    menu();
  };
  game.onclick = () => {
    if (game.classList.contains("clean")) return game.classList.remove("clean");
    step();
  };

  {
    if (musicId !== "title") handleTag("music", "title");
    step();
  }
}

// ---------- pictures ----------

function showShot(id, isClip, instant = false) {
  const s = shotList.shots[id];
  shotId = id;
  const layer = document.createElement("div");
  layer.className = "shot" + (instant ? " in" : "");
  if (s?.video) {
    layer.innerHTML = `<video src="${esc(url(s.video))}" autoplay muted playsinline></video>`;
  } else if (s?.image) {
    layer.innerHTML = `<img src="${esc(url(s.image))}" alt="">`;
    layer.classList.add("kb", `kb${Math.floor(Math.random() * 4)}`); // slow pan/zoom, varied
  } else {
    layer.classList.add("placeholder", isClip ? "is-clip" : "is-pic");
    const detail = SHOW_PROMPTS && s ? `<p class="prompt">${esc(fill(isClip ? s.motion || s.first_frame : s.prompt))}</p>` : "";
    layer.innerHTML = `
      <div class="ph-label">${isClip ? "▶ " + ui.clip : ui.picture}</div>
      <div class="ph-id">${esc(id)}</div>
      <div class="ph-framing">${esc(s?.framing || "")}</div>${detail}`;
  }
  el.pic.append(layer);
  requestAnimationFrame(() => layer.classList.add("in"));
  // drop older layers once the new one has faded in
  const old = [...el.pic.children].slice(0, -1);
  setTimeout(() => old.forEach((o) => o.remove()), 900);
}

// ---------- text ----------

let typing = []; // [{ p, text, i }]
let typer = null;
let onTyped = null;

function addLine(line, cls = "") {
  lines++;
  history.push({ text: line, cls });
  const p = document.createElement("p");
  if (cls) p.className = cls;
  p.classList.add("typing");
  el.text.append(p);
  typing.push({ p, text: line, i: 0 });
  if (!typer) typer = setInterval(typeTick, 1000 / CPS);
}

function typeTick() {
  const cur = typing[0];
  if (!cur) return doneTyping();
  const ch = cur.text[cur.i++];
  cur.p.textContent = cur.text.slice(0, cur.i);
  if (ch && ch !== " ") typeKey();
  if (cur.i >= cur.text.length) {
    cur.p.classList.remove("typing");
    typing.shift();
    if (typing.length) typeReturn();
    else {
      typeBell();
      return doneTyping();
    }
  }
}

function stopTyping() {
  if (typer) clearInterval(typer);
  typer = null;
  typing = [];
  onTyped = null;
}

function doneTyping() {
  for (const t of typing) {
    t.p.textContent = t.text;
    t.p.classList.remove("typing");
  }
  const f = onTyped;
  stopTyping();
  f?.();
}

function render(line, tags) {
  for (const tag of tags) {
    const [key, ...rest] = tag.split(":");
    const k = key.trim();
    const val = rest.join(":").trim();
    if (k === "cutscene") showShot(val, false);
    else if (k === "clip") showShot(val, true);
    else if (k === "music") {
      musicId = val === "none" ? null : val;
      handleTag(k, val);
    } else handleTag(k, val);
  }
  if (line) addLine(line, tags.some((t) => t.trim() === "end") ? "end" : "");
}

// ---------- flow ----------

function step() {
  if (typing.length) return doneTyping();
  if (el.choices.childElementCount) return;
  if (!story.canContinue && !pending) return;
  taps++;
  goFullscreen(); // phones: needs a tap, and works only from a finger lift (screen.js)
  el.text.innerHTML = "";
  el.measure.innerHTML = "";
  el.hint.hidden = true;
  let shown = 0;
  let ended = false; // a "# beat" line closes the tap
  if (pending) {
    fits(pending.line);
    render(pending.line, pending.tags);
    shown += pending.line.length;
    ended = pending.tags.some((t) => t.trim() === "beat");
    pending = null;
  }
  while (!ended && story.canContinue && shown < BEAT) {
    const line = story.Continue().trim();
    const tags = [...story.currentTags];
    const newShot = tags.some((t) => /^(cutscene|clip)\s*:/.test(t.trim()));
    // a new shot, or a line that would overflow the box, waits for the next tap
    if (shown > 0 && (newShot || (line && !fits(line)))) {
      pending = { line, tags };
      break;
    }
    if (shown === 0) fits(line);
    render(line, tags);
    shown += line.length;
    if (tags.some((t) => t.trim() === "beat")) break; // the writer ended the beat here (punchline, turn)
  }
  if (typing.length) onTyped = afterBeat;
  else afterBeat();
}

// Adds the line to the hidden copy of the text box; false (and removed) if it would overflow.
function fits(line) {
  const p = document.createElement("p");
  p.textContent = line;
  el.measure.append(p);
  if (el.measure.scrollHeight <= el.text.clientHeight + 2) return true;
  p.remove();
  return false;
}

function afterBeat() {
  if (story.canContinue || pending) {
    el.hint.hidden = false;
    return;
  }
  showChoices();
}


function showChoices() {
  el.hint.hidden = true;
  el.choices.innerHTML = "";
  const list = story.currentChoices;
  if (list.length) {
    for (const c of list) {
      button(c.text, () => {
        history.push({ text: "› " + c.text, cls: "chosen" });
        el.choices.innerHTML = "";
        story.ChooseChoiceIndex(c.index);
        step();
      });
    }
  } else {
    // the episode is over: the credits, or back to the title
    button(ui.credits, () => {
      stopAll();
      location.href = "credits.html"; // relative: works at / locally and at /last-fare/ on jaime
    });
    button(ui.menu, () => menu());
  }
}

function button(label, fn) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = (e) => {
    e.stopPropagation();
    fn();
  };
  el.choices.append(b);
}



document.addEventListener("keydown", (e) => {
  if (!el.text?.isConnected) return;
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    step();
  }
});

splash();
