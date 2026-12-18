import type { GiftRight, GiftTarget, Player } from './types'

export interface GiftStat {
  player: Player
  total: number          // cadeautjes onder de boom voor deze persoon
  received: number       // al uitgepakt
  reserved: number       // gekozen, nog niet uitgepakt
  remaining: number      // nog tegoed (total - received - reserved)
  openRights: number     // rechten die deze persoon nog mag gebruiken
  earned: number         // totaal verdiende rechten (excl. ongeldig)
}

export function giftStats(players: Player[], targets: GiftTarget[], rights: GiftRight[]) {
  const live = rights.filter(r => r.status !== 'void')
  const stats: GiftStat[] = players.map(p => {
    const total = targets.find(t => t.player_id === p.id)?.total ?? 0
    const received = live.filter(r => r.recipient_id === p.id && r.status === 'used').length
    const reserved = live.filter(r => r.recipient_id === p.id && r.status === 'chosen').length
    return {
      player: p, total, received, reserved,
      remaining: total - received - reserved,
      openRights: live.filter(r => r.earner_id === p.id && r.status === 'open').length,
      earned: live.filter(r => r.earner_id === p.id).length,
    }
  })
  const total = stats.reduce((a, s) => a + s.total, 0)
  const unwrapped = stats.reduce((a, s) => a + s.received, 0)
  const open = live.filter(r => r.status === 'open').length
  const chosen = live.filter(r => r.status === 'chosen').length
  const issued = live.length
  return {
    stats, total, unwrapped, open, chosen, issued,
    remaining: total - unwrapped,
    unassigned: total - issued,     // cadeautjes waarvoor nog geen recht is uitgedeeld
    done: total > 0 && unwrapped === total,
  }
}

/** Hoeveel rechten kan deze speler nog maximaal krijgen (zonder zichzelf te kiezen)? */
export function maxGrantable(playerId: string, s: ReturnType<typeof giftStats>): number {
  const free = s.stats.reduce((a, x) => a + Math.max(0, x.remaining), 0)
  const mine = s.stats.find(x => x.player.id === playerId)
  const othersFree = free - Math.max(0, mine?.remaining ?? 0)
  return Math.max(0, Math.min(free - s.open, othersFree - (mine?.openRights ?? 0)))
}
