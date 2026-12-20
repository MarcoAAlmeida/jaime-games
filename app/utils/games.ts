// Every published game, newest first: the manifests in games/*/game.json,
// read at build time. scripts/catalog.ts checks them and publishes the
// same list as /catalog.json; test/catalog.test.ts fails on a bad one.
import type { GameManifest } from '#shared/catalog'
import { byStarted, thumbnailPath } from '#shared/catalog'

const manifests = import.meta.glob<GameManifest>('../../games/*/game.json', { eager: true, import: 'default' })

export const GAMES = Object.values(manifests).sort(byStarted)

export { thumbnailPath }
