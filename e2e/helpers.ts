import { type Browser, type BrowserContextOptions, expect, type Page, test as base } from '@playwright/test'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'

/** Closes every browser window a test opened: left open, old matches keep playing and slow the next tests. */
export const test = base.extend<{ tidy: void }>({
  tidy: [async ({ browser }, use) => {
    await use()
    for (const context of browser.contexts()) await context.close()
  }, { auto: true }]
})

/** A landscape iPhone with Safari's bars showing. */
export const PHONE: BrowserContextOptions = { viewport: { width: 660, height: 330 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
export const SMALL_PHONE: BrowserContextOptions = { ...PHONE, viewport: { width: 568, height: 250 } }
export const DESKTOP: BrowserContextOptions = { viewport: { width: 1280, height: 720 } }

/** Someone with their own browser. `received` holds every message their rooms sent them. */
export interface Person { page: Page, received: string[] }

export async function person(browser: Browser, options: BrowserContextOptions): Promise<Person> {
  const page = await (await browser.newContext(options)).newPage()
  const received: string[] = []
  listen(page, received)
  return { page, received }
}

export function listen(page: Page, received: string[]) {
  page.on('pageerror', (e) => { throw e })
  page.on('websocket', ws => ws.on('framereceived', f => received.push(String(f.payload))))
}

export async function readQR(page: Page): Promise<string | undefined> {
  const img = PNG.sync.read(await page.screenshot())
  const read = (jsQR as unknown as { default?: typeof jsQR }).default ?? jsQR
  return read(new Uint8ClampedArray(img.data), img.width, img.height)?.data
}

/** Everything you read or press is on screen, at least 8 px from the edges, and nothing is cut off. */
export async function expectFits(page: Page) {
  await page.waitForTimeout(400) // animations
  const outside = await page.evaluate(() => {
    const all = [...document.querySelectorAll('button, a, [role=status], [role=img], [data-fits]')]
    return all.filter(e => e.getClientRects().length).map(e => ({ what: e.getAttribute('aria-label') || e.textContent?.trim(), r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 1 && (r.left < 8 || r.top < 8 || r.right > innerWidth - 8 || r.bottom > innerHeight - 8))
      .map(({ what, r }) => `${what}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
  })
  expect(outside).toEqual([])
  const dialog = page.getByRole('dialog')
  if (await dialog.count()) expect(await dialog.evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(1)
}

/** Sends raw messages to a room as this person, as a cheater could. */
export async function sendRaw(page: Page, party: string, messages: string[]) {
  await page.evaluate(([party, messages]) => new Promise<void>((resolve) => {
    const host = location.hostname === 'localhost' ? 'ws://localhost:8787' : `wss://${location.host}`
    const room = location.pathname.split('/').pop()
    const s = new WebSocket(`${host}/parties/${party}/${room}?_pk=${localStorage.getItem('player-id')}`)
    s.onopen = () => {
      messages.forEach(m => s.send(m))
      setTimeout(() => { s.close(); resolve() }, 800)
    }
  }), [party, messages] as const)
}

export const playerId = (page: Page) => page.evaluate(() => localStorage.getItem('player-id')!)
export const avatars = (page: Page) => page.getByTestId('players').locator('img').evaluateAll(l => l.map(i => (i as HTMLImageElement).src.split('/').pop()!))
