import type { BondId, Player } from './types'

export const BASE = import.meta.env.BASE_URL || './'
export const asset = (p: string) => `${BASE}assets/${p}`

export interface BondMeta {
  id: BondId
  bond: string          // "De Vossen"
  person: string        // standaardnaam
  color: string         // hoofdkleur
  color2: string        // accent
  text: string          // tekstkleur op hoofdkleur
  logo: string
  portrait: string
}

export const BONDS: Record<BondId, BondMeta> = {
  vossen:  { id: 'vossen',  bond: 'De Vossen',  person: 'John',       color: '#e0401c', color2: '#ff7a3d', text: '#fff', logo: asset('logo-vossen.png'),  portrait: asset('portrait-john.png') },
  gieren:  { id: 'gieren',  bond: 'De Gieren',  person: 'Diana',      color: '#f2f2f2', color2: '#9a9a9a', text: '#111', logo: asset('logo-gieren.png'),  portrait: asset('portrait-diana.png') },
  slangen: { id: 'slangen', bond: 'De Slangen', person: 'Dieuwertje', color: '#22b14c', color2: '#6cf28f', text: '#fff', logo: asset('logo-slangen.png'), portrait: asset('portrait-dieuwertje.png') },
  haaien:  { id: 'haaien',  bond: 'De Haaien',  person: 'Mitchell',   color: '#0e6fc9', color2: '#4cb7ff', text: '#fff', logo: asset('logo-haaien.png'),  portrait: asset('portrait-mitchell.png') },
}
export const BOND_ORDER: BondId[] = ['vossen', 'gieren', 'slangen', 'haaien']

/** Ranking: punten aflopend, bij gelijkspel de ingestelde tiebreak-volgorde. */
export function ranked(players: Player[]): Player[] {
  return [...players].sort((a, b) => b.score - a.score || a.tiebreak - b.tiebreak)
}
/** Positie (gedeelde plek bij gelijke punten). */
export function positionOf(players: Player[], p: Player): number {
  return 1 + players.filter(o => o.score > p.score).length
}
export function byBondOrder(players: Player[]): Player[] {
  return [...players].sort((a, b) => BOND_ORDER.indexOf(a.bond) - BOND_ORDER.indexOf(b.bond))
}
export function isOnline(p: Player, serverNow: number): boolean {
  if (!p.claimed || !p.last_seen) return false
  return serverNow - new Date(p.last_seen).getTime() < 25000
}
