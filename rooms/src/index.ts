import { routePartykitRequest } from 'partyserver'
import { PLAYER_ID, ROOM_ID } from '../../shared/rooms'
import { AttritionRoom } from './attrition'
import { DotsChaseRoom } from './dots-chase'
import { NavalBattleRoom } from './naval-battle'
import { TicTacToeRoom } from './tic-tac-toe'
import { TwoDropRoom } from './two-drop'

export { AttritionRoom, DotsChaseRoom, NavalBattleRoom, TicTacToeRoom, TwoDropRoom }

interface Env {
  TicTacToeRoom: DurableObjectNamespace<TicTacToeRoom>
  NavalBattleRoom: DurableObjectNamespace<NavalBattleRoom>
  DotsChaseRoom: DurableObjectNamespace<DotsChaseRoom>
  TwoDropRoom: DurableObjectNamespace<TwoDropRoom>
  AttritionRoom: DurableObjectNamespace<AttritionRoom>
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const room = url.pathname.split('/')[3] ?? ''
    // _pk is PartySocket's connection id: our player id
    if (!ROOM_ID.test(room) || !PLAYER_ID.test(url.searchParams.get('_pk') ?? '')) return new Response('Not found', { status: 404 })
    return (await routePartykitRequest(request, env as unknown as Cloudflare.Env)) ?? new Response('Not found', { status: 404 })
  }
} satisfies ExportedHandler<Env>
