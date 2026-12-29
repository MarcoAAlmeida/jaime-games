// Loads and starts Pulp Fight: IKEMEN GO compiled to WebAssembly (the fiiight port).
//
// Two files in the media bucket (game.json "media"), made in the pulp-fight repo by scripts/pulp.py:
//   ikemen.wasm.gz  the engine
//   content.zip     the game: menus, fighters, stages, music. Read in pieces with range requests.
//
// Before the start button: the engine and the menus download, and the engine starts behind the
// cover (seconds of work that freeze the page), then waits there. Everything else downloads in the
// background into Cache Storage, while the player is already in the menus; a file the engine needs
// sooner is fetched right away. The next visit finds it all there.
const MEDIA = import.meta.env.MEDIA;
const BASE = import.meta.env.BASE_URL;
const CACHE = `pulp-fight ${MEDIA}`;
// Needed to reach the title screen. The engine reads every fighter's and stage's art while it starts,
// one file after another: downloading them here is quicker, and the bar shows it.
const FIRST = [/^(data|font|external|save)\//i, /^(chars|stages)\/(?!.*(intro|ending)\.).*\.(def|cns|air|sff)$/i];
const NEXT = ["sound/pulp-", "sound/soundfont", "chars/dalva", "chars/", "stages/", "sound/"]; // then in this order

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia("(pointer: coarse)").matches;
const MB = (n) => (n / 1e6).toFixed(0);

window.__ikemenBootLog = []; // the engine's messages (fs-shim.js)

$("moves").textContent = isTouch
  ? "Pad to move · X Y Z punch · A B C kick · START for menus, punch or kick to pick a fighter"
  : "Arrows to move · A S D punch · Z X C kick · Enter for menus, punch or kick to pick a fighter · Esc to go back";

let failed = false;
function fail(err) {
  failed = true;
  console.error(err);
  $("loading").hidden = false;
  $("start").hidden = true;
  $("status").textContent = "The game stopped. Reload the page to try again.";
  $("error").hidden = false;
  $("error").textContent = `${err?.message ?? err}\n\n${window.__ikemenBootLog.slice(-12).join("\n")}`;
}

// The engine draws one picture per requestAnimationFrame, so holding its request pauses the game:
// behind the cover, and while a phone is held upright.
const upright = matchMedia("(orientation: portrait) and (pointer: coarse)");
const browserFrame = window.requestAnimationFrame.bind(window);
let started = false, held = [], drawn = 0, onReady;
const ready = new Promise((ok) => { onReady = ok; });
const paused = () => (!started && drawn >= 5) || (started && upright.matches);
function gate() {
  window.requestAnimationFrame = (fn) => {
    if (paused()) { held.push(fn); onReady(); return 0; }
    return browserFrame((t) => { drawn++; fn(t); });
  };
}
function resume() {
  if (paused()) return;
  for (const fn of held.splice(0)) window.requestAnimationFrame(fn);
}
upright.addEventListener("change", resume);

const script = (name) => new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = BASE + name;
  s.onload = ok;
  s.onerror = () => no(new Error(`${name} did not load`));
  document.head.append(s);
});

/** The engine, compiled while it downloads. */
async function engine(go, onBytes) {
  const url = `${MEDIA}ikemen.wasm.gz`;
  const cache = await globalThis.caches?.open(CACHE).catch(() => null);
  let res = await cache?.match(url).catch(() => null);
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error(`the engine did not download (${res.status})`);
    cache?.put(url, res.clone()).catch(() => {}); // full or not allowed: just not kept
  }
  let done = 0;
  const total = Number(res.headers.get("content-length")) || 6e6;
  const count = new TransformStream({ transform(chunk, out) { done += chunk.length; onBytes(done, Math.max(total, done)); out.enqueue(chunk); } });
  const wasm = new Response(res.body.pipeThrough(count).pipeThrough(new DecompressionStream("gzip")), { headers: { "content-type": "application/wasm" } });
  const { instance } = await WebAssembly.instantiateStreaming(wasm, go.importObject);
  onBytes(1, 1);
  return instance;
}

/** Saved settings win over the game's own: forget them once when a new default must reach everyone. */
const SETTINGS = "2"; // 2: music off
function newDefaults() {
  try {
    if (localStorage.getItem("pulp-fight settings") === SETTINGS) return;
    for (const k of Object.keys(localStorage)) if (k.endsWith("/ikemen/save/config.ini")) localStorage.removeItem(k);
    localStorage.setItem("pulp-fight settings", SETTINGS);
  } catch { /* no storage: nothing was saved */ }
}

async function load() {
  newDefaults();
  if (!await globalThis.caches?.has(CACHE).catch(() => false)) {
    $("wait").textContent = "The first visit downloads the whole game, so it can take a minute or more. Next time is quicker.";
    $("wait").hidden = false;
  }
  // earlier versions of the game are no use any more
  globalThis.caches?.keys().then((keys) => keys.filter((k) => k.startsWith("pulp-fight ") && k !== CACHE).forEach((k) => caches.delete(k))).catch(() => {});
  globalThis.__fsCacheName = CACHE;
  await script("wasm_exec.js");
  await script("fs-shim.js");

  const part = { engine: [0, 6e6], menus: [0, 157e6] };
  const show = (name) => (done, total) => {
    if (failed) return;
    part[name] = done === 1 && total === 1 ? [part[name][1], part[name][1]] : [done, total];
    const [d, t] = Object.values(part).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
    $("bar").style.width = `${(100 * d) / t}%`;
    $("track").ariaValueNow = Math.round((100 * d) / t);
    $("status").textContent = `Loading ${MB(d)} of ${MB(t)} MB`;
  };
  const go = new globalThis.Go();
  go.argv = ["ikemen"];
  const menus = async () => {
    await globalThis.mountZipIndex(`${MEDIA}content.zip`, "/ikemen");
    await globalThis.prefetchLazy("/ikemen", FIRST, show("menus"));
  };
  const [instance] = await Promise.all([engine(go, show("engine")), menus()]);
  return { go, instance };
}

function startButton() {
  $("track").hidden = true;
  $("status").hidden = true;
  $("wait").hidden = true;
  $("start").hidden = false;
  $("start").focus();
  // The engine listens for keys on the page: the press that starts the game must not reach it.
  for (const e of ["keydown", "keyup"]) $("start").addEventListener(e, (ev) => ev.stopPropagation());
  // One press gives sound, fullscreen and landscape: browsers allow them only from a press.
  return new Promise((ok) => $("start").addEventListener("click", ok, { once: true }));
}

/** Android only: an iPhone needs the home screen icon. Portrait is covered by #rotate. */
async function goFullscreen() {
  if (!isTouch || document.fullscreenElement) return;
  try {
    if (document.fullscreenEnabled) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await screen.orientation?.lock?.("landscape");
  } catch { /* not supported here */ }
}

function downloadRest() {
  $("background").hidden = false;
  return globalThis.cacheLazy("/ikemen", NEXT, (done, total) => { $("background").firstElementChild.style.width = `${(100 * done) / total}%`; })
    .finally(() => { $("background").hidden = true; });
}

/** ?fps in the address: frames per second in the corner, and the last 60 seconds in window.__fps */
function countFrames() {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:50;background:#000c;color:#facc28;font:700 16px monospace;padding:2px 8px;pointer-events:none";
  document.body.append(box);
  window.__fps = [];
  let frames = 0, slowest = 0, last = performance.now(), before = last;
  browserFrame(function frame(now) {
    frames++;
    slowest = Math.max(slowest, now - before);
    before = now;
    if (now - last >= 1000) {
      const fps = Math.round((frames * 1000) / (now - last));
      window.__fps = [...window.__fps.slice(-59), fps];
      box.textContent = `${fps} fps, longest ${Math.round(slowest)} ms`;
      frames = slowest = 0;
      last = now;
    }
    browserFrame(frame);
  });
}

async function main() {
  const { go, instance } = await load();
  $("status").textContent = "Almost there: starting the engine. The page may seem stuck for a few seconds.";
  $("track").classList.add("busy");
  await new Promise((ok) => setTimeout(ok, 60)); // show that before the page freezes
  globalThis.process.chdir("/ikemen");
  let code = 0;
  go.exit = (c) => { code = c; };
  gate();
  go.run(instance).then(() => {
    if (code) throw new Error(`the engine stopped (${code})`);
    location.reload(); // left the game: back to the cover
  }).catch(fail);
  await ready;

  window.__pulpFightRest = downloadRest(); // goes on while the start button waits
  await startButton();
  goFullscreen();
  const sound = () => window.__ikemenResumeAudio?.();
  sound();
  for (const e of ["pointerup", "touchend", "keydown"]) addEventListener(e, sound);
  addEventListener("touchend", goFullscreen); // again on later taps, in case the player left fullscreen
  if (new URLSearchParams(location.search).has("fps")) countFrames();
  await script("touch.js");
  $("loading").hidden = true;
  started = true;
  resume();
}

main().catch(fail);
