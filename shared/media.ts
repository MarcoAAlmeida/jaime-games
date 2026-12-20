// A game's large files (pictures, sound, video) live in the R2 bucket, not
// in git. They are served at /media/<id>/<version>/<path> by
// server/routes/media/[...path].get.ts, and uploaded by scripts/media.ts,
// which also writes games/<id>/media.json: the list of what was uploaded.
// A version never changes once uploaded: new files get a new version.

export const MEDIA_BUCKET = 'jaime-games-media'

export interface MediaFile {
  /** path under the version, for example "shots/s01.jpg" */
  path: string
  bytes: number
  sha256: string
  type: string
}

/** games/<id>/media.json */
export interface MediaList {
  version: string
  files: MediaFile[]
}

export const VERSION = /^[a-z0-9][a-z0-9.-]*$/

/** Where a game's media version is served; game code adds the file's path. */
export function mediaBase(id: string, version: string) {
  return `/media/${id}/${version}/`
}

/**
 * The bucket key for a request path under /media/, or undefined when it
 * isn't <id>/<version>/<file...> with plain segments.
 */
export function mediaKey(path: string | undefined): string | undefined {
  if (!path) return undefined
  const parts = path.split('/')
  if (parts.length < 3) return undefined
  if (parts.some(s => !s || s === '.' || s === '..' || s.includes('\\'))) return undefined
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(parts[0]!) || !VERSION.test(parts[1]!)) return undefined
  return parts.join('/')
}

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
  mp4: 'video/mp4', webm: 'video/webm',
  json: 'application/json', txt: 'text/plain; charset=utf-8', vtt: 'text/vtt'
}

export function mediaType(path: string) {
  return TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream'
}
