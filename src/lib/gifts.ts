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

/**
 * Is het na vraag `num` van `count` tijd voor een cadeaumoment? De ronde wordt in gelijke blokken van ongeveer
 * `every` vragen verdeeld: 15 vragen = na 5 en 10, 10 vragen = na 5. Na de laatste vraag volgt altijd de rondeuitslag.
 */
export function giftStop(num: number, count: number, every: number): boolean {
  const blocks = every ? Math.round(count / every) : 1
  for (let b = 1; b < blocks; b++) if (Math.round(count * b / blocks) === num) return true
  return false
}

/** Wie krijgt er iets tijdens dit cadeaumoment (en moet dus 'Alles uitgepakt' melden)? */
export function giftMoment(rights: GiftRight[], at?: string) {
  const since = at ? new Date(at).getTime() - 1500 : Infinity
  const now = rights.filter(r => r.status === 'chosen' || (r.status === 'used' && r.chosen_at && new Date(r.chosen_at).getTime() >= since))
  return { rights: now, recipients: [...new Set(now.map(r => r.recipient_id).filter((x): x is string => !!x))], open: rights.filter(r => r.status === 'open').length }
}

/** Hoeveel rechten kan deze speler nog maximaal krijgen (zonder zichzelf te kiezen)? */
export function maxGrantable(playerId: string, s: ReturnType<typeof giftStats>): number {
  const free = s.stats.reduce((a, x) => a + Math.max(0, x.remaining), 0)
  const mine = s.stats.find(x => x.player.id === playerId)
  const othersFree = free - Math.max(0, mine?.remaining ?? 0)
  return Math.max(0, Math.min(free - s.open, othersFree - (mine?.openRights ?? 0)))
}
