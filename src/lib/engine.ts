import { isNetworkError, retry, rpc, sb, sleep } from './supabase'
import { matches } from './grading'
import { serverNow } from './useGame'
import { MISSION_ROUND } from '../content/rounds'
import { say, voiceSecs } from './speech'
import { byBondOrder, ranked } from './bonds'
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
  constructor(private c: HostCtx, private onState: (s: GameState | null) => void) {}
  get s(): GameState { return this.c.game.state }

  async write(patch: Partial<GameState>, status?: Game['status']) {
    const next: GameState = { ...this.s, ...(patch.screen ? { advance_at: undefined } : {}), ...patch, rev: Math.max(serverNow(), (this.s.rev || 0) + 1) }
    const before = this.c.game
    this.c.game = { ...this.c.game, state: next }
    this.onState(next)
    try { await retry(() => rpc('bg_host_set_state', { p_game: this.c.gid, p_secret: this.c.secret, p_state: next, p_status: status ?? null })) }
    catch (e) { this.c.game = before; this.onState(null); throw e }   // niet gelukt: terug, zodat de regie het opnieuw probeert
  }
  async patchItem(patch: Partial<LiveItem>) {
    if (!this.s.item) return
    await this.write({ item: { ...this.s.item, ...patch } })
  }

  // ---------- algemene schermen ----------
  lobby() { return this.write({ screen: 'lobby' }, 'lobby') }
  intro() { return this.write({ screen: 'intro', intro: Date.now() }, 'live') }
  ranking() { return this.write({ screen: 'ranking' }) }
  /**
   * Cadeaumoment. Krijgt een eigen volgnummer en staat open voor 'claim', zodat de ontvangers op hun
   * telefoon 'Alles uitgepakt' kunnen melden (via dezelfde databasefunctie als de antwoorden).
   */
  gifts(mid = false) {
    const seq = (this.s.seq || 0) + 1, now = serverNow()
    const base: LiveItem = this.s.item ?? { seq, round: this.s.round ?? 0, index: -1, total: 0, kind: 'open', points: 0, phase: 'claim', revealed: true }
    return this.write({
      screen: 'gifts', seq, gift: { at: !mid && this.s.results_at && this.s.screen === 'round_results' ? this.s.results_at : iso(now), mid, back: (this.s.qIndex ?? -1) + (this.s.item && !this.s.item.revealed && !this.s.item.brief && this.s.item.kind !== 'board' ? 0 : 1) },
      item: { ...base, seq, phase: 'claim', phase_at: iso(now), ends_at: null, next_at: undefined, speak: undefined, open_at: null, revealed: true, fast: null, remaining: null },
    })
  }
  showItem() {
    const it = this.s.item
    return this.write({ screen: 'item', item: it?.next_at ? { ...it, next_at: undefined } : it })
  }

  // ---------- presentator ----------
  /** Voorleestijd in sec, met een kleine marge zodat elk scherm de vraag op tijd binnen heeft. */
  private lead(text: string) { return this.c.settings.presenter && text ? voiceSecs(text) + 1.4 : 0 }
  /** Voorlezen, en daarna pas voor iedereen tegelijk open. */
  private reading(text: string, secs: number): Partial<LiveItem> {
    const now = serverNow(), lead = this.lead(text), open = now + lead * 1000
    return { speak: { at: now, text }, open_at: lead ? iso(open) : null, phase_at: iso(open), ends_at: secs ? iso(open + secs * 1000) : null }
  }

  // ---------- automatische regie ----------
  /** Iedereen heeft geantwoord: laat de klok in 2 seconden naar 0 razen. */
  async fastForward() {
    const it = this.s.item; if (!it?.ends_at || it.revealed || it.fast) return
    const now = serverNow()
    const left = (new Date(it.ends_at).getTime() - now) / 1000
    await this.patchItem({ fast: { at: iso(now), left }, ends_at: iso(now + 2000) })
  }
  /** Tijdstip van het volgende onderdeel vastleggen, of vasthouden (null). */
  async planNext(sec: number | null) { await this.patchItem({ next_at: sec == null ? null : iso(serverNow() + sec * 1000) }) }

  async pause(on: boolean) {
    const it = this.s.item
    let item = it
    if (it && on) {
      const reread = !it.revealed && !!it.open_at && new Date(it.open_at).getTime() > serverNow()
      item = { ...it, fast: null, next_at: it.next_at ? undefined : it.next_at, reread,
        remaining: it.ends_at && !reread ? Math.max(0, new Date(it.ends_at).getTime() - serverNow()) : null, ends_at: null }
    }
    if (it && !on) {
      if (it.reread) item = { ...it, reread: false, ...this.reading(it.speak?.text || '', it.duration || 0) }
      else if (it.remaining != null) item = { ...it, ends_at: iso(serverNow() + it.remaining), remaining: null }
    }
    await this.write({ paused: on, item, advance_at: on && this.s.advance_at ? undefined : this.s.advance_at }, on ? 'paused' : 'live')
  }

  // ---------- rondes ----------
  startRound(n: number) {
    const m = this.s.mission
    if (m && !m.done && n !== MISSION_ROUND && n > m.until) return this.startMissionReveal()   // eerst de saboteurs ontmaskeren
    return this.write({ screen: 'round_intro', round: n, qIndex: -1, item: null, advance_at: undefined }, 'live')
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

  /** Ronde die nu logisch volgt (na de ontknoping van de saboteurs dus niet weer ronde 4). */
  nextRound(): number {
    const m = this.s.mission, r = this.s.round ?? 0
    return r === MISSION_ROUND && m?.done ? Math.max(r + 1, m.until + 1) : r + 1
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
    const text = say.question({ kind: q.kind, text: q.body.text })
    switch (q.kind) {
      case 'mc': item = { ...base, options: q.body.options, ...this.reading(text, secs) }; break
      case 'open': item = { ...base, ...this.reading(text, secs) }; break
      case 'music': item = { ...base, audio: q.body.audio, play: Date.now(), ...this.reading(text, secs) }; break
      case 'hints': item = { ...base, hints: q.body.hints || [], hints_shown: 1, ...this.reading(say.hint(q.body.hints, 1), secs) }; break
      case 'buzzer': item = { ...base, phase: 'buzz', out: [], ...this.reading(text, 0) }; break
      case 'wager': item = { ...base, phase: 'wager', options: q.body.options, wagers: q.body.wagers || [1, 2, 3, 5], duration: this.c.settings.timers.wager,
        speak: { at: now, text: say.wager(q.category) }, ends_at: this.c.settings.timers.wager ? iso(now + (this.lead(say.wager(q.category)) + this.c.settings.timers.wager) * 1000) : null }; break
      case 'board': item = { ...base, phase: 'closed', board: q.body.board, ...this.reading(text, secs || 30), board_hidden: false }; break
      case 'mission': {
        await rpc('bg_host_assign_missions', { p_game: this.c.gid, p_secret: this.c.secret, p_seq: seq })
        item = { ...base, phase: 'closed', brief: true, speak: { at: now, text: say.missionBrief }, text: 'De saboteurs zijn actief…' }
        await this.write({ screen: 'item', seq, qIndex: index, item, mission: { seq, until: this.c.settings.missionUntil } })
        return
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
    await this.patchItem({ fast: null, ends_at: iso(Math.max(base, serverNow()) + sec * 1000), phase: it.phase === 'closed' && it.kind !== 'board' ? (it.kind === 'buzzer' ? 'buzz' : 'answer') : it.phase })
  }
  async nextHint() {
    const it = this.s.item; if (!it || !it.hints) return
    const secs = it.phase === 'answer' ? it.duration : 0
    const n = Math.min((it.hints_shown || 1) + 1, it.hints.length), text = say.hint(it.hints, n)
    await this.patchItem({ hints_shown: n, speak: { at: serverNow(), text }, ends_at: secs ? iso(serverNow() + (this.lead(text) + secs) * 1000) : null })
  }
  async replayAudio() { await this.patchItem({ play: Date.now() }) }
  async hideBoard() { await this.patchItem({ board_hidden: true, ends_at: null }) }

  async answers(seq?: number): Promise<AnswerRow[]> {
    const s = seq ?? this.s.item?.seq
    if (!s) return []
    return retry(() => rpc<AnswerRow[]>('bg_host_answers', { p_game: this.c.gid, p_secret: this.c.secret, p_seq: s }))
  }

  async openWagerQuestion() {
    const it = this.s.item; if (!it || it.kind !== 'wager') return
    const rows = await this.answers()
    const shown: Record<string, number> = {}
    for (const r of rows) if (r.slot === 'wager') shown[r.player_id] = Number(r.payload?.amount) || 0
    for (const p of this.c.players) if (p.claimed && !shown[p.id]) shown[p.id] = Math.min(...(it.wagers || [1]))   // te laat: laagste inzet
    const secs = this.c.questions.find(x => x.id === it.qid)?.body.seconds || this.c.settings.timers.mc
    await this.patchItem({ wagers_shown: shown, phase: 'answer', fast: null, duration: secs, ...this.reading(say.question(it), secs) })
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
      revealed: true, phase: 'closed', ends_at: null, fast: null, results: res,
      correct_text: q.answer.display ?? (q.body.options && q.answer.correct != null ? q.body.options[q.answer.correct] : ''),
      correct_index: q.answer.correct,
    })
    for (const [pid, r] of Object.entries(res)) {
      if (r.pts) await this.scoreOnce(pid, r.pts, `R${it.round} vraag ${it.index + 1} #${it.seq}`, q.kind !== 'wager')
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

  /**
   * Punten voor een vraag, precies één keer. Bij slechte wifi kan een verzoek verloren gaan of juist dubbel
   * aankomen (browsers sturen soms zelf opnieuw). Het logboek beslist: ontbreekt de regel, dan alsnog toekennen;
   * staat hij er dubbel in, dan wordt het verschil meteen rechtgezet.
   */
  private async scoreOnce(pid: string, delta: number, reason: string, applyMods = true) {
    const fix = `${reason} (correctie)`
    for (let i = 0; i < 6; i++) {
      const rows = await retry(async () => {
        const { data, error } = await sb.from('bg_score_log').select('delta,reason').eq('game_id', this.c.gid).eq('player_id', pid).order('id')
        if (error) throw new Error(error.message)
        return (data as { delta: number; reason: string }[]).filter(r => r.reason === reason || r.reason === fix)
      }, 6)
      const first = rows.find(r => r.reason === reason)
      const over = first ? rows.reduce((a, r) => a + r.delta, 0) - first.delta : 0
      if (first && !over) return
      try { await (first ? this.score(pid, -over, fix, false) : this.score(pid, delta, reason, applyMods)) }
      catch (e) { if (!isNetworkError(e)) throw e; await sleep(400) }   // misschien wel aangekomen: opnieuw kijken
    }
  }

  // ---------- buzzer ----------
  buzzOrder(): Player[] {
    const it = this.s.item; if (!it) return []
    return this.c.players.filter(p => p.buzz_seq === it.seq && p.buzz_at)
      .sort((a, b) => new Date(a.buzz_at!).getTime() - new Date(b.buzz_at!).getTime())
  }
  /** De snelste typt zijn antwoord op de telefoon. */
  async askBuzzer(pid: string) {
    await this.patchItem({ phase: 'answer', answering: pid, duration: 15, ends_at: iso(serverNow() + 15000) })
  }
  checkBuzz(rows: AnswerRow[], pid: string): boolean {
    const q = this.c.questions.find(x => x.id === this.s.item?.qid)
    return matches(rows.find(r => r.player_id === pid && r.slot === 'answer')?.payload?.text, q?.answer.accept)
  }
  async judgeBuzz(pid: string, ok: boolean) {
    const it = this.s.item; if (!it || it.revealed) return
    const q = this.c.questions.find(x => x.id === it.qid)
    if (ok) {
      const results = { ...(it.results || {}), [pid]: { ok: true, pts: it.points } }
      await this.patchItem({ revealed: true, phase: 'closed', ends_at: null, results, correct_text: q?.answer.display ?? q?.answer.accept?.[0] })
      await this.scoreOnce(pid, it.points, `R${it.round} snelheidsvraag #${it.seq}`)
    } else {
      const pen = this.c.settings.buzzerPenalty
      const results = { ...(it.results || {}), [pid]: { ok: false, pts: pen ? -pen : 0 } }
      await this.patchItem({ out: [...(it.out || []), pid], results, phase: 'buzz', answering: null, ends_at: null })
      if (pen) await this.scoreOnce(pid, -pen, `R${it.round} fout gebuzzd #${it.seq}`, false)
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
  /** Ontknoping: iedereen meldt op de telefoon of de opdracht gelukt is. */
  async startMissionReveal() {
    const seq = (this.s.seq || 0) + 1
    const items = roundItems(MISSION_ROUND, this.c.questions)
    await this.write({
      screen: 'item', round: MISSION_ROUND, seq, qIndex: 0, advance_at: undefined,
      item: { seq, qid: 'missions', round: MISSION_ROUND, index: 0, total: items.length || 1, kind: 'mission', points: items[0]?.points ?? 3, phase: 'claim', phase_at: iso(serverNow()), speak: { at: serverNow(), text: say.missionReveal }, revealed: false, results: {}, text: 'Is jouw opdracht gelukt?' },
    }, 'live')
  }
  /** Meldingen verwerken (wat de quizmaster zelf al beoordeelde blijft staan) en onthullen. */
  async settleMissions() {
    const seq = this.s.mission?.seq
    const [rows, ms] = await Promise.all([this.answers(), this.missions()])
    for (const p of this.c.players) {
      const m = ms.find(x => x.player_id === p.id)?.mission
      if (!m || m.seq !== seq || this.s.item?.results?.[p.id]) continue
      const c = rows.find(r => r.player_id === p.id && r.slot === 'claim')
      await this.judgeMission(p.id, !!c && c.payload?.ok !== false, m.points ?? 3)
    }
    await this.revealMissions()
  }
  async judgeMission(pid: string, ok: boolean, points: number) {
    const it = this.s.item; if (!it) return
    const prev = it.results?.[pid]
    if (prev) return
    await this.patchItem({ results: { ...(it.results || {}), [pid]: { ok, pts: ok ? points : 0 } } })
    if (ok) await this.scoreOnce(pid, points, `R${it.round} geheime opdracht #${this.s.mission?.seq ?? it.seq}`)
  }
  async revealMissions() {
    const it = this.s.item; if (!it) return
    const ms = await this.missions()
    const list = this.c.players.map(p => {
      const m = ms.find(x => x.player_id === p.id)?.mission
      const r = it.results?.[p.id]
      return { player: p.id, text: m && m.seq === this.s.mission?.seq ? m.text : '—', ok: r ? r.ok : null }
    })
    await this.write({ mission: this.s.mission ? { ...this.s.mission, done: true } : null, item: { ...this.s.item!, missions_reveal: list, revealed: true, phase: 'closed' } })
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
    await this.write({ screen: 'round_results', results_at: iso(serverNow()), roundResults: { round, deltas: this.roundDeltas(round) } })
  }
  async grant(pid: string, n: number, reason: string): Promise<number> {
    if (n <= 0) return 0
    return rpc<number>('bg_host_grant_rights', { p_game: this.c.gid, p_secret: this.c.secret, p_player: pid, p_count: n, p_reason: reason, p_round: this.s.round ?? null })
  }
  /**
   * Cadeaurechten na een vraag. `issued`/`total` = al uitgedeelde rechten / cadeaus onder de boom.
   * 'spread': gelijkmatig over alle vragen van de avond, zodat er tot en met de finale iets te winnen valt.
   * Bij meer goede antwoorden dan rechten gaat degene met de minste rechten voor, daarna de snelste.
   */
  async award(correct: string[], earned: Record<string, number>, total: number, issued: number) {
    const mode = this.c.settings.giftMode, it = this.s.item
    if (mode === 'off' || !it?.qid) return
    const played = [...new Set([...(this.s.played || []), it.qid])]
    const target = this.giftTarget(total, played.length)
    let left = mode === 'all' ? correct.length : Math.max(0, target - issued)
    const most = mode === 'all' ? 1 : 3   // veel cadeaus onder de boom: dan levert een goed antwoord er soms 2 of 3 op
    const order = correct.map((id, i) => ({ id, i })).sort((a, b) => (earned[a.id] || 0) - (earned[b.id] || 0) || a.i - b.i)
    const gifts: string[] = []
    for (let i = 0; i < most; i++) for (const { id } of order) {
      if (left <= 0) break
      if (await this.grant(id, 1, `R${it.round} goed antwoord`)) { gifts.push(id); left-- }
    }
    await this.write({ played, item: { ...this.s.item!, gifts } })
  }
  /** Zoveel rechten horen er na `played` vragen uitgedeeld te zijn. */
  private giftTarget(total: number, played: number) {
    const counted = this.c.questions.filter(q => q.kind !== 'board' && q.kind !== 'mission').length || 1
    return Math.ceil(total * Math.min(1, played / counted))
  }
  /**
   * Vlak voor een cadeaumoment: waren er weinig goede antwoorden, dan loopt het uitdelen achter. Die rechten gaan
   * nu naar wie er het minst verdiende, zodat er later op de avond geen berg cadeaus in één keer ligt.
   */
  async catchUp(earned: Record<string, number>, total: number, issued: number) {
    if (this.c.settings.giftMode !== 'spread' || !total) return
    const have = { ...earned }, full = new Set<string>()
    for (let left = this.giftTarget(total, (this.s.played || []).length) - issued; left > 1;) {
      const p = ranked(this.c.players).reverse().filter(p => !full.has(p.id)).sort((a, b) => (have[a.id] || 0) - (have[b.id] || 0))[0]
      if (!p) break
      if (await this.grant(p.id, 1, 'Troostcadeau')) { have[p.id] = (have[p.id] || 0) + 1; left-- } else full.add(p.id)
    }
  }
  /** Na de laatste ronde: alle overgebleven rechten om de beurt verdelen, zodat geen cadeau blijft liggen. */
  async awardRest() {
    if (this.c.settings.giftMode === 'off') return
    for (let guard = 0; guard < 60; guard++) {
      let n = 0
      for (const p of ranked(this.c.players)) n += await this.grant(p.id, 1, 'Slotverdeling')
      if (!n) break
    }
  }
  async right(id: string, status: string, recipient?: string | null) {
    await rpc('bg_host_right', { p_game: this.c.gid, p_secret: this.c.secret, p_right: id, p_status: status, p_recipient: recipient ?? null })
  }

  async finale() { await this.startRound(8) }
  async end() {
    if (this.s.mission && !this.s.mission.done) return this.startMissionReveal()
    await this.breakTie()
    await this.write({ screen: 'end', endStep: 0, item: null }, 'finished')
  }
  /** Gelijke stand bovenaan: wie de meeste vragen goed had wint, tenzij de quizmaster zelf een volgorde heeft ingesteld. */
  private async breakTie() {
    const ps = byBondOrder(this.c.players), top = Math.max(...ps.map(p => p.score))
    if (ps.filter(p => p.score === top).length < 2 || ps.some((p, i) => p.tiebreak !== i + 1)) return
    const good = (id: string) => new Set(this.c.log.filter(l => l.player_id === id && l.delta > 0 && /^R\d/.test(l.reason || '')).map(l => l.reason)).size
    const order = [...ps].sort((a, b) => good(b.id) - good(a.id) || a.tiebreak - b.tiebreak)
    for (const [i, p] of order.entries()) if (p.tiebreak !== i + 1)
      await retry(() => rpc('bg_host_player', { p_game: this.c.gid, p_secret: this.c.secret, p_player: p.id, p_tiebreak: i + 1 }))
  }
  async endStep(n: number) { await this.write({ screen: 'end', endStep: n }) }
}
