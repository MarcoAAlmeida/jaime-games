// /media/<id>/<version>/<file>: a game's large files, from the R2 bucket
// (binding MEDIA, see shared/media.ts). Versions never change, so files are
// cached for a year. Range requests work, for audio and video seeking.
// GET and HEAD only.
import type { R2Bucket, R2ObjectBody } from '@cloudflare/workers-types'
import { mediaKey } from '../../../shared/media'
import { SITE } from '../../../shared/catalog'

export default defineEventHandler(async (event) => {
  const head = event.method === 'HEAD'
  if (!head && event.method !== 'GET') throw createError({ statusCode: 405 })
  const key = mediaKey(getRouterParam(event, 'path'))
  if (!key) throw createError({ statusCode: 404 })
  const bucket = event.context.cloudflare?.env?.MEDIA as R2Bucket | undefined
  const asked = new Headers()
  for (const h of ['range', 'if-none-match', 'if-modified-since']) {
    const v = getRequestHeader(event, h)
    if (v) asked.set(h, v)
  }
  const object = !bucket ? null : head ? await bucket.head(key) : await bucket.get(key, { range: asked as never, onlyIf: asked as never })
  if (!object) {
    // the local dev bucket is usually empty: use the live site's file
    if (import.meta.dev) return proxyRequest(event, `${SITE}/media/${key}`)
    throw createError({ statusCode: 404 })
  }
  const headers = new Headers()
  object.writeHttpMetadata(headers as never)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('accept-ranges', 'bytes')
  if (head) {
    headers.set('content-length', String(object.size))
    return new Response(null, { headers })
  }
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  const body = (object as R2ObjectBody).body as unknown as ReadableStream
  const range = object.range as { offset?: number, length?: number } | undefined
  if (asked.has('range') && range) {
    const offset = range.offset ?? 0
    const length = range.length ?? object.size - offset
    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`)
    headers.set('content-length', String(length))
    return new Response(body, { status: 206, headers })
  }
  headers.set('content-length', String(object.size))
  return new Response(body, { headers })
})
