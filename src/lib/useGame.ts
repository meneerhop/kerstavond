import { useCallback, useEffect, useRef, useState } from 'react'
import { sb, rpc, sleep } from './supabase'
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
  let best = Infinity
  for (let i = 0; i < 4; i++) {   // de snelste van een paar metingen is de nauwkeurigste
    try {
      const t0 = Date.now()
      const s = await rpc<string>('bg_now')
      const t1 = Date.now()
      if (t1 - t0 < best) { best = t1 - t0; clockOffset = new Date(s).getTime() - (t0 + t1) / 2 }
    } catch { await sleep(1500) }
  }
}

/** Komt een oudere spelstand later binnen dan een nieuwere (trage wifi), dan telt die niet meer mee. */
const stale = (next: Game, cur: Game | null) => !!cur && cur.id === next.id && !!next.state?.rev && (cur.state?.rev || 0) > next.state.rev

/** Klok die ook doorloopt als het venster achter een ander venster zit (browsers remmen gewone timers dan af). */
function every(ms: number, fn: () => void, steady: boolean): () => void {
  if (steady) try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = fn
    return () => { w.terminate(); URL.revokeObjectURL(url) }
  } catch { /* geen worker: gewone klok */ }
  const i = setInterval(fn, ms)
  return () => clearInterval(i)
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
      const need = <T extends { error?: any }>(r: T): T => { if (r.error) throw r.error; return r }   // half geladen telt niet
      const [p, t, r, c, e, l] = await Promise.all([
        sb.from('bg_players').select('*').eq('game_id', gid),
        sb.from('bg_gift_targets').select('*').eq('game_id', gid),
        sb.from('bg_gift_rights').select('*').eq('game_id', gid).order('created_at'),
        sb.from('bg_cards').select('*').eq('game_id', gid).order('created_at'),
        sb.from('bg_events').select('*').eq('game_id', gid).order('id', { ascending: false }).limit(25),
        opts.withLog ? sb.from('bg_score_log').select('*').eq('game_id', gid).order('id') : Promise.resolve({ data: [] as any[], error: null }),
      ])
      ;[p, t, r, c, e, l].forEach(need)
      setD(x => ({
        game: stale(game as Game, x.game) ? x.game : game as Game,
        players: byBondOrder((p.data || []) as Player[]),
        targets: (t.data || []) as GiftTarget[],
        rights: (r.data || []) as GiftRight[],
        cards: (c.data || []) as Card[],
        events: ((e.data || []) as GameEvent[]).reverse(),
        log: (l.data || []) as ScoreLog[],
        error: null, loading: false, online: true,
      }))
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
    const poll = every(4000, load, !!opts.withLog)
    const clock = every(300000, syncClock, false)
    const onVis = () => { if (document.visibilityState === 'visible') { syncClock(); load() } }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', load)
    return () => { poll(); clock(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('online', load) }
  }, [code, load, opts.withLog])

  // Tv en telefoons: iedere seconde een lichte controle van alleen de spelstand. Zo start de presentator
  // op tijd en gaan alle telefoons gelijk open, ook als de realtime-verbinding hapert.
  useEffect(() => {
    if (!d.game?.id || opts.withLog) return
    const id = d.game.id
    let wait = false
    const i = setInterval(async () => {
      if (wait) return
      wait = true
      try {
        const { data } = await sb.from('bg_games').select('*').eq('id', id).maybeSingle()
        if (data) setD(x => !x.game || stale(data as Game, x.game) || JSON.stringify(x.game.state) === JSON.stringify(data.state) || (data.state?.seq || 0) < (x.game.state?.seq || 0) ? x : { ...x, game: data as Game })
      } catch { /* volgende keer beter */ } finally { wait = false }
    }, 1000)
    return () => clearInterval(i)
  }, [d.game?.id, opts.withLog])

  // Vraag open: extra vaak controleren. Bij de buzzer op ieder scherm (wie drukte eerst?),
  // bij andere vragen alleen op het dashboard (heeft iedereen geantwoord?).
  const live = d.game?.state?.screen === 'item' ? d.game.state.item : null
  const buzzing = !!live && !live.revealed && (live.kind === 'buzzer' || !!opts.withLog) || d.game?.state?.screen === 'gifts'
  useEffect(() => {
    if (!buzzing) return
    return every(1000, load, !!opts.withLog)
  }, [buzzing, load, opts.withLog])

  // Realtime abonnement zodra het spel-ID bekend is
  const gid = d.game?.id
  useEffect(() => {
    if (!gid) return
    const ch = sb.channel('bg-' + gid + '-' + Math.random().toString(36).slice(2, 7))
    const tables = ['bg_players', 'bg_gift_targets', 'bg_gift_rights', 'bg_cards', 'bg_events']
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'bg_games', filter: `id=eq.${gid}` }, (pl: any) => {
      if (pl.new && pl.new.id) setD(x => stale(pl.new, x.game) ? x : { ...x, game: pl.new as Game })
      else load()
    })
    for (const t of tables) ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `game_id=eq.${gid}` }, () => load())
    if (opts.withLog) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'bg_score_log', filter: `game_id=eq.${gid}` }, () => load())
    ch.subscribe()
    return () => { sb.removeChannel(ch) }
  }, [gid, load, opts.withLog])

  return { ...d, reload: load }
}

/** Tikt elke `ms` milliseconden, voor timers en verbindingsstatus.
 *  steady = via een worker, zodat de klok doorloopt als het venster achter een ander venster zit. */
export function useTick(ms = 250, steady = false) {
  const [, set] = useState(0)
  useEffect(() => every(ms, () => set(x => x + 1), steady), [ms, steady])
  return serverNow()
}

/** Houdt het scherm aan, zodat telefoons en de laptop tijdens het spel niet in slaap vallen. */
export function useAwake() {
  useEffect(() => {
    let lock: any = null, off = false, asking = false
    const get = async () => {
      if (off || asking || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      asking = true
      try { const l = await (navigator as any).wakeLock?.request('screen'); if (off) l?.release?.(); else lock = l } catch { /* niet ondersteund of spaarstand */ }
      asking = false
    }
    get()
    // sommige telefoons staan dit pas toe na een tik; bij terugkeer opnieuw aanvragen
    document.addEventListener('visibilitychange', get)
    document.addEventListener('pointerdown', get)
    return () => { off = true; document.removeEventListener('visibilitychange', get); document.removeEventListener('pointerdown', get); lock?.release?.().catch?.(() => {}) }
  }, [])
}
