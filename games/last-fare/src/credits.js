// Standalone end credits: the montage video under an old-style roll.
// The roll is driven by the video's clock (not a CSS animation), so pause, seek and stalls keep
// names and pictures in step. It runs from ROLL_FROM to ROLL_TO seconds; at COLOUR_AT the
// greyed montage turns back to colour for the finale (the cab-back sequence and the push-in).
// ?video: the montage alone, in colour, no roll.
import { fit, toggleFullscreen } from "./screen.js";

const ROLL_FROM = 1.5;
const ROLL_TO = 60; // FIM leaves the screen as the reel ends; the finale plays without text
const COLOUR_AT = 60;

const stage = document.getElementById("stage");
const bg = document.getElementById("bg");
const roll = document.getElementById("roll");
const start = document.getElementById("start");
const plain = new URLSearchParams(location.search).has("video");
bg.src = import.meta.env.MEDIA + "video/credits.mp4"; // in the media bucket (vite.config.js)
bg.volume = 0.5; // the jazz is mastered hot: half volume (Marco, 2026-12-06)
fit(stage);
if (plain) stage.classList.add("plain");

// role, then names; "cast" rows are [character, actor]
const CREDITS = [
  { title: "A Última Corrida", sub: "Episódio 1" },
  { role: "Elenco", cast: [["Dalva", "Nina Velásquez"], ["A mala", "ela mesma"], ["O carro preto", "ele mesmo"]] },
  { role: "Com", names: ["Aurélio, o passageiro", "Sargento Moura"] },
  { role: "Locações", names: ["o cais, armazém sete", "a avenida do porto", "Hotel Avenida", "a ponte", "a garagem da companhia"] },
  { role: "Roteiro", names: ["escrito em ink", "lido por inkjs"], note: "864 caminhos testados, cerca de mil palavras por corrida" },
  { role: "Imagens", names: ["Qwen-Image-Edit 2511", "em ComfyUI"] },
  { role: "Pressa", names: ["Lightning"], note: "um LoRA destilado: 4 passos em vez de dezenas" },
  { role: "Estilo", names: ["SDXL 1.0 com Pulp Cover Art"], note: "um LoRA de capas de revista pulp" },
  { role: "Semelhança", names: ["IP-Adapter Plus"], note: "um rosto de referência, sem treino nenhum" },
  { fine: "No storyboard, Dalva parecia três mulheres diferentes. Então ensinamos o rosto dela ao modelo: um LoRA, um ajuste pequeno treinado por cima do Qwen-Image-Edit, que muda poucos pesos e aprende uma coisa só." },
  { role: "O rosto de Dalva", names: ["LoRA “dalvanina”"] },
  { role: "Retratos", names: ["23 escolhidos à mão", "e os seus espelhos: 46 pares"] },
  { role: "Foto de referência", names: ["uma só, repetida 46 vezes"] },
  { role: "Ajuste", names: ["rank 16, 500 passos", "taxa de aprendizado 1e-4", "AdamW de 8 bits"] },
  { role: "Precisão", names: ["pesos em float8", "imagens de 512 a 768 pixels"] },
  { role: "Treino", names: ["ai-toolkit", "numa A40 de 48 GB"] },
  { role: "Música", names: ["ACE-Step 1.5"], note: "tema de Dalva, o carro preto, e este jazz: tomada C4, semente 83" },
  { role: "Efeitos sonoros", names: ["BigSoundBank", "gravações de Joseph Sardin, CC0"] },
  { role: "Máquina de escrever, mala e teremim", names: ["sintetizados em Web Audio"] },
  { role: "Montagem", names: ["Python, Pillow e ffmpeg"], note: "720 imagens, 12 por segundo" },
  { role: "Player", names: ["JavaScript e Vite"] },
  { role: "Placas de vídeo", names: ["RunPod"] },
  { role: "Exibição", names: ["Cloudflare Workers", "jaime.stream"] },
  { role: "Assistente de produção", names: ["Claude Code"] },
  { role: "Agradecimentos", names: ["à névoa, que cobriu os erros de continuidade", "ao sargento Moura, que anotou a placa"] },
  { role: "Direção", names: ["Marco"] },
  { fine: "Os personagens e acontecimentos desta história são fictícios. Nenhum táxi foi ferido durante as filmagens. A mala passa bem." },
  { role: "Bigodes", names: ["vários"], note: "a seguir" },
  { end: "FIM" },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
roll.innerHTML = CREDITS.map((c) => {
  if (c.title) return `<p class="title">${esc(c.title)}</p><p class="sub">${esc(c.sub)}</p>`;
  if (c.fine) return `<div class="block"><p class="fine">${esc(c.fine)}</p></div>`;
  if (c.end) return `<div class="block"><p class="end">${esc(c.end)}</p></div>`;
  let h = `<div class="block"><p class="role">${esc(c.role)}</p>`;
  if (c.cast) h += `<div class="cast">${c.cast.map(([a, b]) => `<span>${esc(a)}</span><span>·</span><span>${esc(b)}</span>`).join("")}</div>`;
  if (c.names) h += c.names.map((n) => `<p class="name">${esc(n)}</p>`).join("");
  if (c.note) h += `<p class="note">${esc(c.note)}</p>`;
  return h + "</div>";
}).join("");

// from just below the stage to just above it
function place() {
  const t = bg.currentTime;
  const k = Math.min(1, Math.max(0, (t - ROLL_FROM) / (ROLL_TO - ROLL_FROM)));
  const H = stage.clientHeight;
  const y = H - k * (H + roll.offsetHeight);
  roll.style.transform = `translateY(${y}px)`;
  bg.classList.toggle("colour", t >= COLOUR_AT);
  requestAnimationFrame(place); // always follow the video clock (play, pause, seek)
}
requestAnimationFrame(place);

// full screen on every device: the tap on "Créditos" is the gesture browsers require
function enterFullscreen() {
  if (document.fullscreenElement) return;
  document.documentElement.requestFullscreen?.({ navigationUI: "hide" })
    .then(() => screen.orientation?.lock?.("landscape"))
    .catch(() => {}); // iPhone Safari can't: the page still fills the window
}
const fs = document.getElementById("fs");
fs.onclick = (e) => { e.stopPropagation(); toggleFullscreen(); };
document.addEventListener("fullscreenchange", () => fs.classList.toggle("on", !!document.fullscreenElement));
addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") toggleFullscreen(); });

start.onclick = () => {
  enterFullscreen();
  start.hidden = true;
  bg.currentTime = 0;
  bg.play();
};
const back = document.getElementById("back");
bg.onended = () => { start.textContent = "↺ De novo"; start.hidden = false; back.hidden = false; };
// tap the picture to pause or resume
bg.onclick = () => (bg.paused ? bg.play() : bg.pause());
