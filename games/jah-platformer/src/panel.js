// The control panel (Tweakpane), in tabs: Music, Player, Debug.
// Settings worth keeping (volume, mute, track, autoplay) are remembered in localStorage.
import { Pane } from 'tweakpane';
import { PLAYER } from './config.js';

const KEY = 'jah-game-settings';

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: just don't remember */
  }
}

export function createPanel({ music, player, debug }) {
  const saved = loadSettings();
  const settings = {
    track: saved.track ?? music.tracks[0]?.id,
    volume: saved.volume ?? 0.6,
    muted: saved.muted ?? false,
    autoplay: saved.autoplay ?? true,
  };
  music.setVolume(settings.volume);
  music.setMuted(settings.muted);
  music.current = settings.track;
  const save = () => saveSettings(settings);

  const pane = new Pane({ title: 'jah', container: document.getElementById('panel') });
  const tabs = pane.addTab({ pages: [{ title: 'Music' }, { title: 'Player' }, { title: 'Debug' }] });
  const [mt, pt, dt] = tabs.pages;

  // Music
  const status = { now: 'stopped (click Play, or press any key)', credit: '' };
  const credit = () => {
    const t = music.tracks.find((x) => x.id === settings.track);
    status.credit = t ? `${t.author} · ${t.license}` : '';
  };
  credit();
  const options = Object.fromEntries(music.tracks.map((t) => [t.title, t.id]));
  mt.addBinding(settings, 'track', { label: 'track', options }).on('change', async () => {
    credit();
    save();
    if (music.playing) await play();
  });
  const play = async () => {
    status.now = 'loading…';
    await music.play(settings.track);
    status.now = music.error ? `error: ${music.error}` : `playing ${settings.track}`;
  };
  mt.addButton({ title: 'Play' }).on('click', play);
  mt.addButton({ title: 'Stop' }).on('click', () => {
    music.stop();
    status.now = 'stopped';
  });
  mt.addBinding(settings, 'volume', { min: 0, max: 1, step: 0.01 }).on('change', () => {
    music.setVolume(settings.volume);
    save();
  });
  mt.addBinding(settings, 'muted', { label: 'mute' }).on('change', () => {
    music.setMuted(settings.muted);
    save();
  });
  mt.addBinding(settings, 'autoplay', { label: 'autoplay' }).on('change', save);
  mt.addBinding(status, 'now', { readonly: true, label: 'status' });
  mt.addBinding(status, 'credit', { readonly: true, label: 'credit' });

  // Player: live tuning of config.js numbers (copy good values back into config.js)
  const tune = [
    ['runSpeed', 40, 300], ['jumpSpeed', 200, 700], ['gravity', 400, 2500],
    ['dashSpeed', 100, 600], ['dashTime', 0.05, 0.5], ['coyoteTime', 0, 0.3], ['jumpBuffer', 0, 0.3],
  ];
  for (const [k, min, max] of tune) pt.addBinding(PLAYER, k, { min, max });
  pt.addButton({ title: 'Log values' }).on('click', () => console.log(JSON.stringify(PLAYER, null, 2)));

  // Debug
  dt.addBinding(debug, 'hitboxes').on('change', () => (player.hitbox.visible = debug.hitboxes));
  dt.addBinding(player, 'state', { readonly: true });
  dt.addBinding(player, 'x', { readonly: true, format: (v) => v.toFixed(0) });
  dt.addBinding(player, 'y', { readonly: true, format: (v) => v.toFixed(0) });
  dt.addButton({ title: 'Respawn' }).on('click', () => player.respawn());

  // Autoplay: the first key or click unlocks audio and starts the track
  const first = async (e) => {
    if (e.target.closest?.('#panel')) return; // clicks on the panel handle themselves
    removeEventListener('keydown', first);
    removeEventListener('pointerdown', first);
    if (settings.autoplay && !music.playing) await play();
  };
  addEventListener('keydown', first);
  addEventListener('pointerdown', first);

  setInterval(() => pane.refresh(), 200);
  return pane;
}
