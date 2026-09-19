import { Style, Avatar } from '@dicebear/core'
import thumbs from '@dicebear/styles/thumbs.json' with { type: 'json' }

// Self-hosted avatar generation — no call to api.dicebear.com. The SVG is
// a pure function of `seed`, so it's safe to cache aggressively; a given
// seed (e.g. a user id) always produces the same avatar.
const style = new Style(thumbs)

export default defineEventHandler((event) => {
  const seed = getRouterParam(event, 'seed')
  if (!seed) {
    throw createError({ statusCode: 400, statusMessage: 'Missing seed' })
  }

  const avatar = new Avatar(style, { seed })
  const svg = avatar.toString()

  setResponseHeader(event, 'Content-Type', 'image/svg+xml')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  return svg
})
