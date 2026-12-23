export type BondId = 'vossen' | 'gieren' | 'slangen' | 'haaien'

export type QKind = 'mc' | 'open' | 'music' | 'buzzer' | 'hints' | 'wager' | 'board' | 'mission'

export interface BoardTile { emoji: string; label: string; color: string }

export interface QBody {
  text?: string
  options?: string[]
  hints?: string[]
  audio?: string          // pad of URL naar muziekfragment (ronde 4)
  image?: string          // optionele afbeelding bij de vraag
  board?: BoardTile[]     // geheugenbord (ronde 2)
  wagers?: number[]       // inzetopties (ronde 7)
  seconds?: number        // eigen timer voor deze vraag
}
export interface QAnswer {
  correct?: number        // index van juiste optie (mc / wager / board-vragen)
  accept?: string[]       // geaccepteerde antwoorden (open / hints / buzzer)
  artist?: string[]       // muziek: geaccepteerde artiesten
  title?: string[]        // muziek: geaccepteerde titels
  display?: string        // hoe het juiste antwoord op tv verschijnt
}
export interface Question {
  id?: string
  round_no: number
  sort: number
  kind: QKind
  category?: string | null
  difficulty: number
  points: number
  body: QBody
  answer: QAnswer
}

export interface Player {
  id: string
  game_id: string
  bond: BondId
  name: string
  score: number
  tiebreak: number
  claimed: boolean
  last_seen: string | null
  answered_seq: number | null
  answered_at: string | null
  buzz_seq: number | null
  buzz_at: string | null
  mods: { double?: boolean; sabotaged?: boolean; ally?: string; allin?: boolean }
}

export interface GiftTarget { game_id: string; player_id: string; total: number }
export interface GiftRight {
  id: string; game_id: string; earner_id: string
  status: 'open' | 'chosen' | 'used' | 'void'
  recipient_id: string | null; reason: string | null; round_no: number | null
  created_at: string; chosen_at: string | null; used_at: string | null
}
export type CardType = 'JOKER' | 'SABOTAGE' | 'DUBBELSPEL' | 'BONDGENOOT' | 'ALLES_OF_NIETS' | 'WISSEL'
export interface Card {
  id: string; game_id: string; player_id: string; type: CardType
  status: 'available' | 'used'; target_id: string | null; created_at: string; used_at: string | null
}
export interface GameEvent { id: number; game_id: string; type: string; data: any; created_at: string }
export interface ScoreLog { id: number; game_id: string; player_id: string; delta: number; reason: string | null; round_no: number | null; created_at: string }

export type Screen =
  | 'lobby' | 'intro' | 'ranking' | 'round_intro' | 'item' | 'round_results'
  | 'gifts' | 'final_intro' | 'end'

export type Phase = 'answer' | 'wager' | 'buzz' | 'claim' | 'closed'

export interface ItemResult { ok: boolean; pts: number; text?: string; wager?: number }

export interface LiveItem {
  seq: number
  qid?: string
  round: number
  index: number
  total: number
  num?: number                    // vraagnummer (zonder bord/opdrachten)
  count?: number
  kind: QKind
  points: number
  category?: string | null
  text?: string
  options?: string[]
  hints?: string[]
  hints_shown?: number
  audio?: string
  image?: string
  board?: BoardTile[]
  board_hidden?: boolean
  wagers?: number[]
  wagers_shown?: Record<string, number>
  phase: Phase
  phase_at?: string
  speak?: { at: number; text: string }   // presentator op tv (servertijd in ms)
  open_at?: string | null         // tot dit moment leest de presentator voor; daarna kan iedereen tegelijk reageren
  reread?: boolean                // gepauzeerd tijdens het voorlezen: opnieuw voorlezen bij hervatten
  answering?: string | null       // buzzer: deze speler typt nu zijn antwoord
  ends_at?: string | null
  duration?: number
  fast?: { at: string; left: number } | null  // iedereen klaar: klok raast van `left` sec naar 0
  next_at?: string | null         // automatisch door naar het volgende onderdeel (null = vastgehouden)
  remaining?: number | null       // bewaard tijdens pauze
  out?: string[]                  // buzzer: spelers die fout hadden
  revealed?: boolean
  correct_text?: string
  correct_index?: number
  results?: Record<string, ItemResult>
  gifts?: string[]                // spelers die met deze vraag een cadeaurecht verdienden
  play?: number                   // nonce: tv speelt fragment af
  brief?: boolean                 // opdrachten zijn net uitgedeeld en lopen door in de volgende rondes
  missions_reveal?: { player: string; text: string; ok: boolean | null }[]
}

export interface GameState {
  screen: Screen
  rev?: number                    // loopt op bij iedere wijziging: oudere standen worden genegeerd
  director?: string               // dit dashboard voert de automatische regie (nooit twee tegelijk)
  seq: number
  paused?: boolean
  round?: number | null
  qIndex?: number
  item?: LiveItem | null
  intro?: number                  // nonce: start introductie op tv
  roundResults?: { round: number; deltas: Record<string, number> }
  mission?: { seq: number; until: number; done?: boolean } | null  // lopende geheime opdrachten
  advance_at?: string | null        // ronde-introductie: automatisch beginnen (null = vastgehouden)
  gift?: { at: string; mid: boolean; back: number } | null   // lopend cadeaumoment; mid = midden in de ronde, daarna verder met onderdeel `back`
  results_at?: string             // sinds wanneer de rondeuitslag in beeld is
  played?: string[]               // al gespeelde vragen (voor eerlijke verdeling van cadeaurechten)
  winner?: string | null
  endStep?: number
}

export interface Settings {
  sound: boolean
  timers: { mc: number; open: number; music: number; wager: number; board: number; hints: number }
  musicBonus: number
  buzzerPenalty: number
  giftDefaults: number[]          // rechten voor 1e, 2e, 3e, 4e plaats per ronde
  hintPoints: boolean             // ronde 6: meer punten bij minder hints
  showSpoilers: boolean
  test?: boolean                  // testsessie met eigen testvragen
  autoReveal: boolean             // onthullen als de timer afloopt of iedereen klaar is
  giftMode: 'spread' | 'all' | 'off'   // cadeaurecht bij goed antwoord: verdeeld over de avond / altijd / uit
  missionUntil: number            // geheime opdrachten lopen door t/m deze ronde
  presenter: boolean              // vragen voorlezen op tv
  buzzAuto: boolean               // buzzer: antwoord typen en automatisch nakijken
  giftBreak: number               // na zoveel sec mag iedereen op 'Toch verder' drukken als iemand 'Klaar' vergeet
  studio3d: boolean               // tv: 3D-studio met bewegende camera
  giftEvery: number               // tussendoor een cadeaumoment na ongeveer zoveel vragen (0 = alleen na de ronde)
  autoNext: number                // sec na het antwoord automatisch verder (0 = handmatig)
}

export interface Game {
  id: string
  code: string
  title: string
  status: 'lobby' | 'live' | 'paused' | 'finished'
  state: GameState
  settings: Partial<Settings>
  created_at: string
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  timers: { mc: 20, open: 35, music: 30, wager: 25, board: 30, hints: 20 },
  musicBonus: 1,
  buzzerPenalty: 0,
  giftDefaults: [2, 1, 1, 0],
  hintPoints: true,
  showSpoilers: false,
  autoReveal: true,
  giftMode: 'spread',
  missionUntil: 7,
  presenter: true,
  buzzAuto: true,
  giftBreak: 90,
  giftEvery: 5,
  studio3d: true,
  autoNext: 8,
}

export function settingsOf(g?: Game | null): Settings {
  const s = (g?.settings || {}) as Partial<Settings>
  return { ...DEFAULT_SETTINGS, ...s, timers: { ...DEFAULT_SETTINGS.timers, ...(s.timers || {}) } }
}
