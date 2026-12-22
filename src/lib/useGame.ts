import { useCallback, useEffect, useRef, useState } from 'react'
import { sb, rpc } from './supabase'
import { byBondOrder } from './bonds'
import type { Card, Game, GameEvent, GiftRight, GiftTarget, Player, ScoreLog } from './types'

export interface GameData {
  game: Game | null
  players: Player[]
  targets: GiftTarget[]
  rights: GiftRight[]
  cards: Card[]
  events: GameEvent[]
  log: ScoreLog[]
  error: string | null
  loading: boolean
  online: boolean
}

let clockOffset = 0
/** Servertijd in ms (gecorrigeerd voor klokverschil van dit apparaat). */
export const serverNow = () => Date.now() + clockOffset
export async function syncClock() {
  try {
    const t0 = Date.now()
    const s = await rpc<string>('bg_now')
    const t1 = Date.now()
    clockOffset = new Date(s).getTime() - (t0 + t1) / 2
  } catch { /* geen probleem */ }
}

/**
 * Laadt alle publieke spelgegevens en houdt ze realtime bij.
 * Realtime (Supabase) + elke 4 s een controle als vangnet bij wegvallend internet.
 */
export function useGame(code: string | undefined, opts: { withLog?: boolean } = {}) {
  const [d, setD] = useState<GameData>({
    game: null, players: [], targets: [], rights: [], cards: [], events: [], log: [],
    error: null, loading: true, online: true,
  })
  const gameId = useRef<string | null>(null)
  const busy = useRef(false)
  const again = useRef(false)

  const load = useCallback(async () => {
    if (!code) return
    if (busy.current) { again.current = true; return }
    busy.current = true
    try {
      let gid = gameId.current
      const gq = gid ? sb.from('bg_games').select('*').eq('id', gid).maybeSingle()
                     : sb.from('bg_games').select('*').eq('code', code.toUpperCase()).maybeSingle()
      const { data: game, error } = await gq
      if (error) throw error
      if (!game) { setD(x => ({ ...x, loading: false, error: 'Spel niet gevonden. Controleer de spelcode.' })); return }
      gid = game.id; gameId.current = gid
      const [p, t, r, c, e, l] = await Promise.all([
        sb.from('bg_players').select('*').eq('game_id', gid),
        sb.from('bg_gift_targets').select('*').eq('game_id', gid),
        sb.from('bg_gift_rights').select('*').eq('game_id', gid).order('created_at'),
        sb.from('bg_cards').select('*').eq('game_id', gid).order('created_at'),
        sb.from('bg_events').select('*').eq('game_id', gid).order('id', { ascending: false }).limit(25),
        opts.withLog ? sb.from('bg_score_log').select('*').eq('game_id', gid).order('id') : Promise.resolve({ data: [] as any[] }),
      ])
      setD({
        game: game as Game,
        players: byBondOrder((p.data || []) as Player[]),
        targets: (t.data || []) as GiftTarget[],
        rights: (r.data || []) as GiftRight[],
        cards: (c.data || []) as Card[],
        events: ((e.data || []) as GameEvent[]).reverse(),
        log: (l.data || []) as ScoreLog[],
        error: null, loading: false, online: true,
      })
    } catch (err: any) {
      setD(x => ({ ...x, loading: false, online: false, error: x.game ? null : String(err?.message || err) }))
    } finally {
      busy.current = false
      if (again.current) { again.current = false; setTimeout(load, 50) }
    }
  }, [code, opts.withLog])

  useEffect(() => {
    if (!code) return
    syncClock()
    load()
    const poll = setInterval(load, 4000)
    const onVis = () => { if (document.visibilityState === 'visible') { syncClock(); load() } }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', load)
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', load) }
  }, [code, load])

  // Buzzervraag open: extra vaak controleren, zodat iedereen direct ziet wie drukte
  const buzzing = d.game?.state?.screen === 'item' && d.game?.state?.item?.kind === 'buzzer' && !d.game?.state?.item?.revealed
  useEffect(() => {
    if (!buzzing) return
    const i = setInterval(load, 1000)
    return () => clearInterval(i)
  }, [buzzing, load])

  // Realtime abonnement zodra het spel-ID bekend is
  const gid = d.game?.id
  useEffect(() => {
    if (!gid) return
    const ch = sb.channel('bg-' + gid + '-' + Math.random().toString(36).slice(2, 7))
    const tables = ['bg_players', 'bg_gift_targets', 'bg_gift_rights', 'bg_cards', 'bg_events']
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'bg_games', filter: `id=eq.${gid}` }, (pl: any) => {
      if (pl.new && pl.new.id) setD(x => ({ ...x, game: pl.new as Game }))
      else load()
    })
    for (const t of tables) ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `game_id=eq.${gid}` }, () => load())
    if (opts.withLog) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'bg_score_log', filter: `game_id=eq.${gid}` }, () => load())
    ch.subscribe()
    return () => { sb.removeChannel(ch) }
  }, [gid, load, opts.withLog])

  return { ...d, reload: load }
}

/** Tikt elke `ms` milliseconden, voor timers en verbindingsstatus. */
export function useTick(ms = 250) {
  const [, set] = useState(0)
  useEffect(() => { const i = setInterval(() => set(x => x + 1), ms); return () => clearInterval(i) }, [ms])
  return serverNow()
}
