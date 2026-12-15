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
