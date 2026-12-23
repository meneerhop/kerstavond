// Presentatorstem: welke zinnen worden voorgelezen, en hoe lang duren ze?
// Voor alle vaste teksten is de stem vooraf opgenomen (public/media/stem). Teksten die je zelf
// in de Vragenbank toevoegt, leest de tv voor met de ingebouwde Nederlandse stem van de browser.
import durations from '../content/voice.json'
import { MISSION_ROUND, roundMeta } from '../content/rounds'
import type { Question } from './types'

const D = durations as Record<string, number>

export function voiceKey(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x1b873593
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}
export const hasVoice = (text: string) => voiceKey(text) in D
/** Hoe lang duurt het voorlezen (in seconden)? */
export const voiceSecs = (text: string) => !text ? 0 : D[voiceKey(text)] ?? Math.max(2, text.length / 13 + 1)

const NUM = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien']
const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

export const say = {
  welcome: 'Welkom bij De Bondgenoten, de kersteditie van tweeduizend zesentwintig! Vier spelers. Vier bondgenootschappen. En maar één winnaar.',
  round: (n: number) => { const m = roundMeta(n); return m ? `${n === 8 ? 'De laatste ronde' : `Ronde ${NUM[n]}`}. ${nice(m.name)}. ${m.explain.join(' ')}` : '' },
  question: (q?: { kind: string; text?: string } | null) => q?.text || '',
  hint: (hints: string[] | undefined, n: number) => hints?.[n - 1] ? `Hint ${NUM[n] || n}. ${hints[n - 1]}` : '',
  wager: (category?: string | null) => `Zet je punten in! De categorie is: ${category || 'verrassing'}.`,
  missionBrief: `De saboteurs zijn actief! Bekijk je geheime opdracht op je telefoon. Voer hem ongemerkt uit, en vertrouw niemand.`,
  missionReveal: 'Tijd voor de ontknoping van de saboteurs! Is jouw geheime opdracht gelukt? Meld het nu, op je telefoon.',
  /** Voorstellen in de introductie, in de volgorde van de desks. */
  player: (name: string, i: number) => `${i === 3 ? 'En ' : ''}${name}, van de ${['Vossen', 'Gieren', 'Slangen', 'Haaien'][i]}.`,
  buzz: (name: string) => `${name}, zeg het maar!`,
  winner: (name: string) => `En de winnaar van De Bondgenoten, kersteditie, is: ${name}! Van harte gefeliciteerd!`,
}

/** Studio-opening op tv: lang genoeg voor het welkomstwoord. */
export const studioSecs = (presenter: boolean) => presenter ? Math.max(5, voiceSecs(say.welcome) + .8) : 5
export const introSecs = (presenter: boolean) => 26.4 + studioSecs(presenter) + 5.5 + 4 * 3.6 + 8

/** Alle vaste zinnen bij een vragenlijst; gebruikt om de stem op te nemen. */
export function allLines(qs: Question[], names: string[]): string[] {
  const out = [say.welcome, say.missionBrief, say.missionReveal, ...[1, 2, 3, 4, 5, 6, 7, 8].map(say.round), ...names.map(say.player), ...names.flatMap(n => [say.buzz(n), say.winner(n)])]
  for (const q of qs) {
    if (q.kind === 'mission' || q.round_no === MISSION_ROUND) continue
    if (q.kind === 'hints') (q.body.hints || []).forEach((_, i) => out.push(say.hint(q.body.hints, i + 1)))
    else out.push(say.question({ kind: q.kind, text: q.body.text }))
    if (q.kind === 'wager') out.push(say.wager(q.category))
  }
  return [...new Set(out.filter(Boolean))]
}
