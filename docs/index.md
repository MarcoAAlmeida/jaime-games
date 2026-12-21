# jaime-games docs

jaime-games is the games site, games.jaime.stream: multiplayer-first games
on Cloudflare Workers + Durable Objects. It is one of three repos in the
jaime universe; see AGENTS.md.

The same layout is used in `jaime`, `jaime-games` and `boterie`:

| Folder | What |
| --- | --- |
| [`01-overview/`](./01-overview/index.md) | Purpose and scope of this repo |
| [`02-architecture/`](./02-architecture/index.md) | How it is built: rooms, transport, URLs, dev and deploy |
| [`03-knowledge/`](./03-knowledge/index.md) | Lessons, research and references: what we learned |
| [`04-roadmap/`](./04-roadmap/index.md) | Points to the one roadmap, in jaime |
| `99-archive/` | Frozen history: earlier roadmaps and plans. Ignore it unless asked. |

Game concepts are in [`concepts/`](../concepts/README.md), outside `docs/`.

Docs are background. Current behaviour is in the code and its tests; when
the two disagree, the code wins.
