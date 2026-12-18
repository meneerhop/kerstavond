import { rpc } from './supabase'
import { matches } from './grading'
import { serverNow } from './useGame'
import { ranked } from './bonds'
import type { Game, GameState, ItemResult, LiveItem, Player, Question, ScoreLog, Settings } from './types'

export interface HostCtx {
  gid: string
  secret: string
  game: Game
  players: Player[]
  questions: Question[]
  settings: Settings
  log: ScoreLog[]
}

export interface AnswerRow { player_id: string; slot: string; payload: any; ctx: any; created_at: string }

/** De onderdelen van een ronde in speelvolgorde. Ronde met opdrachten krijgt één opdrachtblok. */
export function roundItems(round: number, qs: Question[]): Question[] {
  const list = qs.filter(q => q.round_no === round && q.kind !== 'mission').sort((a, b) => a.sort - b.sort)
  if (qs.some(q => q.round_no === round && q.kind === 'mission')) {
    const m = qs.filter(q => q.round_no === round && q.kind === 'mission')
    list.unshift({ id: 'missions', round_no: round, sort: -1, kind: 'mission', difficulty: 2, points: m[0]?.points ?? 3,
      body: { text: 'Geheime opdrachten' }, answer: {} })
  }
  return list
}

const iso = (ms: number) => new Date(ms).toISOString()

export class Host {
  constructor(private c: HostCtx, private onState: (s: GameState) => void) {}
  get s(): GameState { return this.c.game.state }

  async write(patch: Partial<GameState>, status?: Game['status']) {
    const next: GameState = { ...this.s, ...patch }
    this.c.game = { ...this.c.game, state: next }
    this.onState(next)
    await rpc('bg_host_set_state', { p_game: this.c.gid, p_secret: this.c.secret, p_state: next, p_status: status ?? null })
  }
  async patchItem(patch: Partial<LiveItem>) {
    if (!this.s.item) return
    await this.write({ item: { ...this.s.item, ...patch } })
  }

  // ---------- algemene schermen ----------
  lobby() { return this.write({ screen: 'lobby' }, 'lobby') }
  intro() { return this.write({ screen: 'intro', intro: Date.now() }, 'live') }
  ranking() { return this.write({ screen: 'ranking' }) }
  gifts() { return this.write({ screen: 'gifts' }) }
  showItem() { return this.write({ screen: 'item' }) }

  async pause(on: boolean) {
    const it = this.s.item
    let item = it
    if (it && on && it.ends_at) item = { ...it, remaining: Math.max(0, new Date(it.ends_at).getTime() - serverNow()), ends_at: null }
    if (it && !on && it.remaining != null) item = { ...it, ends_at: iso(serverNow() + it.remaining), remaining: null }
    await this.write({ paused: on, item }, on ? 'paused' : 'live')
  }

  // ---------- rondes ----------
  startRound(n: number) {
    return this.write({ screen: 'round_intro', round: n, qIndex: -1, item: null }, 'live')
  }

  timerFor(q: Question): number {
    if (q.body.seconds) return q.body.seconds
    const t = this.c.settings.timers
    switch (q.kind) {
      case 'mc': return t.mc
      case 'open': return t.open
      case 'music': return t.music
      case 'wager': return t.mc
      case 'board': return t.board
      case 'hints': return t.hints
      default: return 0
    }
  }

  async startItem(index: number) {
    const round = this.s.round ?? 1
    const items = roundItems(round, this.c.questions)
    const q = items[index]
    if (!q) return
    const seq = (this.s.seq || 0) + 1
    const now = serverNow()
    const secs = this.timerFor(q)
    const numbered = items.filter(x => x.kind !== 'board' && x.kind !== 'mission')
    const base: LiveItem = {
      seq, qid: q.id, round, index, total: items.length, num: numbered.indexOf(q) + 1, count: numbered.length, kind: q.kind, points: q.points, category: q.category,
      text: q.body.text, image: q.body.image, phase: 'answer', phase_at: iso(now), ends_at: null, duration: secs,
      revealed: false, results: {},
    }
    let item: LiveItem = base
    switch (q.kind) {
      case 'mc': item = { ...base, options: q.body.options, ends_at: secs ? iso(now + secs * 1000) : null }; break
      case 'open': item = { ...base, ends_at: secs ? iso(now + secs * 1000) : null }; break
      case 'music': item = { ...base, audio: q.body.audio, play: Date.now(), ends_at: secs ? iso(now + secs * 1000) : null }; break
      case 'hints': item = { ...base, hints: q.body.hints || [], hints_shown: 1, ends_at: null }; break
      case 'buzzer': item = { ...base, phase: 'buzz', out: [] }; break
      case 'wager': item = { ...base, phase: 'wager', options: q.body.options, wagers: q.body.wagers || [1, 2, 3, 5], duration: this.c.settings.timers.mc }; break
      case 'board': item = { ...base, phase: 'closed', board: q.body.board, ends_at: iso(now + (secs || 30) * 1000), board_hidden: false }; break
      case 'mission': {
        await rpc('bg_host_assign_missions', { p_game: this.c.gid, p_secret: this.c.secret, p_seq: seq })
        item = { ...base, phase: 'claim', text: 'De saboteurs zijn actief…' }
        break
      }
    }
    await this.write({ screen: 'item', seq, qIndex: index, item })
  }

  async closeItem() {
    if (!this.s.item) return
    await this.patchItem({ phase: 'closed', ends_at: null, remaining: null })
  }
  async extendTimer(sec: number) {
    const it = this.s.item; if (!it) return
    const base = it.ends_at ? new Date(it.ends_at).getTime() : serverNow()
    await this.patchItem({ ends_at: iso(Math.max(base, serverNow()) + sec * 1000), phase: it.phase === 'closed' && it.kind !== 'board' ? (it.kind === 'buzzer' ? 'buzz' : 'answer') : it.phase })
  }
  async nextHint() {
    const it = this.s.item; if (!it || !it.hints) return
    await this.patchItem({ hints_shown: Math.min((it.hints_shown || 1) + 1, it.hints.length) })
  }
  async replayAudio() { await this.patchItem({ play: Date.now() }) }
  async hideBoard() { await this.patchItem({ board_hidden: true, ends_at: null }) }

  async answers(seq?: number): Promise<AnswerRow[]> {
    const s = seq ?? this.s.item?.seq
    if (!s) return []
    return rpc<AnswerRow[]>('bg_host_answers', { p_game: this.c.gid, p_secret: this.c.secret, p_seq: s })
  }

  async openWagerQuestion() {
    const it = this.s.item; if (!it || it.kind !== 'wager') return
    const rows = await this.answers()
    const shown: Record<string, number> = {}
    for (const r of rows) if (r.slot === 'wager') shown[r.player_id] = Number(r.payload?.amount) || 0
    const now = serverNow()
    const secs = it.duration || this.c.settings.timers.mc
    await this.patchItem({ wagers_shown: shown, phase: 'answer', phase_at: iso(now), ends_at: iso(now + secs * 1000) })
  }

  /** Automatisch oordeel per speler (voor het overzicht van de quizmaster). */
  grade(rows: AnswerRow[]): Record<string, ItemResult> {
    const it = this.s.item
    const q = this.c.questions.find(x => x.id === it?.qid)
    const out: Record<string, ItemResult> = {}
    if (!it || !q) return out
    const mine = (pid: string, slot = 'answer') => rows.find(r => r.player_id === pid && r.slot === slot)
    for (const p of this.c.players) {
      const a = mine(p.id)
      switch (q.kind) {
        case 'mc': {
          const ch = a?.payload?.choice
          const ok = ch != null && ch === q.answer.correct
          out[p.id] = { ok, pts: ok ? q.points : 0, text: ch != null ? q.body.options?.[ch] : undefined }
          break
        }
        case 'wager': {
          const w = it.wagers_shown?.[p.id] ?? Number(mine(p.id, 'wager')?.payload?.amount ?? 0)
          const ch = a?.payload?.choice
          const ok = ch != null && ch === q.answer.correct
          out[p.id] = { ok, pts: w ? (ok ? w : -w) : 0, wager: w, text: ch != null ? q.body.options?.[ch] : undefined }
          break
        }
        case 'open': {
          const ok = matches(a?.payload?.text, q.answer.accept)
          out[p.id] = { ok, pts: ok ? q.points : 0, text: a?.payload?.text }
          break
        }
        case 'hints': {
          const ok = matches(a?.payload?.text, q.answer.accept)
          const n = q.body.hints?.length || 5
          const shown = Math.max(1, Number(a?.ctx?.hints_shown) || 1)
          const pts = ok ? (this.c.settings.hintPoints ? q.points * (n - shown + 1) : q.points) : 0
          out[p.id] = { ok, pts, text: a ? `${a.payload?.text || ''} (na hint ${shown})` : undefined }
          break
        }
        case 'music': {
          const ar = matches(a?.payload?.artist, q.answer.artist)
          const ti = matches(a?.payload?.title, q.answer.title)
          const pts = (ar ? q.points : 0) + (ti ? q.points : 0) + (ar && ti ? this.c.settings.musicBonus : 0)
          out[p.id] = { ok: ar || ti, pts, text: a ? `${a.payload?.artist || '–'} / ${a.payload?.title || '–'}${ar && ti ? ' ★' : ar ? ' (artiest)' : ti ? ' (titel)' : ''}` : undefined }
          break
        }
      }
    }
    return out
  }

  /** Antwoord onthullen + punten verwerken. overrides: quizmaster zet goed/fout handmatig. */
  async reveal(overrides: Record<string, { ok: boolean; pts?: number }> = {}) {
    const it = this.s.item
    if (!it || it.revealed) return
    const q = this.c.questions.find(x => x.id === it.qid)
    if (!q) { await this.patchItem({ revealed: true, phase: 'closed' }); return }
    const rows = await this.answers()
    const res = this.grade(rows)
    for (const [pid, o] of Object.entries(overrides)) {
      const r = res[pid] || { ok: false, pts: 0 }
      let pts = o.pts ?? r.pts
      if (o.pts == null) {
        if (q.kind === 'wager') pts = r.wager ? (o.ok ? r.wager : -r.wager) : 0
        else if (o.ok && r.pts <= 0) pts = q.kind === 'music' ? q.points * 2 + this.c.settings.musicBonus : q.points
        else if (!o.ok) pts = 0
      }
      res[pid] = { ...r, ok: o.ok, pts }
    }
    // eerst de tv laten onthullen, dan punten verwerken
    await this.patchItem({
      revealed: true, phase: 'closed', ends_at: null, results: res,
      correct_text: q.answer.display ?? (q.body.options && q.answer.correct != null ? q.body.options[q.answer.correct] : ''),
      correct_index: q.answer.correct,
    })
    for (const [pid, r] of Object.entries(res)) {
      if (r.pts) await this.score(pid, r.pts, `R${it.round} vraag ${it.index + 1}`, q.kind !== 'wager')
    }
    if (q.kind === 'wager') {
      for (const p of this.c.players) if (p.mods.allin && (res[p.id]?.wager ?? 0) >= 10) {
        const m = { ...p.mods }; delete m.allin
        await rpc('bg_host_player', { p_game: this.c.gid, p_secret: this.c.secret, p_player: p.id, p_mods: m })
      }
    }
  }

  async score(pid: string, delta: number, reason: string, applyMods = true) {
    return rpc<number>('bg_host_score', {
      p_game: this.c.gid, p_secret: this.c.secret, p_player: pid, p_delta: delta, p_reason: reason,
      p_round: this.s.round ?? null, p_apply_mods: applyMods,
    })
  }

  // ---------- buzzer ----------
  buzzOrder(): Player[] {
    const it = this.s.item; if (!it) return []
    return this.c.players.filter(p => p.buzz_seq === it.seq && p.buzz_at)
      .sort((a, b) => new Date(a.buzz_at!).getTime() - new Date(b.buzz_at!).getTime())
  }
  async judgeBuzz(pid: string, ok: boolean) {
    const it = this.s.item; if (!it || it.revealed) return
    const q = this.c.questions.find(x => x.id === it.qid)
    if (ok) {
      const results = { ...(it.results || {}), [pid]: { ok: true, pts: it.points } }
      await this.patchItem({ revealed: true, phase: 'closed', results, correct_text: q?.answer.display ?? q?.answer.accept?.[0] })
      await this.score(pid, it.points, `R${it.round} snelheidsvraag`)
    } else {
      const pen = this.c.settings.buzzerPenalty
      const results = { ...(it.results || {}), [pid]: { ok: false, pts: pen ? -pen : 0 } }
      await this.patchItem({ out: [...(it.out || []), pid], results })
      if (pen) await this.score(pid, -pen, `R${it.round} fout gebuzzd`, false)
    }
  }
  async revealBuzzAnswer() {
    const it = this.s.item; if (!it) return
    const q = this.c.questions.find(x => x.id === it.qid)
    await this.patchItem({ revealed: true, phase: 'closed', correct_text: q?.answer.display ?? q?.answer.accept?.[0] })
  }

  // ---------- geheime opdrachten ----------
  async missions(): Promise<{ player_id: string; mission: any }[]> {
    return rpc('bg_host_missions', { p_game: this.c.gid, p_secret: this.c.secret })
  }
  async judgeMission(pid: string, ok: boolean, points: number) {
    const it = this.s.item; if (!it) return
    const prev = it.results?.[pid]
    if (prev) return
    await this.patchItem({ results: { ...(it.results || {}), [pid]: { ok, pts: ok ? points : 0 } } })
    if (ok) await this.score(pid, points, `R${it.round} geheime opdracht`)
  }
  async revealMissions() {
    const it = this.s.item; if (!it) return
    const ms = await this.missions()
    const list = this.c.players.map(p => {
      const m = ms.find(x => x.player_id === p.id)?.mission
      const r = it.results?.[p.id]
      return { player: p.id, text: m?.seq === it.seq ? m.text : '—', ok: r ? r.ok : null }
    })
    await this.patchItem({ missions_reveal: list, revealed: true, phase: 'closed' })
  }

  // ---------- rondeuitslag & cadeaus ----------
  roundDeltas(round: number): Record<string, number> {
    const d: Record<string, number> = {}
    for (const p of this.c.players) d[p.id] = 0
    for (const l of this.c.log) if (l.round_no === round) d[l.player_id] = (d[l.player_id] || 0) + l.delta
    return d
  }
  /** Volgorde binnen de ronde: meeste rondepunten, dan totaalstand. */
  roundOrder(round: number): Player[] {
    const d = this.roundDeltas(round)
    const r = ranked(this.c.players)
    return [...this.c.players].sort((a, b) => (d[b.id] - d[a.id]) || (r.indexOf(a) - r.indexOf(b)))
  }
  async showRoundResults() {
    const round = this.s.round ?? 0
    await this.write({ screen: 'round_results', roundResults: { round, deltas: this.roundDeltas(round) } })
  }
  async grant(pid: string, n: number, reason: string): Promise<number> {
    if (n <= 0) return 0
    return rpc<number>('bg_host_grant_rights', { p_game: this.c.gid, p_secret: this.c.secret, p_player: pid, p_count: n, p_reason: reason, p_round: this.s.round ?? null })
  }
  async right(id: string, status: string, recipient?: string | null) {
    await rpc('bg_host_right', { p_game: this.c.gid, p_secret: this.c.secret, p_right: id, p_status: status, p_recipient: recipient ?? null })
  }

  async finale() { await this.startRound(8) }
  async end() { await this.write({ screen: 'end', endStep: 0, item: null }, 'finished') }
  async endStep(n: number) { await this.write({ screen: 'end', endStep: n }) }
}
