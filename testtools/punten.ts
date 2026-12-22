// Puntentelling onder extreem slechte wifi (30% van de verzoeken mislukt, 10% komt dubbel aan).
import { Host } from '../src/lib/engine'
import { rpc, sb } from '../src/lib/supabase'
const B = 'http://localhost:' + (process.env.PORT || 5055)
;(async () => {
  const g = await rpc('bg_create_game', { p_title: 'P', p_settings: {} })
  const { data: ps } = await sb.from('bg_players').select('*').eq('game_id', g.id)
  await fetch(B + '/haper/0.3')
  const h: any = new Host({ gid: g.id, secret: g.secret, game: { id: g.id, state: { screen: 'lobby', seq: 0 } } as any, players: ps as any, questions: [], settings: {} as any, log: [] }, () => {})
  const want: Record<string, number> = {}
  for (let i = 0; i < 20; i++) for (const p of ps!) {
    const d = [1, 2, -3, 5][(i + p.tiebreak) % 4]
    want[p.id] = (want[p.id] || 0) + d
    await h.scoreOnce(p.id, d, `R1 vraag ${i} #${i}`)
  }
  await fetch(B + '/haper/0')
  const { data: na } = await sb.from('bg_players').select('*').eq('game_id', g.id)
  const { data: log } = await sb.from('bg_score_log').select('*').eq('game_id', g.id)
  const fout = na!.filter(p => p.score !== want[p.id]).map(p => `${p.name}: ${p.score}, moet ${want[p.id]} zijn`)
  console.log('80 keer punten,', log!.filter(l => /correctie/.test(l.reason)).length, 'keer automatisch rechtgezet. FOUTEN', fout)
  process.exit(fout.length ? 1 : 0)
})()
