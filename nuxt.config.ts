// https://nuxt.com/docs/api/configuration/nuxt-config
import { writeCatalog } from './scripts/catalog'
import { buildGames, OUT, workspaceGames } from './scripts/games'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  app: {
    head: {
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.json' }
      ],
      meta: [
        // jaime's page colors (design/tokens), so a PWA launch doesn't
        // flash white.
        { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#faf4ea' },
        { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#16110f' }
      ]
    }
  },
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  // Dark first, like jaime; light is supported.
  colorMode: { preference: 'dark', fallback: 'dark' },
  hooks: {
    // games/*/game.json -> public/catalog.json and public/thumbs/, before
    // every dev start and build. A bad manifest stops the build.
    'build:before': async () => {
      writeCatalog(import.meta.dirname)
      // Games with their own build (games/<id>/package.json) -> .games/<id>/
      await buildGames(import.meta.dirname)
    }
  },
  nitro: {
    preset: 'cloudflare-durable',
    // Each built game is served at /<id>/ (see scripts/games.ts). fallthrough:
    // in dev, /atelier also prefixes /atelier-room, and must let it pass.
    publicAssets: workspaceGames(import.meta.dirname).map(id => ({ dir: `../${OUT}/${id}`, baseURL: `/${id}`, fallthrough: true })),
    experimental: {
      websocket: true
    },
    typescript: {
      tsConfig: {
        // wrangler types' generated ambient types (DurableObjectState,
        // DurableObjectStorage, ...) aren't under server/ or shared/, so
        // Nitro's generated tsconfig doesn't pick them up by default.
        include: ['../worker-configuration.d.ts']
      }
    }
  }
})
