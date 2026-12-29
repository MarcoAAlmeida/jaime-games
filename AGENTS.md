# jaime-games

New games for jaime, multiplayer first, on Cloudflare Workers + Durable
Objects. `games.jaime.stream` is the entry point for every available
game. A sibling project to [jaime](https://jaime.stream) (separate repo,
separate Worker, same zone) — not a feature of jaime, and not a monorepo
with it. Games that started in boterie stay there; it is also the
art studio.

Read the roadmap (jaime's `docs/04-roadmap/index.md`, see "jaime
universe" below) before planning work, `docs/02-architecture/index.md`
before building a game, and `docs/03-knowledge/pixijs-lessons.md` before
writing a PixiJS game. Free art, icons and sounds with their licences are
listed in `docs/03-knowledge/assets.md`: look there first, and add what
you find.

## jaime universe

Three repos, one project: jaime.stream, a personal studio and showcase for
AI used for creative work. This section is the same in all three
AGENTS.md files; change it in all three at once.

| Repo | What it is | Real clone (Marco's machine) |
| --- | --- | --- |
| `jaime` | The site, jaime.stream: Nuxt 4 on a Cloudflare Worker; `@jah` chat, Strudel composition rooms, Pattern Library | `/c/Users/marco/pub/jaime` |
| `jaime-games` | The games, games.jaime.stream: Nuxt + PartyServer on Cloudflare Workers | `/c/Users/marco/pub/jaime-games` |
| `boterie` | The art studio: character art, LoRAs, image, video and audio experiments on rented GPUs | `/c/Users/marco/pub/boterie` |

- **One roadmap** for all three: `jaime/docs/04-roadmap/index.md` (from
  another repo: `refers_to/jaime/docs/04-roadmap/index.md`). Earlier
  roadmaps and plans are archived and no longer apply.
- **Same docs layout** in every repo: `docs/index.md`, `01-overview/`,
  `02-architecture/`, `03-knowledge/` (lessons, research, references),
  `04-roadmap/` (the roadmap in jaime; a pointer elsewhere), `99-archive/`.
- **Tasks** live on the Trello board "jaime.stream" (private), one card
  per workstream or task, labelled by repo. The roadmap keeps goals and
  decisions.
- **Tags**: one list for everything we make, `shared/tags.ts` in jaime. Use
  only tags on it; to add, rename or drop one, ask Marco and change that file
  first. Tag at least one when you create a note (`tags: [a, b]` in its front
  matter), a game (`tags` in `game.json`) or a boterie session file. An
  untagged or wrongly tagged published note stops jaime's deploy; an
  untagged game fails jaime-games' tests.
- **Ignore every archive folder** (`docs/99-archive/`): frozen history,
  not current scope. Do not read, search, cite or act on it, and do not
  edit it, unless asked.
- **`refers_to/`** holds the other two repos, plus any outside code this
  repo reads (jaime: Strudel, Hydra, airton), as git submodules with
  `update = none`, so a plain clone, `git submodule update`, CI and deploys
  never fetch them. Read code there; never edit or commit inside it.
  Change a sibling in its real clone: the table above locally, or the
  repo attached to the session in a cloud session (`/home/user/<repo>`).
  Not recursive: a submodule's own `refers_to/` stays empty.
  To read the latest of one:
  `git submodule update --init --checkout --remote --depth 1 refers_to/<repo>`,
  and `git submodule deinit -f refers_to/<repo>` when done. Build and test
  tools exclude `refers_to/`.

## Screens

Games run full screen in landscape, as in boterie. On phones: fullscreen
and landscape lock on the first finger lift, a "Turn your phone sideways"
overlay when held upright, and a manifest so iPhone gets fullscreen from
the home screen. See "Phones" in `docs/03-knowledge/pixijs-lessons.md`; it applies to
DOM games too.

## Games and the catalog

Game concepts live in `concepts/<id>/README.md` (see `concepts/README.md`),
not under `games/`: a concept is not built or listed.


Every published game has a folder `games/<id>/` with a `game.json`
manifest and a 16:9 thumbnail (960×540, png, webp or jpg). The fields and
their rules are in `shared/catalog.ts`; `kind` is `page` (a page of this
app, under `app/pages/<id>`), `static` (a built game served at `/<id>/`)
or `link` (hosted elsewhere for now). A game without a folder is not
listed anywhere.

- The landing page reads the manifests at build time
  (`app/utils/games.ts`), newest `started` first.
- Before every dev start and build, `scripts/catalog.ts` writes
  `public/catalog.json` (absolute addresses, for jaime.stream's homepage)
  and copies the thumbnails to `public/thumbs/<id>.<ext>`. Both are
  generated and gitignored.
- `test/catalog.test.ts` fails on any bad manifest or missing thumbnail,
  so a bad one stops the deploy.
- `featured: true` puts a game first on jaime.stream's homepage.
- `tags` needs at least one tag from the site's one list, `shared/tags.ts`
  in jaime. The test here checks only their form; jaime leaves out a tag it
  doesn't know.

### Games with their own build (`kind: static`)

A game that isn't a page of this app is its own Vite project in
`games/<id>/`: `package.json` (an npm workspace, so its dependencies sit
in the root lock file), `index.html`, `src/`, `public/`, and optionally
`vite.config.js`. Don't add `vite` to it: the root one is used.

- `scripts/games.ts` builds every workspace with base `/<id>/` into
  `.games/<id>/` (gitignored) before every dev start and build;
  `nuxt.config.ts` serves that folder at `/<id>/`.
- The manifest says `"kind": "static"` and `"entry": "/<id>/"`; the
  catalog test fails if the folder has no `package.json`.
- Load the game's own files with relative paths (`fetch('tia/anims.json')`),
  so they resolve under `/<id>/`.
- `npm run dev -w games/<id>` serves the game alone while working on it.
- A `check` script in the game's `package.json` runs with `npm test`
  (`test/games.test.ts`), so a failing one stops the deploy. Steps the
  build needs (The Last Fare compiles its ink story) go in the game's
  `vite.config.js` as a plugin, so they also run in dev.
- `e2e/static-games.e2e.ts` smoke-tests every one of them on its own:
  it opens from the landing page, every file it asks for is there, and it
  draws without errors.

### Media in the bucket

Large files (pictures, sound, video) don't go in git. They live in the R2
bucket `jaime-games-media` (binding `MEDIA` in `wrangler.jsonc`) and are
served at `/media/<id>/<version>/<path>`, cached for a year, with range
requests (`server/routes/media/[...path].get.ts`, `shared/media.ts`).

- The manifest's `"media": "1"` names the version a game uses. A built
  game reads its address as `import.meta.env.MEDIA` (`/media/<id>/1/`).
- `node scripts/media.ts <id> <folder>` uploads every file under the
  folder to that version and writes `games/<id>/media.json` (path, size,
  sha256 of each file). It needs a Cloudflare login, so Marco runs it on
  his machine; `--local` fills only the dev server's bucket.
- A version never changes once uploaded: for new or changed files, raise
  `media` and upload again. The old version stays for anyone mid-game.
- The catalog test fails when `media` and `media.json` disagree, and
  `e2e/static-games.e2e.ts` checks that every listed file is served.
- The build doesn't wait for the upload; the tests do. Push a game that
  needs new media on a branch, upload from it, commit `media.json` there,
  then merge to `main`.
- In dev, a file missing from the local bucket comes from the live site.

## Shared with jaime, on purpose

- **Visual identity** — jaime's design system, copied by hand:
  `design/tokens/` (role colors, fonts, the "sticker" look),
  `design/assets/` (jah logo disc and poses), `app/assets/css/main.css`
  (the Nuxt UI mapping, `mane` primary and `bark` neutral in
  `app.config.ts`), the jah logo (`public/jah/logo-disc.png`,
  `app/components/Logo.vue`) and the favicons. Dark is the default, light
  is supported. jaime is the source: change it there first, then copy
  the same files here.
- **Auth cookie domain** — the session cookie, once wired, is scoped to
  the parent `.jaime.stream` domain so a jaime login carries over.
  Session *validation* (reading jaime's `sessions` table) is not wired
  yet — decide D1 cross-binding vs. a service-binding call to jaime's
  Worker when that becomes real work, not before.

## Not shared with jaime

Everything else: no Composition Room / Yjs code, no `PATTERNS_DB`
schema, no shared npm package. The multiplayer transport is PartyServer
(`partyserver`), one Durable Object per room, in its own Worker under
`rooms/`; see `docs/02-architecture/index.md` for why, and for dev and
deploy notes. **A push to `main` deploys** both Workers (Workers Builds),
so commit locally and push only work that is tested.

## Avatars

DiceBear Critters (CC0), drawn by our own server at
`/api/avatar/critters/<seed>` and cached forever: a new style needs a new
address. The seed is random and public, kept in the browser beside the
player id. Never derive it from the player id, which owns the seat.

## Commits

Same convention as jaime — past tense, one of three types: `feat:` (new
or changed behavior, tested locally), `fix:` (a correction to behavior),
`chore:` (anything else).
