import { type Connection, routePartykitRequest, Server } from 'partyserver'
import { type LabState, ROOM_ID } from '../../shared/rooms'

interface Env {
  LabRoom: DurableObjectNamespace<LabRoom>
}

const DAY = 24 * 60 * 60 * 1000

/** The two-phone test behind /lab/room: a shared counter, nothing else. */
export class LabRoom extends Server<Env> {
  static options = { hibernate: true }
  count = 0

  async onStart() {
    this.count = (await this.ctx.storage.get<number>('count')) ?? 0
    // answers heartbeats without waking a hibernating room
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async onConnect() {
    await this.ctx.storage.setAlarm(Date.now() + DAY)
    this.sync()
  }

  async onMessage(_connection: Connection, message: string | ArrayBuffer) {
    if (message !== 'tap') return
    this.count++
    await this.ctx.storage.put('count', this.count)
    this.sync()
  }

  onClose(connection: Connection) {
    this.sync(connection)
  }

  // a day after the last visit, an empty room forgets everything
  async onAlarm() {
    if ([...this.getConnections()].length) {
      await this.ctx.storage.setAlarm(Date.now() + DAY)
      return
    }
    this.count = 0
    await this.ctx.storage.deleteAll()
  }

  // A phone that comes back may briefly have two connections: count ids.
  sync(leaving?: Connection) {
    const open = [...this.getConnections()].filter(c => c !== leaving)
    const state: LabState = { type: 'state', count: this.count, people: new Set(open.map(c => c.id)).size }
    for (const c of open) c.send(JSON.stringify(state))
  }
}

export default {
  async fetch(request, env) {
    const room = new URL(request.url).pathname.split('/')[3] ?? ''
    if (!ROOM_ID.test(room)) return new Response('Not found', { status: 404 })
    return (await routePartykitRequest(request, env as unknown as Cloudflare.Env)) ?? new Response('Not found', { status: 404 })
  }
} satisfies ExportedHandler<Env>
