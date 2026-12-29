// The game catalog: one manifest per game in games/<id>/game.json. The
// landing page lists them, and the build publishes them as /catalog.json
// for other sites (jaime.stream's homepage). No file access here: this
// module runs in the browser too. Reading the folder is scripts/catalog.ts.
import { VERSION } from './media'

export const SITE = 'https://games.jaime.stream'

export const STATUSES = ['playable', 'preview', 'in-progress'] as const
export type GameStatus = typeof STATUSES[number]

// page: a page of this Nuxt app; static: a built game served at /<id>/
// from its own workspace; link: hosted elsewhere for now.
export const KINDS = ['page', 'static', 'link'] as const
export type GameKind = typeof KINDS[number]

export interface GameManifest {
  id: string
  title: string
  /** one or two sentences: what the game is */
  about: string
  /** how it is played: players, devices, language */
  how: string
  status: GameStatus
  /** shown beside the title when set, for example "0.1" */
  version?: string
  /** the day work on it started, YYYY-MM-DD; newest first */
  started: string
  /** listed first on jaime.stream's homepage */
  featured?: boolean
  /** at least one, from the site's one list: shared/tags.ts in jaime, which leaves out any it doesn't know */
  tags: string[]
  kind: GameKind
  /** a path here (page, static) or an https address (link) */
  entry: string
  /** file name in the game's folder: 16:9, 960×540, png, webp or jpg */
  thumbnail: string
  /** version of the game's media in the R2 bucket, served at /media/<id>/<media>/ (shared/media.ts) */
  media?: string
}

/** One entry of /catalog.json: addresses are absolute. */
export interface CatalogGame extends Omit<GameManifest, 'entry' | 'thumbnail' | 'kind' | 'media'> {
  kind: GameKind
  url: string
  thumbnail: string
}

export interface Catalog {
  version: 1
  games: CatalogGame[]
}

const KEYS = ['id', 'title', 'about', 'how', 'status', 'version', 'started', 'featured', 'tags', 'kind', 'entry', 'thumbnail', 'media']

/** Every problem with one manifest, or none. `folder` is the game's folder name. */
export function manifestProblems(m: unknown, folder: string): string[] {
  if (!m || typeof m !== 'object' || Array.isArray(m))
    return [`${folder}: game.json is not an object`]
  const g = m as Record<string, unknown>
  const p: string[] = []
  const text = (k: string) => {
    if (typeof g[k] !== 'string' || !(g[k] as string).trim()) p.push(`${folder}: ${k} must be a non-empty string`)
  }
  for (const k of Object.keys(g)) if (!KEYS.includes(k)) p.push(`${folder}: unknown field ${k}`)
  for (const k of ['id', 'title', 'about', 'how', 'started', 'entry', 'thumbnail']) text(k)
  if (g.id !== folder) p.push(`${folder}: id must equal the folder name`)
  if (typeof g.id === 'string' && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.id)) p.push(`${folder}: id must be lowercase words joined by hyphens`)
  if (!STATUSES.includes(g.status as GameStatus)) p.push(`${folder}: status must be one of ${STATUSES.join(', ')}`)
  if (!KINDS.includes(g.kind as GameKind)) p.push(`${folder}: kind must be one of ${KINDS.join(', ')}`)
  if (typeof g.started === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(g.started)) p.push(`${folder}: started must be YYYY-MM-DD`)
  if (g.version !== undefined) text('version')
  if (g.media !== undefined && (typeof g.media !== 'string' || !VERSION.test(g.media))) p.push(`${folder}: media must be a version like 1 or 2026-12-20`)
  if (g.featured !== undefined && typeof g.featured !== 'boolean') p.push(`${folder}: featured must be true or false`)
  if (!Array.isArray(g.tags) || !g.tags.length || !g.tags.every(t => typeof t === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)) || new Set(g.tags).size !== g.tags.length)
    p.push(`${folder}: tags must be a list of one or more different tags, lowercase words joined by hyphens`)
  if (typeof g.thumbnail === 'string' && !/^[\w.-]+\.(png|webp|jpg)$/.test(g.thumbnail)) p.push(`${folder}: thumbnail must be a png, webp or jpg file name in the folder`)
  if (typeof g.entry === 'string') {
    if (g.kind === 'link' && !g.entry.startsWith('https://')) p.push(`${folder}: a link's entry must be an https address`)
    if ((g.kind === 'page' || g.kind === 'static') && !(g.entry === `/${folder}` || g.entry.startsWith(`/${folder}/`)))
      p.push(`${folder}: entry must be /${folder} or a path under it`)
  }
  return p
}

/** Newest first. */
export function byStarted(a: { started: string, id: string }, b: { started: string, id: string }) {
  return b.started.localeCompare(a.started) || a.id.localeCompare(b.id)
}

/** Where a game's thumbnail is served. */
export function thumbnailPath(g: Pick<GameManifest, 'id' | 'thumbnail'>) {
  return `/thumbs/${g.id}${g.thumbnail.slice(g.thumbnail.lastIndexOf('.'))}`
}

export function toCatalogGame(g: GameManifest): CatalogGame {
  const { entry, thumbnail, media: _media, ...rest } = g
  return {
    ...rest,
    url: entry.startsWith('https://') ? entry : SITE + entry,
    thumbnail: SITE + thumbnailPath({ id: g.id, thumbnail })
  }
}
