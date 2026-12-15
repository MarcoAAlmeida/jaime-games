import { defineConfig } from '@playwright/test'

// npm run test:e2e: against local servers it starts itself.
// E2E_URL=https://games.jaime.stream npm run test:e2e: against the live site.
const live = process.env.E2E_URL

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 2,
  reporter: 'list',
  use: { baseURL: live ?? 'http://localhost:3111', trace: 'retain-on-failure' },
  webServer: live
    ? undefined
    : [
        { command: 'node node_modules/wrangler/bin/wrangler.js dev -c rooms/wrangler.jsonc', port: 8787, reuseExistingServer: true, timeout: 120_000 },
        { command: 'node node_modules/@nuxt/cli/bin/nuxi.mjs dev --port 3111', url: 'http://localhost:3111/tic-tac-toe', reuseExistingServer: true, timeout: 180_000 }
      ]
})
