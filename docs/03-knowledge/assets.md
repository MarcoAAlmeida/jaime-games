# Free game assets

Licences checked on each pack's own page on 2026-12-15. For the Kenney
and ship packs only the preview images were seen, not the full downloads:
read the licence file in the zip when you first use one.

Keep one art style per game. Kenney's pieces are smooth and cartoonish;
the ship sets are pixel art.

## CC0 (any use, no credit needed)

| Pack | Contents | Good for |
| --- | --- | --- |
| [Kenney Board Game Pack](https://kenney.nl/assets/boardgame-pack) | 490 assets: pawns, chips, dice, cards | Pieces for most games |
| [Kenney Board Game Icons](https://kenney.nl/assets/board-game-icons) | 250 one-colour icons: pawns, chess pieces, dice, flags, arrows, hourglass | Buttons, turn and status markers |
| [Kenney Board Game Info](https://kenney.nl/assets/board-game-info) | 280 badges: players, duration, age | The games list |
| [Kenney Playing Cards](https://kenney.nl/assets/playing-cards-pack) | 270 assets, pixel art | Card games |
| [Kenney Domino Pack](https://kenney.nl/assets/domino-pack) | 30 assets, 5 themes | Dominoes |
| [Kenney UI Pack](https://kenney.nl/assets/ui-pack) | 430 assets: buttons, panels, sliders | Game UI |
| [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) | 50 sounds: cards, dice, chips | Moves |
| [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds) | 100 sounds | Buttons, feedback |
| [Kenney Pirate Pack](https://kenney.nl/assets/pirate-pack) | 190 assets, top-down ships and tiles | Battleship, cartoon style |
| [Sea Warfare Set](https://opengameart.org/content/sea-warfare-set-ships-and-more) (Lowder2) | Top-down pixel art ships: carrier, battleship, submarine and more | Battleship, pixel style |
| [Isometric Chess](https://screamingbrainstudios.itch.io/isometric-chess) (Screaming Brain Studios) | Pieces and boards | Chess |
| [Voxel Board Games](https://kytric.itch.io/board-game-assets) (Kytric) | 3D voxel models | 3D games |

| [Kenney Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | 70 sounds: explosions, engines, lasers | Action |
| [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) | 130 sounds: wood, metal, glass, steps | Pieces landing, hits |
| [Tiny Naval Battle Sounds](https://opengameart.org/content/tiny-naval-battle-sounds-set) (qubodup) | Cannon, metal explosion, water impacts | Naval Battle |
| [40 CC0 water sounds](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) (rubberduck) | Splashes, bubbles, rain | Water |

## In use

All CC0, in `public/naval-battle/`:

- Ships, from the Sea Warfare Set: battleship, cruiser and submarine are
  cut from `Display.png`, where the guns are already mounted; the patrol
  boat is `ShipPatrolHull.png`.
- `shot`, `splash`, `hit`, from Tiny Naval Battle Sounds (version 2):
  `GunShot`, `WaterSurfaceExplosion06`, `ExplosionMetal`.
- `sink`, from Kenney Sci-Fi: `explosionCrunch_004`.
- `ready`, `win`, `lose`, from Kenney Interface: `drop_002`,
  `confirmation_002`, `error_003`.

Sounds are short mono WAV files, because Ogg is not safe on every iPhone.

## Sound libraries

Checked on 2026-12-23 for Attrition (slice 3b, sound).

| Source | Licence | Access | Notes |
| --- | --- | --- | --- |
| [BigSoundBank](https://bigsoundbank.com/licenses.html) (Joseph Sardin) | CC0; each sound's page says "CC0 (public domain): Free and royalty-free"; credit optional ("Additional sounds: Joseph SARDIN - BigSoundBank.com") | MP3s download directly (`/UPLOAD/mp3/<id>.mp3`); its HTML pages refuse plain scripts but open in a browser | Little military: no artillery, shell whistle, machine gun or battle ambience. Its "explosions" are a bird-scaring gas cannon at 10–250 m |
| [Freesound](https://freesound.org/help/faq/), CC0 filter only | Per sound: check each sound's own licence (`scripts/freesound.mjs` refuses anything but CC0) | Originals need a signed-in account; through the API, OAuth2 with PKCE (`scripts/freesound.mjs`, credentials in the gitignored `localdev/.env`) | Where the military sounds are (craigsmith's series especially) |
| [Sonniss #GameAudioGDC bundles](https://sonniss.com/gdc-bundle-license/) | Not CC0: royalty-free, commercial use, no credit; raw files may not be redistributed; no AI training | Direct zips, 9–48 GB a year | Not used: a web game serves its files at public URLs, close to redistribution, and the downloads are huge |

### In use: Attrition

All CC0. Each cut, with its source id, is in `games/attrition/sounds.json`,
made by `games/attrition/scripts/cut-sounds.mjs` (Web Audio in Chromium: cut,
mono, resampled, faded, peak-normalised, 16-bit WAV). One-shots are in
`games/attrition/public/sounds/`; the loops (front, wind, fire) in the media
bucket under `sounds/`.

| Use | Source |
| --- | --- |
| Gun launch | Freesound [486027](https://freesound.org/s/486027/) "R12-31-Artillery Guns Firing" (craigsmith) |
| Incoming whistle | Freesound [241839](https://freesound.org/s/241839/) "Incoming mortar 2", [241838](https://freesound.org/s/241838/) "Incoming mortar 3" (Zagge28) |
| Near impacts | Freesound [674897](https://freesound.org/s/674897/) "S18-01 Incoming shells; explosions" (craigsmith) |
| Far impacts | BigSoundBank [s1023](https://bigsoundbank.com/explosion-far-away-s1023.html) "Explosion far Away #1", [s1806](https://bigsoundbank.com/explosion-far-away-2-s1806.html) "Explosion far away #2" |
| Front, small arms | Freesound [855244](https://freesound.org/s/855244/) "Distant Gunfire 3" (qubodup), [384714](https://freesound.org/s/384714/) "Distant Gunshot 4 (Mono)" (morganpurkis) |
| Front, far off (loop) | Freesound [479568](https://freesound.org/s/479568/) "R22-07-Big Battle Ambience" (craigsmith) |
| Desert wind (loop) | Freesound [402710](https://freesound.org/s/402710/) "Desert wind stereo" (KasDonatov), mixed to mono |
| Burning depot (loop) | BigSoundBank [s3322](https://bigsoundbank.com/fire-foley-s3322.html) "Fire, Foley" (Joseph Sardin & Axeline T.) |
| Radio key-up | BigSoundBank [s0589](https://bigsoundbank.com/walkie-talkie-start-s0589.html) "Walkie talkie: Start" |
| Interface | Kenney Interface Sounds 1.0 (`License.txt` in the zip: CC0): `click_002`, `confirmation_001`, `tick_002`, `open_001`, `close_001` |

Downloaded but not used: Freesound [486026](https://freesound.org/s/486026/)
"R12-28-Cannon Shot and Whistling" (craigsmith); BigSoundBank s1807, s1808
(gas cannon at 150 and 10 m), s0989 "Big branching fire #3", s0595 "Wind".
Made in code instead of recorded: the radio squelch, the gibberish voices,
and a layer under the front that grows denser when a segment is pushed back.

## Credit required

- [game-icons.net](https://game-icons.net/about.html): about 4,100
  one-colour icons, CC BY 3.0, credited per artist. npm package
  `@iconify-json/game-icons`, as used in jaime. Useful names:
  `tic-tac-toe`, `battleship`, `submarine`, `carrier`, `splash`,
  `explosion-rays`, `spy`, `miner`, `flag-objective`, `rank-1` to
  `rank-3`, `chess-*`, `dice-*`, `card-*`, `meeple`. Copy jaime's process
  for credits: `../jaime/content/credits/game-icons.md`.

## Names

"Stratego" and "Battleship" are trademarks. Give our versions their own
names and art.
