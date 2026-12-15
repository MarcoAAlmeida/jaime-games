import { Avatar, Style } from '@dicebear/core'
import critters from '@dicebear/styles/critters.json' with { type: 'json' }
import { AVATAR_SEED } from '#shared/rooms'

// Self-hosted avatars (DiceBear Critters, CC0): no call to api.dicebear.com. The SVG depends only
// on the address, so it is cached forever; another style needs another address.
const style = new Style(critters)

export default defineEventHandler((event) => {
  const seed = getRouterParam(event, 'seed') ?? ''
  if (!AVATAR_SEED.test(seed)) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  setResponseHeader(event, 'Content-Type', 'image/svg+xml')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  return new Avatar(style, { seed }).toString()
})
