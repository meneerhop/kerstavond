import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAwake, useGame, useTick } from '../lib/useGame'
import { errText, rpc } from '../lib/supabase'
import { BONDS, byBondOrder, isOnline, positionOf, ranked } from '../lib/bonds'
import { AnswerRow, Host, roundItems } from '../lib/engine'
import { giftMoment, giftStats, giftStop, maxGrantable } from '../lib/gifts'
import { setSoundEnabled } from '../lib/sound'
import { introSecs, say, voiceSecs } from '../lib/speech'
import { CARD_INFO, KIND_LABEL, MISSION_ROUND, ROUNDS, roundMeta } from '../content/rounds'
import { DEFAULT_QUESTIONS } from '../content/questions'
import { TEST_QUESTIONS } from '../content/testquestions'
import { loadHost, saveHost } from './Home'
import type { CardType, GameState, ItemResult, Player, Question, Settings } from '../lib/types'
import { settingsOf } from '../lib/types'

type Tab = 'overzicht' | 'deelnemers' | 'rondes' | 'cadeaus' | 'instellingen' | 'vragen'

export default function HostPage() {
  const nav = useNavigate()
  const creds = loadHost()
  useEffect(() => { if (!creds) nav('/') }, [creds, nav])
  if (!creds) return null
  return <HostInner creds={creds} />
}

/** Elke browser heeft een eigen kenmerk; zo weet het spel welk dashboard de regie heeft. */
const directorId = (() => {
  try { const k = 'bg_director', v = localStorage.getItem(k) || Math.random().toString(36).slice(2, 12); localStorage.setItem(k, v); return v }
  catch { return Math.random().toString(36).slice(2, 12) }
})()
/** Binnen één browser voert maar één tabblad de regie. Gaat dat dicht, dan neemt het volgende het over. */
function useOnlyTab(gid: string) {
  const [ok, setOk] = useState(!navigator.locks)
  useEffect(() => {
    if (!navigator.locks) return
    const ac = new AbortController()
    let release = () => {}
    navigator.locks.request('bg-regie-' + gid, { signal: ac.signal }, () => new Promise<void>(r => { release = r; setOk(true) })).catch(() => {})
    return () => { ac.abort(); release() }
  }, [gid])
  return ok
}

function HostInner({ creds }: { creds: { id: string; code: string; secret: string } }) {
  const g = useGame(creds.code, { withLog: true })
  const now = useTick(500, true)
  const [tab, setTab] = useState<Tab>('overzicht')
  const [questions, setQuestions] = useState<Question[]>([])
  const [optimistic, setOptimistic] = useState<GameState | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ t: 'err' | 'ok'; m: string } | null>(null)
  const settings = settingsOf(g.game)
  useEffect(() => setSoundEnabled(false), [])
  useAwake()

  const loadQ = useCallback(async () => {
    try { setQuestions(await rpc<Question[]>('bg_host_questions', { p_game: creds.id, p_secret: creds.secret })) }
    catch (e) { setMsg({ t: 'err', m: errText(e) }) }
  }, [creds])
  useEffect(() => { loadQ() }, [loadQ])
  // vragen niet geladen (hapering bij het openen)? Blijven proberen, anders kan er niets worden nagekeken
  useEffect(() => { if (questions.length) return; const i = setInterval(loadQ, 5000); return () => clearInterval(i) }, [questions.length, loadQ])

  // realtime-state wint zodra die bij is
  useEffect(() => { setOptimistic(o => { const r = g.game?.state?.rev; return o && r && r < (o.rev || 0) ? o : null }) }, [g.game?.state])
  const game = g.game ? { ...g.game, state: optimistic || g.game.state } : null

  const host = useMemo(() => game ? new Host({
    gid: creds.id, secret: creds.secret, game, players: g.players, questions, settings, log: g.log,
  }, setOptimistic) : null, [game, g.players, questions, settings, g.log, creds])

  const act = useCallback(async (fn: () => Promise<any>, ok?: string) => {
    setBusy(true); setMsg(null)
    try { const r = await fn(); if (ok) setMsg({ t: 'ok', m: ok }); g.reload(); return r }
    catch (e) { setMsg({ t: 'err', m: errText(e) }) }
    finally { setBusy(false) }
  }, [g])

  // ---------- wie voert de automatische regie? ----------
  const onlyTab = useOnlyTab(creds.id)
  const director = game?.state.director
  const mine = onlyTab && director === directorId
  const claimAt = useRef(0)
  useEffect(() => {   // nog niemand: dan dit dashboard
    if (!host || !onlyTab || director || busy || Date.now() - claimAt.current < 5000) return
    claimAt.current = Date.now()
    act(() => host.write({ director: directorId }))
  }, [now, !!host, onlyTab, director]) // eslint-disable-line

  if (g.error && !g.game) return <div className="host" style={{ padding: 30 }}>
    <div className="err">{g.error}</div>
    <button className="btn" style={{ marginTop: 12 }} onClick={() => { saveHost(null); location.hash = '#/' }}>Terug naar start</button>
  </div>
  if (!game || !host) return <div className="host" style={{ padding: 30 }}>Laden…</div>

  const st = game.state
  const tvUrl = `${location.origin}${location.pathname}#/tv/${game.code}`
  const playUrl = `${location.origin}${location.pathname}#/play/${game.code}`
  const P = { g, game, st, host, act, busy, settings, questions, loadQ, creds, now, mine }

  return (
    <div className="host">
      <div className="host-top">
        <b style={{ color: 'var(--gold-hi)' }}>QUIZMASTER</b>
        <span className="code">{game.code}</span>
        {settings.test && <span className="pill" style={{ background: '#c26a00', color: '#fff' }}>🧪 TESTSESSIE</span>}
        <div className="conn">
          {byBondOrder(g.players).map(p => {
            const on = isOnline(p, now)
            const ans = st.item && (p.answered_seq === st.item.seq || p.buzz_seq === st.item.seq)
            return <span key={p.id} title={on ? 'verbonden' : 'niet verbonden'}><i className={ans ? 'ans' : on ? 'on' : ''} /><img className="mini" src={BONDS[p.bond].logo} />{p.name}</span>
          })}
        </div>
        <span className="grow" />
        {!g.online && <span className="pill" style={{ background: '#5a1a12' }}>offline – opnieuw verbinden…</span>}
        <button className={'btn ' + (st.paused ? 'green' : 'red')} disabled={busy} onClick={() => act(() => host.pause(!st.paused))}>{st.paused ? '▶ Hervatten' : '⏸ Pauze'}</button>
        <button className="btn" onClick={() => window.open(tvUrl, 'bg_tv')}>📺 Tv-scherm openen</button>
        <button className="btn" onClick={() => window.open(playUrl, 'bg_play')}>📱 Mijn controller</button>
      </div>
      <div className="tabs">
        {([['overzicht', 'Overzicht & regie'], ['deelnemers', 'Deelnemers'], ['rondes', 'Spelrondes'], ['cadeaus', 'Cadeautjes'], ['instellingen', 'Instellingen'], ['vragen', 'Vragenbank']] as [Tab, string][])
          .map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="host-body">
        {msg && <div className={msg.t === 'err' ? 'err' : 'okmsg'} onClick={() => setMsg(null)} style={{ cursor: 'pointer' }}>{msg.m}</div>}
        {!onlyTab ? <div className="warn">Het dashboard is al open in een ander tabblad. Dat tabblad voert de regie. Sluit je het, dan neemt dit het vanzelf over.</div>
          : director && !mine && <div className="warn row"><span>Een ander apparaat voert de automatische regie. Is dat dicht of uit?</span>
            <button className="btn gold" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => act(() => host.write({ director: directorId }))}>🎛 Regie hier overnemen</button></div>}
        {/* blijft actief op andere tabbladen, zodat de automatische regie doorloopt */}
        <div style={{ display: tab === 'overzicht' ? 'contents' : 'none' }}><Overview {...P} /></div>
        {tab === 'deelnemers' && <Players {...P} />}
        {tab === 'rondes' && <Rounds {...P} />}
        {tab === 'cadeaus' && <GiftsTab {...P} />}
        {tab === 'instellingen' && <SettingsTab {...P} tvUrl={tvUrl} playUrl={playUrl} />}
        {tab === 'vragen' && <Bank {...P} />}
      </div>
    </div>
  )
}

type PP = {
  g: ReturnType<typeof useGame>; game: NonNullable<ReturnType<typeof useGame>['game']>; st: GameState; host: Host
  act: (fn: () => Promise<any>, ok?: string) => Promise<any>; busy: boolean; settings: Settings; questions: Question[]
  loadQ: () => Promise<void>; creds: { id: string; code: string; secret: string }; now: number
  mine: boolean   // dit dashboard voert de automatische regie
}

const SCREEN_LABEL: Record<string, string> = {
  lobby: 'Wachtruimte (QR-code)', intro: 'Introductie', ranking: 'Rankingbord', round_intro: 'Ronde-introductie',
  item: 'Spelvraag', round_results: 'Rondeuitslag', gifts: 'Cadeautjes', final_intro: 'Finale', end: 'Eindstand',
}

// =====================================================================
//  OVERZICHT & LIVE REGIE
// =====================================================================
function Overview(P: PP) {
  const { g, st, host, act, busy, settings, questions } = P
  const gs = giftStats(g.players, g.targets, g.rights)
  const round = st.round ?? null
  const items = round ? roundItems(round, questions) : []
  const online = g.players.filter(p => isOnline(p, P.now)).length
  // na de introductie vanzelf naar ronde 1
  const introDone = useRef(0)
  useEffect(() => {
    if (!P.mine || st.screen !== 'intro' || !st.intro || st.round || st.paused || busy || !settings.autoNext) return
    if (Date.now() < st.intro + introSecs(settings.presenter) * 1000 || introDone.current === st.intro) return
    introDone.current = st.intro
    act(() => host.startRound(1))
  }, [P.now]) // eslint-disable-line
  return (
    <div className="cols">
      <div style={{ display: 'grid', gap: 16 }}>
        <div className="box">
          <h3>Tv-scherm</h3>
          <div className="row" style={{ marginBottom: 10 }}>
            <span className="pill">Nu: <b>{SCREEN_LABEL[st.screen] || st.screen}</b></span>
            {round && <span className="pill">Ronde {round}: {roundMeta(round)?.name}</span>}
            <span className="pill">{online}/4 verbonden</span>
          </div>
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => act(() => host.lobby())}>Wachtruimte + QR</button>
            <button className="btn gold" disabled={busy} onClick={() => act(() => host.intro())}>🎬 Start introductie</button>
            <button className="btn" disabled={busy} onClick={() => act(() => host.ranking())}>🏆 Ranking</button>
            <button className="btn" disabled={busy} onClick={() => act(() => host.gifts(!!round && st.screen !== 'round_results' && (st.qIndex ?? -1) < items.length - 1))}>🎁 Cadeautjes</button>
            {st.item && st.screen !== 'item' && <button className="btn" disabled={busy} onClick={() => act(() => host.showItem())}>↩ Vraag opnieuw tonen</button>}
            <button className="btn" disabled={busy} onClick={() => confirm('Naar de eindstand?') && act(() => host.end())}>🏁 Eindstand</button>
            {st.screen === 'end' && <>
              <button className="btn gold" disabled={busy} onClick={() => act(() => host.endStep((st.endStep || 0) + 1))}>Volgende stap eindshow ({(st.endStep || 0) + 1}/2)</button>
            </>}
          </div>
          {online < 4 && st.screen === 'lobby' && <p className="note">Wacht tot alle vier de telefoons verbonden zijn (groene stip bovenin). Je kunt ook eerder beginnen.</p>}
        </div>

        <div className="box">
          <h3>Spelronde kiezen</h3>
          <div className="row">
            {ROUNDS.map(r => (
              <button key={r.no} className={'btn' + (round === r.no ? ' gold' : '')} disabled={busy}
                onClick={() => (st.screen !== 'item' || confirm(`Ronde ${r.no} starten? De huidige vraag wordt verlaten.`)) && act(() => host.startRound(r.no))}>
                {r.no}. {r.name}
              </button>
            ))}
          </div>
        </div>

        {round && <LiveControl {...P} items={items} />}
      </div>

      <div style={{ display: 'grid', gap: 16 }}>
        <div className="box">
          <h3>Ranking</h3>
          <table className="tbl"><tbody>
            {ranked(g.players).map(p => (
              <tr key={p.id}>
                <td style={{ width: 30 }}><b>{positionOf(g.players, p)}</b></td>
                <td><img className="mini" src={BONDS[p.bond].logo} /> {p.name}</td>
                <td style={{ textAlign: 'right' }}><b>{p.score}</b> pt</td>
                <td className="note">{p.mods.double && '×2 '}{p.mods.sabotaged && '💣 '}{p.mods.ally && '🤝 '}{p.mods.allin && '🎲'}</td>
              </tr>
            ))}
          </tbody></table>
          <div className="note">Totaal punten: {g.players.reduce((a, p) => a + p.score, 0)}</div>
        </div>
        {st.screen === 'round_results' && <RoundRights {...P} />}
        <div className="box">
          <h3>Cadeautjes</h3>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="pill">Totaal <b>{gs.total}</b></span>
            <span className="pill">Uitgepakt <b>{gs.unwrapped}</b></span>
            <span className="pill">Over <b>{gs.remaining}</b></span>
            <span className="pill">Open rechten <b>{gs.open}</b></span>
          </div>
          {gs.total === 0 && <div className="warn">Stel eerst bij Cadeautjes in hoeveel cadeaus iedereen heeft.</div>}
          {gs.unassigned > 0 && gs.total > 0 && <div className="warn">Er zijn nog {gs.unassigned} cadeautjes zonder recht.</div>}
          {gs.stats.map(s => (
            <div key={s.player.id} style={{ marginTop: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}><span><img className="mini" src={BONDS[s.player.bond].logo} /> {s.player.name.toUpperCase()}: {s.received}/{s.total} uitgepakt</span><span className="note">{s.openRights} recht(en) open</span></div>
              <div className="pbar"><div style={{ width: `${s.total ? s.received / s.total * 100 : 0}%` }} /></div>
            </div>
          ))}
          <PendingGifts {...P} />
        </div>
        <div className="box"><h3>Instellingen in het kort</h3>
          <div className="note">Geluid tv: {settings.sound ? 'aan' : 'uit'} · Spoilers: {settings.showSpoilers ? 'zichtbaar' : 'verborgen'} (je speelt zelf ook mee!)</div>
        </div>
      </div>
    </div>
  )
}

function PendingGifts(P: PP) {
  const { g, host, act, busy } = P
  const chosen = g.rights.filter(r => r.status === 'chosen')
  if (!chosen.length) return null
  const nm = (id?: string | null) => g.players.find(p => p.id === id)?.name
  return (
    <div style={{ marginTop: 12 }}>
      <b>Te bevestigen cadeaumomenten</b>
      {chosen.map(r => (
        <div key={r.id} className="row" style={{ marginTop: 6 }}>
          <span>🎁 {nm(r.earner_id)} → <b>{nm(r.recipient_id)}</b></span>
          <button className="btn green" disabled={busy} onClick={() => act(() => host.right(r.id, 'used', r.recipient_id))}>✓ Uitgepakt</button>
          <button className="btn" disabled={busy} onClick={() => act(() => host.right(r.id, 'open'))}>Terug</button>
        </div>
      ))}
    </div>
  )
}

function LiveControl(P: PP & { items: Question[] }) {
  const { st, host, act, busy, settings, g, items } = P
  const it = st.item
  const idx = st.qIndex ?? -1
  const next = idx + 1
  const last = next >= items.length
  const q = it ? P.questions.find(x => x.id === it.qid) : undefined
  const isCur = it && it.round === st.round
  const [rows, setRows] = useState<AnswerRow[]>([])
  const [rowsSeq, setRowsSeq] = useState(0)   // bij welke vraag horen deze antwoorden?
  const [ovr, setOvr] = useState<Record<string, { ok: boolean }>>({})
  const [spoil, setSpoil] = useState(settings.showSpoilers)
  const [missions, setMissions] = useState<{ player_id: string; mission: any }[]>([])
  useEffect(() => { setOvr({}); setRows([]) }, [it?.seq])
  useEffect(() => setSpoil(settings.showSpoilers), [settings.showSpoilers])

  // antwoorden ophalen bij iedere wijziging van spelers (= iemand stuurde iets in)
  const sig = g.players.map(p => `${p.answered_seq}:${p.answered_at}:${p.buzz_seq}`).join('|')
  useEffect(() => {
    if (!it || !isCur) return
    let stop = false
    host.answers(it.seq).then(r => { if (!stop) { setRows(r); setRowsSeq(it.seq) } }).catch(() => {})
    if (it.kind === 'mission') host.missions().then(m => { if (!stop) setMissions(m) }).catch(() => {})
    return () => { stop = true }
  }, [sig, it?.seq, it?.phase, isCur]) // eslint-disable-line

  // ---------- acties die ook cadeaurechten verdelen ----------
  const award = async () => {
    const res = host.s.item?.results || {}
    const at = (id: string) => rows.find(r => r.player_id === id && r.slot === 'answer')?.created_at || ''
    const correct = g.players.map(p => p.id).filter(id => res[id]?.ok).sort((a, b) => at(a).localeCompare(at(b)))
    const gs = giftStats(g.players, g.targets, g.rights)
    if (gs.total) await host.award(correct, Object.fromEntries(gs.stats.map(s => [s.player.id, s.earned])), gs.total, gs.issued)
  }
  const reveal = async () => { await host.reveal(ovr); await award() }
  const catchUp = async () => {
    const gs = giftStats(g.players, g.targets, g.rights)
    await host.catchUp(Object.fromEntries(gs.stats.map(s => [s.player.id, s.earned])), gs.total, gs.issued)
  }
  const results = async () => { if (st.round === 8) await host.awardRest(); else await catchUp(); await host.showRoundResults() }

  // ---------- automatische regie ----------
  // Iedereen klaar → klok versnelt → antwoord → na `autoNext` seconden vanzelf verder.
  const tried = useRef<Record<string, number>>({})
  const once = (key: string, fn: () => Promise<any>) => {   // niet dubbel; bij haperend internet na 6 s opnieuw
    const k = `${st.seq}:${st.round}:${st.results_at || ''}:${key}`
    if (Date.now() - (tried.current[k] || 0) < 6000) return
    tried.current[k] = Date.now()
    act(fn)
  }
  const ends = it?.ends_at ? new Date(it.ends_at).getTime() : null
  const boardDone = it?.kind === 'board' && (!!it.board_hidden || (ends != null && P.now > ends))
  const quiet = useRef({ sig: '', at: 0 })
  const openRights = g.rights.filter(r => r.status === 'open').length
  const giftAuto = settings.giftMode !== 'off'
  // gekozen cadeau: een voor een op tv, daarna vanzelf afgevinkt
  const showing = g.rights.filter(r => r.status === 'chosen').sort((a, b) => +new Date(a.chosen_at || 0) - +new Date(b.chosen_at || 0))[0]
  const shownAt = useRef<Record<string, number>>({})
  useEffect(() => {
    if (!P.mine || busy || st.paused || !settings.autoNext) return
    if (giftAuto && showing) {
      const t = (shownAt.current[showing.id] ??= Date.now())
      if (Date.now() - t > 6500) { shownAt.current[showing.id] = Date.now(); act(() => host.right(showing.id, 'used', showing.recipient_id)); return }
    }
    if (st.screen === 'round_intro' && st.advance_at !== null && items.length) {
      const at = st.advance_at ? new Date(st.advance_at).getTime() : 0
      const wait = settings.presenter ? voiceSecs(say.round(st.round!)) + 3.5 : 20
      if (P.now > at + 5000) once('planstart', () => host.write({ advance_at: new Date(P.now + wait * 1000).toISOString() }))
      else if (P.now >= at) once('start', () => host.startItem(0))
    }
    // iets te pakken (of al gekozen tijdens de uitslag)? Dan eerst het cadeauscherm met uitpakpauze
    const since = st.results_at ? new Date(st.results_at).getTime() : 0
    const unwrap = st.screen === 'round_results' && giftAuto && since > 0 && g.rights.some(r => r.status === 'open' || (r.chosen_at && new Date(r.chosen_at).getTime() >= since))
    if (unwrap) {
      if (P.now - since > 12000) once('gifts', () => host.gifts())
      return
    }
    // cadeaumoment: iedereen heeft gekozen en alle ontvangers melden 'Alles uitgepakt' (of iemand drukt op 'Toch verder')
    if (st.screen === 'gifts' && st.gift && it?.phase === 'claim') {
      const m = giftMoment(g.rights, st.gift.at), here = rowsSeq === it.seq ? rows.filter(r => r.slot === 'claim') : []
      const forced = here.some(r => r.payload?.force)
      const ready = m.open === 0 && m.recipients.every(id => here.some(r => r.player_id === id) || !g.players.find(p => p.id === id)?.claimed)
      if (forced || (ready && P.now - new Date(st.gift.at).getTime() > 3000)) once('uitgepakt', endGifts)
      return
    }
    // na de uitslag: vanzelf door naar de volgende ronde, en na de finale naar de eindshow
    const pause = st.screen === 'round_results' ? 14 : st.screen === 'end' && (st.endStep || 0) < 2 ? (st.endStep ? 12 : 6) : 0
    if (pause && giftAuto && !openRights && !showing && st.advance_at !== null) {
      const at = st.advance_at ? new Date(st.advance_at).getTime() : 0
      const key = st.screen + (st.endStep || 0)
      if (P.now > at + 5000) once('plan' + key, () => host.write({ advance_at: new Date(P.now + pause * 1000).toISOString() }))
      else if (P.now >= at) once('go' + key, () => st.screen === 'end' ? host.endStep((st.endStep || 0) + 1) : st.round! >= 8 ? host.end() : host.startRound(host.nextRound()))
    }
  }, [P.now, busy]) // eslint-disable-line
  // wat gekozen is afvinken en verder waar we gebleven waren
  const endGifts = async () => {
    for (const r of g.rights.filter(r => r.status === 'chosen')) await host.right(r.id, 'used', r.recipient_id)
    if (st.gift?.mid && st.gift.back < items.length) await host.startItem(st.gift.back)
    else if (st.gift?.mid) await results()
    else if (st.round! >= 8) await host.end()
    else await host.startRound(host.nextRound())
  }
  const startIn = ['round_intro', 'round_results', 'gifts', 'end'].includes(st.screen) && st.advance_at ? Math.max(0, Math.ceil((new Date(st.advance_at).getTime() - P.now) / 1000)) : null

  useEffect(() => {
    if (!P.mine || !it || !isCur || busy || st.paused || st.screen !== 'item') return
    const joined = g.players.filter(p => p.claimed)
    const all = (slot: string) => rowsSeq === it.seq && joined.length > 0 && joined.every(p => rows.some(r => r.player_id === p.id && r.slot === slot))

    if (it.kind === 'mission' && !it.brief && !it.revealed) {
      const waited = P.now - new Date(it.phase_at || 0).getTime()
      if (settings.autoReveal && (all('claim') || waited > 60000)) once('missions', () => host.settleMissions())
      return
    }
    if (!it.revealed && settings.autoReveal) {
      if (it.kind === 'wager' && it.phase === 'wager') { if (all('wager') || (ends != null && P.now > ends + 1500)) once('open', () => host.openWagerQuestion()); return }
      if (it.kind === 'buzzer') {
        if (it.open_at && P.now < new Date(it.open_at).getTime()) { quiet.current = { sig: '', at: 0 }; return }   // wordt nog voorgelezen
        const turn = host.buzzOrder().find(p => !(it.out || []).includes(p.id))
        if (settings.buzzAuto && turn) {
          if (it.answering !== turn.id) once('ask' + turn.id, () => host.askBuzzer(turn.id))
          else {
            const typed = rowsSeq === it.seq && rows.some(r => r.player_id === turn.id && r.slot === 'answer')
            if (typed) once('judge' + turn.id, async () => { const ok = host.checkBuzz(rows, turn.id); await host.judgeBuzz(turn.id, ok); if (ok) await award() })
            else if (ends != null && P.now > ends + 1500) once('judge' + turn.id, () => host.judgeBuzz(turn.id, false))
          }
          return
        }
        const waiting = host.buzzOrder().some(p => !(it.out || []).includes(p.id))   // iemand geeft nu antwoord
        const sig = `${it.seq}|${it.out?.length || 0}|${waiting}`
        if (quiet.current.sig !== sig) quiet.current = { sig, at: Date.now() }
        const allOut = joined.length > 0 && joined.every(p => it.out?.includes(p.id))
        if (allOut || (!waiting && Date.now() - quiet.current.at > 30000)) once('reveal', async () => { await host.revealBuzzAnswer(); await award() })
        return
      }
      if (['mc', 'open', 'music', 'wager', 'hints'].includes(it.kind)) {
        const ready = it.phase === 'answer' && all('answer')
        if (it.kind === 'hints') {
          if (ready) once('reveal', reveal)
          else if (it.phase === 'answer' && ends != null && P.now >= ends + 300) {
            if ((it.hints_shown || 1) < (it.hints?.length || 0)) once('hint' + it.hints_shown, () => host.nextHint())
            else if (P.now >= ends + 1500) once('reveal', reveal)
          }
          return
        }
        if (ends != null && P.now >= ends + (ready ? 200 : 1500)) once('reveal', reveal)
        else if (ready && ends == null) once('reveal', reveal)
        else if (ready && !it.fast && ends! - P.now > 2500) once('fast', () => host.fastForward())
        return
      }
    }

    // antwoord is getoond (of het geheugenbord is dicht): door naar het volgende onderdeel
    if (!settings.autoNext || !(it.revealed || boardDone || it.brief)) return
    if (it.next_at === null) return                                   // vastgehouden
    const at = it.next_at ? new Date(it.next_at).getTime() : 0
    if (P.now > at + 5000) { once('plan', () => host.planNext(boardDone ? 4 : it.kind === 'mission' ? 25 : settings.autoNext)); return }
    if (P.now >= at - 2500 && giftAuto && !last && giftStats(g.players, g.targets, g.rights).unassigned + openRights > 0 && giftStop(it.num || 0, it.count || 0, settings.giftEvery)) { once('cadeau', async () => { await catchUp(); await host.gifts(true) }); return }
    if (P.now >= at) once('next', () => it.brief ? host.startRound(MISSION_ROUND + 1) : last ? results() : host.startItem(next))
  }, [P.now, rows, busy]) // eslint-disable-line
  const nextIn = it?.next_at && isCur && st.screen === 'item' ? Math.max(0, Math.ceil((new Date(it.next_at).getTime() - P.now) / 1000)) : null

  const auto: Record<string, ItemResult> = useMemo(() => it ? host.grade(rows) : {}, [rows, it?.seq, it?.wagers_shown]) // eslint-disable-line
  const hide = (s: ReactNode) => spoil ? s : <span className="spoiler" onClick={() => setSpoil(true)}>{s}</span>

  return (
    <div className="box" style={{ borderColor: '#6b5b33' }}>
      <h3>Live regie – ronde {st.round}: {roundMeta(st.round)?.name}</h3>
      <div className="row" style={{ marginBottom: 12 }}>
        {st.screen === 'round_intro' && <button className="btn gold big" disabled={busy || !items.length} onClick={() => act(() => host.startItem(0))}>▶ Start eerste onderdeel</button>}
        {['round_results', 'ranking'].includes(st.screen) && (last || !it) && (st.round! < 8 && host.nextRound() <= 8
          ? <button className="btn gold big" disabled={busy} onClick={() => act(() => host.startRound(host.nextRound()))}>{st.mission && !st.mission.done && host.nextRound() > st.mission.until ? '🕵️ Ontknoping van de saboteurs' : `▶ Start ronde ${host.nextRound()}: ${roundMeta(host.nextRound())?.name}`}</button>
          : <button className="btn gold big" disabled={busy} onClick={() => confirm('Naar de eindstand?') && act(() => host.end())}>🏁 Naar de eindstand</button>)}
        {st.screen === 'gifts' && st.gift && <button className="btn gold big" disabled={busy} onClick={() => act(endGifts)}>🎁 Alles uitgepakt, verder</button>}
        {it && isCur && st.screen === 'item' && !last && <button className="btn gold big" disabled={busy} onClick={() => act(() => host.startItem(next))}>⏭ Volgende ({next + 1}/{items.length})</button>}
        {it?.brief && isCur && st.screen === 'item' && <button className="btn gold big" disabled={busy} onClick={() => act(() => host.startRound(MISSION_ROUND + 1))}>▶ Door naar ronde {MISSION_ROUND + 1}</button>}
        {it && isCur && !it.brief && <button className={'btn' + (last && st.screen === 'item' ? ' gold big' : '')} disabled={busy} onClick={() => (last || confirm('De ronde is nog niet klaar. Toch de rondeuitslag tonen?')) && act(results)}>📊 Rondeuitslag tonen</button>}
        {it && isCur && <button className="btn" disabled={busy} onClick={() => confirm('Deze vraag opnieuw starten? Ingestuurde antwoorden vervallen (punten die al zijn toegekend blijven staan).') && act(() => host.startItem(idx))}>↻ Vraag opnieuw starten</button>}
        <label className="row note" style={{ marginLeft: 'auto' }}><input type="checkbox" checked={spoil} onChange={e => setSpoil(e.target.checked)} /> antwoorden tonen</label>
      </div>
      {startIn != null && <div className="okmsg row" style={{ marginBottom: 10 }}>
        <span>{st.screen === 'round_intro' ? 'Ronde begint' : st.screen === 'end' ? 'Eindshow gaat verder' : st.round! >= 8 ? 'Eindstand' : 'Volgende ronde'} over <b>{startIn}</b> sec</span>
        <button className="btn" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => act(() => host.write({ advance_at: null }))}>✋ Wacht even</button>
      </div>}
      {nextIn != null && <div className="okmsg row" style={{ marginBottom: 10 }}>
        <span>{it?.brief ? 'Volgende ronde' : last ? 'Rondeuitslag' : 'Volgende vraag'} over <b>{nextIn}</b> sec</span>
        <button className="btn" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => act(() => host.planNext(null))}>✋ Wacht even</button>
      </div>}
      {it?.next_at === null && isCur && st.screen === 'item' && <div className="warn" style={{ marginBottom: 10 }}>Vastgehouden. Klik op {last ? 'Rondeuitslag tonen' : 'Volgende'} om verder te gaan.</div>}
      {!items.length && <div className="warn">Deze ronde heeft nog geen vragen. Voeg ze toe in de Vragenbank.</div>}

      {it && isCur && st.screen !== 'gifts' && (
        <div style={{ background: '#101010', border: '1px solid #333', borderRadius: 12, padding: 12 }}>
          <div className="note">{it.num ? `Vraag ${it.num}/${it.count}` : ''} · {KIND_LABEL[it.kind]} · {it.points} pt · fase: <b>{it.phase}</b>{it.revealed ? ' · onthuld' : ''}</div>
          <div style={{ fontSize: 18, margin: '6px 0 8px' }}><b>{it.text}</b></div>
          {q?.answer?.display && <div>Juiste antwoord: {hide(<b style={{ color: '#8fffaa' }}>{q.answer.display}</b>)}</div>}
          {it.kind === 'hints' && <div className="note">Hints getoond: {it.hints_shown}/{it.hints?.length}</div>}

          {/* bedieningsknoppen per soort */}
          <div className="row" style={{ marginTop: 10 }}>
            {['mc', 'open', 'music', 'hints'].includes(it.kind) && !it.revealed && <>
              {it.phase !== 'closed' && <button className="btn" disabled={busy} onClick={() => act(() => host.closeItem())}>⏹ Antwoorden sluiten</button>}
              <button className="btn" disabled={busy} onClick={() => act(() => host.extendTimer(10))}>+10 sec</button>
              <button className="btn gold" disabled={busy} onClick={() => act(reveal)}>✨ Onthul & ken punten toe</button>
            </>}
            {it.kind === 'hints' && !it.revealed && <button className="btn" disabled={busy || (it.hints_shown || 1) >= (it.hints?.length || 0)} onClick={() => act(() => host.nextHint())}>➕ Volgende hint</button>}
            {it.kind === 'music' && <button className="btn" disabled={busy} onClick={() => act(() => host.replayAudio())}>🔊 Fragment opnieuw</button>}
            {it.kind === 'wager' && it.phase === 'wager' && <>
              <span className="note">{rows.filter(r => r.slot === 'wager').length}/4 hebben ingezet</span>
              <button className="btn gold" disabled={busy} onClick={() => act(() => host.openWagerQuestion())}>🔓 Inzetten tonen & vraag openen</button>
            </>}
            {it.kind === 'wager' && it.phase !== 'wager' && !it.revealed && <>
              {it.phase !== 'closed' && <button className="btn" disabled={busy} onClick={() => act(() => host.closeItem())}>⏹ Sluiten</button>}
              <button className="btn gold" disabled={busy} onClick={() => act(reveal)}>✨ Onthul & verwerk inzet</button>
            </>}
            {it.kind === 'board' && !it.board_hidden && <button className="btn gold" disabled={busy} onClick={() => act(() => host.hideBoard())}>🙈 Bord verbergen</button>}
            {it.kind === 'buzzer' && !it.revealed && <button className="btn" disabled={busy} onClick={() => act(async () => { await host.revealBuzzAnswer(); await award() })}>Antwoord tonen (niemand goed)</button>}
            {it.kind === 'mission' && !it.brief && !it.revealed && <button className="btn gold" disabled={busy} onClick={() => confirm('Alle geheime opdrachten op tv onthullen?') && act(() => host.settleMissions())}>🕵️ Onthul opdrachten op tv</button>}
          </div>

          {/* overzicht per speler */}
          <table className="tbl" style={{ marginTop: 10 }}>
            <tbody>
              {byBondOrder(g.players).map(p => {
                const a = rows.find(r => r.player_id === p.id && r.slot === 'answer')
                const w = rows.find(r => r.player_id === p.id && r.slot === 'wager')
                const claim = rows.find(r => r.player_id === p.id && r.slot === 'claim')
                const res = it.results?.[p.id]
                const au = auto[p.id]
                const okNow = ovr[p.id]?.ok ?? au?.ok
                return (
                  <tr key={p.id}>
                    <td style={{ width: 150 }}><img className="mini" src={BONDS[p.bond].logo} /> {p.name}</td>
                    {it.kind === 'buzzer' ? <BuzzCell P={P} p={p} award={award} /> :
                     it.kind === 'mission' ? <MissionCell P={P} p={p} m={missions.find(m => m.player_id === p.id)?.mission} claimed={!!claim} hide={hide} /> :
                     it.kind === 'board' ? <td className="note">kijkt naar het bord</td> : <>
                      <td>{it.kind === 'wager' && <span className="pill">inzet {w ? hide(w.payload.amount) : '–'}</span>} {a ? hide(au?.text ?? JSON.stringify(a.payload)) : <span className="note">nog geen antwoord</span>}</td>
                      <td style={{ width: 170 }}>
                        {it.revealed ? <span>{res?.ok ? '✅' : '❌'} {res?.pts ? (res.pts > 0 ? '+' : '') + res.pts : 0}</span>
                          : a ? <span className="row">
                              {hide(<span>{okNow ? '✅' : '❌'}</span>)}
                              <button className="btn" style={{ padding: '4px 8px' }} onClick={() => setOvr(o => ({ ...o, [p.id]: { ok: !okNow } }))}>wissel</button>
                            </span> : null}
                      </td>
                    </>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <details style={{ marginTop: 12 }}>
        <summary className="note" style={{ cursor: 'pointer' }}>Alle onderdelen van deze ronde ({items.length})</summary>
        <div className="qlist">
          {items.map((x, i) => (
            <div key={x.id} className={'qrow' + (i === idx ? ' cur' : i < idx ? ' done' : '')} onClick={() => confirm(`Onderdeel ${i + 1} starten?`) && act(() => host.startItem(i))}>
              <span className="pill">{i + 1}</span><span className="note">{KIND_LABEL[x.kind]}</span><span>{x.body.text?.slice(0, 80)}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}

function BuzzCell({ P, p, award }: { P: PP; p: Player; award: () => Promise<void> }) {
  const it = P.st.item!
  const order = P.host.buzzOrder()
  const pos = order.findIndex(x => x.id === p.id)
  const out = it.out?.includes(p.id)
  const active = order.find(x => !(it.out || []).includes(x.id))
  const res = it.results?.[p.id]
  return <>
    <td>{pos >= 0 ? <b>{pos + 1}e gedrukt</b> : <span className="note">–</span>} {out && <span className="pill">fout</span>} {res?.ok && <span className="pill">✅ +{res.pts}</span>}</td>
    <td style={{ width: 200 }}>{!it.revealed && active?.id === p.id && <span className="row">
      <button className="btn green" disabled={P.busy} onClick={() => P.act(async () => { await P.host.judgeBuzz(p.id, true); await award() })}>✓ Goed</button>
      <button className="btn red" disabled={P.busy} onClick={() => P.act(() => P.host.judgeBuzz(p.id, false))}>✗ Fout</button>
    </span>}</td>
  </>
}

function MissionCell({ P, p, m, claimed, hide }: { P: PP; p: Player; m: any; claimed: boolean; hide: (s: ReactNode) => ReactNode }) {
  const it = P.st.item!
  const res = it.results?.[p.id]
  const pts = m?.points ?? it.points
  return <>
    <td>{m && m.seq === P.st.mission?.seq ? hide(m.text) : <span className="note">geen opdracht</span>} {claimed && <span className="pill">🙋 heeft gemeld</span>}</td>
    <td style={{ width: 210 }}>{it.brief ? <span className="note">loopt</span> : res ? <span>{res.ok ? `✅ +${res.pts}` : '❌ afgekeurd'}</span> : <span className="row">
      <button className="btn green" disabled={P.busy} onClick={() => P.act(() => P.host.judgeMission(p.id, true, pts))}>✓ Geldig</button>
      <button className="btn red" disabled={P.busy} onClick={() => P.act(() => P.host.judgeMission(p.id, false, pts))}>✗</button>
    </span>}</td>
  </>
}

function RoundRights(P: PP) {
  const { g, st, host, act, busy, settings } = P
  const round = st.roundResults?.round ?? st.round ?? 0
  const order = host.roundOrder(round)
  const deltas = host.roundDeltas(round)
  const gs = giftStats(g.players, g.targets, g.rights)
  const [n, setN] = useState<Record<string, number>>({})
  useEffect(() => {
    const d: Record<string, number> = {}
    order.forEach((p, i) => { d[p.id] = settings.giftMode === 'off' ? settings.giftDefaults[i] ?? 0 : 0 })
    setN(d)
  }, [round, g.log.length]) // eslint-disable-line
  const roundsLeft = 8 - round
  const planned = Object.values(n).reduce((a, b) => a + b, 0)
  return (
    <div className="box" style={{ borderColor: '#c9b37a' }}>
      <h3>{settings.giftMode === 'off' ? 'Cadeaurechten' : 'Extra cadeaurechten (mag)'} voor ronde {round}</h3>
      {settings.giftMode !== 'off' && <p className="note">De rechten voor goede antwoorden zijn al automatisch gegeven. Hier kun je eventueel een extraatje uitdelen.</p>}
      <table className="tbl"><tbody>
        {order.map((p, i) => {
          const max = maxGrantable(p.id, gs)
          return (
            <tr key={p.id}>
              <td>{i + 1}.</td><td><img className="mini" src={BONDS[p.bond].logo} /> {p.name}</td>
              <td className="note">{deltas[p.id] > 0 ? '+' : ''}{deltas[p.id]} pt deze ronde</td>
              <td><input className="hin num" type="number" min={0} value={n[p.id] ?? 0} onChange={e => setN(x => ({ ...x, [p.id]: Math.max(0, +e.target.value) }))} /></td>
              <td className="note">max {max}</td>
            </tr>
          )
        })}
      </tbody></table>
      {gs.unassigned > 0 && <p className="note">Nog {gs.unassigned} cadeaus zonder recht{roundsLeft > 0 ? `, ± ${Math.ceil(gs.unassigned / Math.max(1, roundsLeft + 1))} per ronde om op tijd klaar te zijn` : ''}.</p>}
      {planned > gs.unassigned && <div className="warn">Je wilt {planned} rechten uitdelen, maar er zijn er nog maar {gs.unassigned} te verdelen. Het systeem stopt automatisch bij het maximum.</div>}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn gold" disabled={busy} onClick={() => act(async () => {
          let total = 0
          for (const p of order) total += await host.grant(p.id, n[p.id] || 0, `Ronde ${round}`)
          await host.gifts()
          return total
        }, 'Rechten toegekend – de deelnemers kiezen nu op hun telefoon.')}>🎁 Ken rechten toe & toon cadeauscherm</button>
        <button className="btn" disabled={busy} onClick={() => act(() => host.ranking())}>Alleen ranking tonen</button>
      </div>
    </div>
  )
}

// =====================================================================
//  DEELNEMERS
// =====================================================================
function Players(P: PP) {
  const { g, host, act, busy, creds, now } = P
  const [card, setCard] = useState<CardType>('JOKER')
  const call = (p: Player, args: Record<string, any>) => act(() => rpc('bg_host_player', { p_game: creds.id, p_secret: creds.secret, p_player: p.id, ...args }))
  return (
    <div className="box">
      <h3>Deelnemers</h3>
      <table className="tbl">
        <thead><tr><th>Deelnemer</th><th>Verbinding</th><th>Score</th><th>Snel aanpassen</th><th>Gelijkspel-volgorde</th><th>Actieve effecten</th><th>Kaarten</th><th></th></tr></thead>
        <tbody>
          {byBondOrder(g.players).map(p => {
            const on = isOnline(p, now)
            const cards = g.cards.filter(c => c.player_id === p.id)
            return (
              <tr key={p.id}>
                <td><img className="mini" src={BONDS[p.bond].logo} /> <input className="hin" style={{ width: 110 }} defaultValue={p.name} onBlur={e => e.target.value !== p.name && call(p, { p_name: e.target.value })} /> <span className="note">{BONDS[p.bond].bond}</span></td>
                <td>{on ? <span style={{ color: '#2fbf5b' }}>● verbonden</span> : p.claimed ? <span style={{ color: '#f2c230' }}>● weg</span> : <span className="note">○ niet gekoppeld</span>}</td>
                <td><input className="hin num" type="number" key={p.score} defaultValue={p.score} onBlur={e => +e.target.value !== p.score && call(p, { p_score: +e.target.value })} /></td>
                <td className="row">
                  {[-1, 1, 2, 5].map(d => <button key={d} className="btn" style={{ padding: '6px 9px' }} disabled={busy} onClick={() => act(() => host.score(p.id, d, 'Handmatig', false))}>{d > 0 ? '+' : ''}{d}</button>)}
                </td>
                <td><input className="hin num" type="number" defaultValue={p.tiebreak} onBlur={e => call(p, { p_tiebreak: +e.target.value })} title="Lager = hoger bij gelijke punten" /></td>
                <td className="note">{Object.keys(p.mods).length ? <>{JSON.stringify(p.mods).replace(/[{}"]/g, '')} <button className="btn" style={{ padding: '3px 7px' }} onClick={() => call(p, { p_mods: {} })}>wis</button></> : '–'}</td>
                <td className="note">{cards.map(c => <span key={c.id} className="pill" style={{ opacity: c.status === 'used' ? .5 : 1, marginRight: 4 }}>{CARD_INFO[c.type].icon} {c.type}{c.status === 'used' ? ' ✓' : ''}
                  <button className="btn" style={{ padding: '0 6px', marginLeft: 4 }} title="Verwijderen" onClick={() => act(() => rpc('bg_host_card', { p_game: creds.id, p_secret: creds.secret, p_player: p.id, p_type: c.type, p_delete: c.id }))}>×</button></span>)}
                  <div className="row" style={{ marginTop: 4 }}>
                    <select className="hin" value={card} onChange={e => setCard(e.target.value as CardType)}>{Object.keys(CARD_INFO).map(k => <option key={k} value={k}>{CARD_INFO[k].icon} {CARD_INFO[k].name}</option>)}</select>
                    <button className="btn" disabled={busy} onClick={() => act(() => rpc('bg_host_card', { p_game: creds.id, p_secret: creds.secret, p_player: p.id, p_type: card, p_delete: null }), `${CARD_INFO[card].name} gegeven aan ${p.name}`)}>Geef</button>
                  </div>
                </td>
                <td>{p.claimed && <button className="btn" onClick={() => confirm(`${p.name} loskoppelen? Daarna kan ${p.name} met een (ander) toestel opnieuw kiezen. Score blijft behouden.`) && call(p, { p_release: true })}>Loskoppelen</button>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="note">Kaarten: {Object.values(CARD_INFO).map(c => `${c.icon} ${c.name} – ${c.text}`).join(' · ')}</p>
      <ScoreLogBox {...P} />
    </div>
  )
}

function ScoreLogBox(P: PP) {
  const nm = (id: string) => P.g.players.find(p => p.id === id)?.name
  const last = [...P.g.log].reverse().slice(0, 30)
  return (
    <details style={{ marginTop: 10 }}>
      <summary className="note" style={{ cursor: 'pointer' }}>Puntenlogboek (laatste 30)</summary>
      <table className="tbl"><tbody>{last.map(l => <tr key={l.id}><td className="note">{new Date(l.created_at).toLocaleTimeString('nl-NL')}</td><td>{nm(l.player_id)}</td><td>{l.delta > 0 ? '+' : ''}{l.delta}</td><td className="note">{l.reason}</td></tr>)}</tbody></table>
    </details>
  )
}

// =====================================================================
//  SPELRONDES
// =====================================================================
function Rounds(P: PP) {
  const { st, host, act, busy, questions } = P
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {ROUNDS.map(r => {
        const items = roundItems(r.no, questions)
        const cur = st.round === r.no
        return (
          <div key={r.no} className="box" style={cur ? { borderColor: '#c9b37a' } : undefined}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Ronde {r.no} – {r.name} <span className="note">({items.length} onderdelen)</span></h3>
              <div className="row">
                <button className="btn gold" disabled={busy} onClick={() => act(() => host.startRound(r.no))}>{cur ? 'Ronde opnieuw tonen' : 'Start ronde'}</button>
                {cur && <button className="btn" disabled={busy} onClick={() => act(() => host.showRoundResults())}>Rondeuitslag</button>}
              </div>
            </div>
            <div className="note" style={{ margin: '6px 0' }}>{r.explain.join(' ')}</div>
            <div className="qlist">
              {items.map((x, i) => (
                <div key={x.id} className={'qrow' + (cur && i === st.qIndex ? ' cur' : cur && i < (st.qIndex ?? -1) ? ' done' : '')}>
                  <span className="pill">{i + 1}</span><span className="note" style={{ width: 150 }}>{KIND_LABEL[x.kind]}</span><span style={{ flex: 1 }}>{x.body.text}</span>
                  <button className="btn" disabled={busy} onClick={() => act(async () => { if (st.round !== r.no) await host.startRound(r.no); await host.startItem(i) })}>Start</button>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// =====================================================================
//  CADEAUTJES
// =====================================================================
function GiftsTab(P: PP) {
  const { g, host, act, busy, creds } = P
  const gs = giftStats(g.players, g.targets, g.rights)
  const [grantN, setGrantN] = useState<Record<string, number>>({})
  const nm = (id?: string | null) => g.players.find(p => p.id === id)?.name || '–'
  const live = g.rights.filter(r => r.status !== 'void')
  const STATUS: Record<string, string> = { open: 'open', chosen: 'gekozen', used: 'uitgepakt', void: 'ongeldig' }
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="box">
        <h3>Aantal cadeautjes per persoon</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="pill">Totaal <b>{gs.total}</b></span><span className="pill">Uitgepakt <b>{gs.unwrapped}</b></span>
          <span className="pill">Resterend <b>{gs.remaining}</b></span><span className="pill">Uitgedeelde rechten <b>{gs.issued}</b></span>
          <span className="pill">Open rechten <b>{gs.open}</b></span><span className="pill">Nog zonder recht <b>{gs.unassigned}</b></span>
          {gs.done && <span className="pill" style={{ background: '#164d28' }}>✓ Alle cadeaus uitgepakt</span>}
        </div>
        {gs.unassigned > 0 && gs.total > 0 && <div className="warn" style={{ marginBottom: 10 }}>Let op: er zijn minder cadeaurechten ({gs.issued}) dan cadeautjes ({gs.total}). Deel nog {gs.unassigned} rechten uit, anders blijven er cadeaus liggen.</div>}
        <table className="tbl">
          <thead><tr><th>Deelnemer</th><th>Cadeaus onder de boom</th><th>Uitgepakt</th><th>Gekozen</th><th>Nog tegoed</th><th>Open rechten</th><th>Recht toekennen</th></tr></thead>
          <tbody>
            {gs.stats.map(s => (
              <tr key={s.player.id}>
                <td><img className="mini" src={BONDS[s.player.bond].logo} /> {s.player.name}</td>
                <td><input className="hin num" type="number" min={0} key={s.total} defaultValue={s.total}
                  onBlur={e => +e.target.value !== s.total && act(() => rpc('bg_host_set_gift_total', { p_game: creds.id, p_secret: creds.secret, p_player: s.player.id, p_total: Math.max(0, +e.target.value) }), 'Opgeslagen')} /></td>
                <td style={{ minWidth: 160 }}>{s.received}/{s.total}<div className="pbar"><div style={{ width: `${s.total ? s.received / s.total * 100 : 0}%` }} /></div></td>
                <td>{s.reserved}</td>
                <td>{s.remaining}{s.remaining <= 0 && s.total > 0 && ' ✓'}</td>
                <td>{s.openRights}</td>
                <td className="row">
                  <input className="hin num" type="number" min={1} value={grantN[s.player.id] ?? 1} onChange={e => setGrantN(x => ({ ...x, [s.player.id]: Math.max(1, +e.target.value) }))} />
                  <button className="btn" disabled={busy} onClick={() => act(async () => {
                    const want = grantN[s.player.id] ?? 1
                    const got = await host.grant(s.player.id, want, 'Bonus')
                    if (got < want) throw new Error(`Slechts ${got} van ${want} rechten toegekend: er zijn niet genoeg cadeaus meer voor anderen dan ${s.player.name}.`)
                  }, 'Toegekend')}>Geef</button>
                  <span className="note">max {maxGrantable(s.player.id, gs)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note">Regels die het systeem bewaakt: niemand pakt voor zichzelf · wie alles heeft ontvangen kan niet meer gekozen worden · er worden nooit meer rechten uitgedeeld dan er cadeaus zijn · een recht wordt alleen gegeven als er nog cadeaus van ánderen liggen.</p>
      </div>

      <div className="box">
        <h3>Alle cadeaurechten</h3>
        <table className="tbl">
          <thead><tr><th>Verdiend door</th><th>Reden</th><th>Status</th><th>Ontvanger</th><th>Acties</th></tr></thead>
          <tbody>
            {[...live].reverse().map(r => (
              <tr key={r.id}>
                <td><img className="mini" src={BONDS[g.players.find(p => p.id === r.earner_id)?.bond || 'vossen'].logo} /> {nm(r.earner_id)}</td>
                <td className="note">{r.reason || ''}</td>
                <td><span className="pill">{STATUS[r.status]}</span></td>
                <td>{r.status === 'open'
                  ? <select className="hin" defaultValue="" onChange={e => e.target.value && act(() => host.right(r.id, 'chosen', e.target.value))}>
                      <option value="">kies namens speler…</option>
                      {gs.stats.filter(s => s.player.id !== r.earner_id).map(s => <option key={s.player.id} value={s.player.id} disabled={s.remaining <= 0}>{s.player.name} ({s.remaining} tegoed)</option>)}
                    </select>
                  : nm(r.recipient_id)}</td>
                <td className="row">
                  {r.status === 'chosen' && <button className="btn green" disabled={busy} onClick={() => act(() => host.right(r.id, 'used', r.recipient_id))}>✓ Uitgepakt</button>}
                  {r.status === 'chosen' && <button className="btn" disabled={busy} onClick={() => act(() => host.right(r.id, 'open'))}>Terug naar open</button>}
                  {r.status === 'used' && <button className="btn" disabled={busy} onClick={() => confirm('Uitpakken ongedaan maken?') && act(() => host.right(r.id, 'chosen', r.recipient_id))}>Ongedaan maken</button>}
                  {r.status !== 'used' && <button className="btn red" disabled={busy} onClick={() => confirm('Dit recht ongeldig maken?') && act(() => host.right(r.id, 'void'))}>Ongeldig</button>}
                </td>
              </tr>
            ))}
            {!live.length && <tr><td colSpan={5} className="note">Nog geen rechten uitgedeeld.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// =====================================================================
//  INSTELLINGEN
// =====================================================================
function SettingsTab(P: PP & { tvUrl: string; playUrl: string }) {
  const { game, settings, act, busy, creds } = P
  const [s, setS] = useState<Settings>(settings)
  const [title, setTitle] = useState(game.title)
  const save = (ns: Settings, t?: string) => act(() => rpc('bg_host_set_state', { p_game: creds.id, p_secret: creds.secret, p_state: null, p_status: null, p_settings: ns, p_title: t ?? null }), 'Instellingen opgeslagen')
  const T = (k: keyof Settings['timers'], label: string) => (
    <label className="row">{label} <input className="hin num" type="number" min={0} value={s.timers[k]} onChange={e => setS({ ...s, timers: { ...s.timers, [k]: +e.target.value } })} /> sec</label>
  )
  return (
    <div className="cols">
      <div className="box" style={{ display: 'grid', gap: 12 }}>
        <h3>Spel</h3>
        <label>Spelnaam<br /><input className="hin" style={{ width: '100%' }} value={title} onChange={e => setTitle(e.target.value)} /></label>
        <div className="row"><span className="pill">Spelcode <b>{game.code}</b></span></div>
        <div>Herstelcode quizmaster (geheim houden – nodig om het dashboard op een ander apparaat te openen):<br /><code style={{ wordBreak: 'break-all', color: '#f1e1a8' }}>{creds.secret}</code></div>
        <div className="note">Tv-scherm: <code>{P.tvUrl}</code></div>
        <div className="note">Meedoen: <code>{P.playUrl}</code></div>
        <h3 style={{ marginTop: 10 }}>Timers</h3>
        {T('mc', 'Meerkeuzevraag')}{T('open', 'Open vraag')}{T('music', 'Muziekvraag')}{T('wager', 'Inzetten (te laat = laagste inzet)')}{T('board', 'Geheugenbord')}{T('hints', 'Wie ben ik: nieuwe hint na (0 = zelf klikken)')}
        <h3 style={{ marginTop: 10 }}>Punten</h3>
        <label className="row">Bonus muziek (artiest + titel goed) <input className="hin num" type="number" value={s.musicBonus} onChange={e => setS({ ...s, musicBonus: +e.target.value })} /></label>
        <label className="row">Strafpunten bij fout buzzen <input className="hin num" type="number" min={0} value={s.buzzerPenalty} onChange={e => setS({ ...s, buzzerPenalty: +e.target.value })} /></label>
        <label className="row"><input type="checkbox" checked={s.hintPoints} onChange={e => setS({ ...s, hintPoints: e.target.checked })} /> Wie ben ik: meer punten bij minder hints</label>
        <label className="row">Cadeaurecht bij een goed antwoord
          <select className="hin" value={s.giftMode} onChange={e => setS({ ...s, giftMode: e.target.value as Settings['giftMode'] })}>
            <option value="spread">automatisch, verdeeld over de hele avond</option>
            <option value="all">automatisch, bij elk goed antwoord tot ze op zijn</option>
            <option value="off">uit, per ronde zelf uitdelen</option>
          </select></label>
        <label className="row">Geheime opdrachten (ronde {MISSION_ROUND}) lopen door t/m ronde <input className="hin num" type="number" min={MISSION_ROUND} max={7} value={s.missionUntil} onChange={e => setS({ ...s, missionUntil: Math.min(7, Math.max(MISSION_ROUND, +e.target.value)) })} /></label>
        <label className="row">Standaard cadeaurechten per ronde (1e/2e/3e/4e)
          {[0, 1, 2, 3].map(i => <input key={i} className="hin num" type="number" min={0} value={s.giftDefaults[i] ?? 0} onChange={e => { const d = [...s.giftDefaults]; d[i] = +e.target.value; setS({ ...s, giftDefaults: d }) }} />)}
        </label>
        <h3 style={{ marginTop: 10 }}>Weergave</h3>
        <label className="row"><input type="checkbox" checked={s.sound} onChange={e => setS({ ...s, sound: e.target.checked })} /> Geluidseffecten op tv</label>
        <label className="row"><input type="checkbox" checked={s.autoReveal} onChange={e => setS({ ...s, autoReveal: e.target.checked })} /> Antwoord automatisch tonen als iedereen klaar is of de timer afloopt</label>
        <label className="row"><input type="checkbox" checked={s.presenter} onChange={e => setS({ ...s, presenter: e.target.checked })} /> Presentator leest de vragen voor; daarna gaan alle telefoons tegelijk open</label>
        <label className="row"><input type="checkbox" checked={s.buzzAuto} onChange={e => setS({ ...s, buzzAuto: e.target.checked })} /> Buzzer: de snelste typt zijn antwoord en het wordt vanzelf nagekeken</label>
        <label className="row">Tussendoor cadeaus pakken na ongeveer <input className="hin num" type="number" min={0} value={s.giftEvery} onChange={e => setS({ ...s, giftEvery: Math.max(0, +e.target.value) })} /> vragen (0 = alleen na de ronde)</label>
        <label className="row"><input type="checkbox" checked={s.studio3d} onChange={e => setS({ ...s, studio3d: e.target.checked })} /> 3D-studio met bewegende camera op tv (hapert het beeld? Zet dit uit)</label>
        <label className="row">Iemand vergeet "Alles uitgepakt"? Iedereen mag door na <input className="hin num" type="number" min={5} value={s.giftBreak} onChange={e => setS({ ...s, giftBreak: Math.max(5, +e.target.value) })} /> sec</label>
        <label className="row">Automatisch naar de volgende vraag na <input className="hin num" type="number" min={0} value={s.autoNext} onChange={e => setS({ ...s, autoNext: Math.max(0, +e.target.value) })} /> sec (0 = zelf klikken)</label>
        <label className="row"><input type="checkbox" checked={s.showSpoilers} onChange={e => setS({ ...s, showSpoilers: e.target.checked })} /> Antwoorden standaard zichtbaar in het dashboard</label>
        <div className="row"><button className="btn gold" disabled={busy} onClick={() => save(s, title)}>Opslaan</button></div>
      </div>
      <div className="box" style={{ display: 'grid', gap: 12 }}>
        <h3>Spelregels (kort)</h3>
        <div className="note" style={{ lineHeight: 1.6 }}>
          Iedereen speelt individueel. Punten bepalen de ranking; cadeaurechten zijn een apart systeem.
          Na iedere ronde deel je rechten uit (standaard 2/1/1/0). Met een recht pak je een cadeau voor een ander – nooit voor jezelf.
          Het spel is pas helemaal klaar als alle cadeaus zijn uitgepakt.
        </div>
        <h3>Opnieuw beginnen</h3>
        <button className="btn red" disabled={busy} onClick={() => confirm('Scores, antwoorden, kaarten en cadeaurechten wissen? (Vragen en aantallen cadeaus blijven bewaard.)') && act(() => rpc('bg_host_reset', { p_game: creds.id, p_secret: creds.secret, p_keep_gift_totals: true }), 'Spel gereset')}>Spel resetten (voor een nieuwe speelronde)</button>
        <button className="btn" onClick={() => { if (confirm('Uitloggen op deze laptop? Bewaar eerst je spelcode en herstelcode.')) { saveHost(null); location.hash = '#/' } }}>Uitloggen / nieuwe sessie</button>
      </div>
    </div>
  )
}

// =====================================================================
//  VRAGENBANK
// =====================================================================
function Bank(P: PP) {
  const { questions, act, busy, creds, loadQ, settings } = P
  const [round, setRound] = useState(1)
  const [edit, setEdit] = useState<Question | null>(null)
  const list = questions.filter(q => q.round_no === round).sort((a, b) => a.sort - b.sort)

  async function saveQ(q: Question) {
    await act(async () => { await rpc('bg_host_upsert_question', { p_game: creds.id, p_secret: creds.secret, p_q: q }); await loadQ() }, 'Vraag opgeslagen')
    setEdit(null)
  }
  function exportJson() {
    const data = questions.map(({ id, ...rest }: any) => { delete rest.game_id; return rest })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'vragenbank-bondgenoten.json'; a.click()
  }
  function importJson(f: File) {
    f.text().then(t => {
      const items = JSON.parse(t)
      if (!Array.isArray(items)) throw new Error('Ongeldig bestand')
      if (!confirm(`${items.length} vragen importeren en de huidige vragenbank VERVANGEN?`)) return
      act(async () => { await rpc('bg_host_import_questions', { p_game: creds.id, p_secret: creds.secret, p_items: items, p_replace: true }); await loadQ() }, 'Geïmporteerd')
    }).catch(e => alert('Importeren mislukt: ' + e.message))
  }
  const blank = (): Question => ({ round_no: round, sort: (list[list.length - 1]?.sort ?? 0) + 1, kind: round === 3 ? 'mission' : round === 5 ? 'buzzer' : round === 4 ? 'music' : round === 6 ? 'hints' : round === 7 ? 'wager' : 'mc', category: '', difficulty: 2, points: 1, body: { text: '', options: ['', '', '', ''] }, answer: { correct: 0 } })

  return (
    <div className="cols">
      <div className="box">
        <div className="row" style={{ marginBottom: 10 }}>
          {ROUNDS.map(r => <button key={r.no} className={'btn' + (round === r.no ? ' gold' : '')} onClick={() => setRound(r.no)}>{r.no}. {r.name}</button>)}
        </div>
        <div className="warn" style={{ marginBottom: 10 }}>Let op: hier zie je de juiste antwoorden. Speel je zelf mee? Laat iemand anders kijken 😉</div>
        <table className="tbl"><tbody>
          {list.map(q => (
            <tr key={q.id}>
              <td style={{ width: 30 }}>{q.sort}</td>
              <td className="note" style={{ width: 130 }}>{KIND_LABEL[q.kind]}</td>
              <td>{q.body.text}<div className="note">{q.category} · {q.points} pt · niveau {q.difficulty}</div></td>
              <td className="row" style={{ width: 160 }}>
                <button className="btn" onClick={() => setEdit(q)}>Bewerk</button>
                <button className="btn red" disabled={busy} onClick={() => confirm('Verwijderen?') && act(async () => { await rpc('bg_host_delete_question', { p_game: creds.id, p_secret: creds.secret, p_id: q.id }); await loadQ() })}>×</button>
              </td>
            </tr>
          ))}
        </tbody></table>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn gold" onClick={() => setEdit(blank())}>+ Nieuwe vraag</button>
          <button className="btn" onClick={exportJson}>⬇ Exporteren (JSON)</button>
          <label className="btn">⬆ Importeren<input type="file" accept=".json" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && importJson(e.target.files[0])} /></label>
          <button className="btn red" disabled={busy} onClick={() => confirm('Alle vragen vervangen door de standaardvragenbank?') && act(async () => { await rpc('bg_host_import_questions', { p_game: creds.id, p_secret: creds.secret, p_items: settings.test ? TEST_QUESTIONS : DEFAULT_QUESTIONS, p_replace: true }); await loadQ() }, 'Standaardvragen hersteld')}>Standaardvragen herstellen</button>
        </div>
      </div>
      <div className="box">{edit ? <QEditor q={edit} onSave={saveQ} onCancel={() => setEdit(null)} /> : <div className="note">Kies een vraag om te bewerken, of voeg een nieuwe toe.</div>}</div>
    </div>
  )
}

function QEditor({ q, onSave, onCancel }: { q: Question; onSave: (q: Question) => void; onCancel: () => void }) {
  const [x, setX] = useState<Question>(JSON.parse(JSON.stringify(q)))
  useEffect(() => setX(JSON.parse(JSON.stringify(q))), [q])
  const B = (patch: Partial<Question['body']>) => setX(v => ({ ...v, body: { ...v.body, ...patch } }))
  const A = (patch: Partial<Question['answer']>) => setX(v => ({ ...v, answer: { ...v.answer, ...patch } }))
  const hasOpts = x.kind === 'mc' || x.kind === 'wager'
  const lines = (s?: string[]) => (s || []).join('\n')
  const unlines = (s: string) => s.split('\n').map(t => t.trim()).filter(Boolean)
  function finish() {
    const y = { ...x, body: { ...x.body }, answer: { ...x.answer } }
    if (hasOpts) { y.answer.display = y.body.options?.[y.answer.correct ?? 0] }
    else if (x.kind === 'music') y.answer.display = `${y.answer.artist?.[0] || ''} – ${y.answer.title?.[0] || ''}`
    else if (y.answer.accept?.length) y.answer.display = y.answer.accept[0]
    if (!hasOpts) delete y.body.options
    onSave(y)
  }
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <h3>{x.id ? 'Vraag bewerken' : 'Nieuwe vraag'}</h3>
      <div className="row">
        <label>Ronde <select className="hin" value={x.round_no} onChange={e => setX({ ...x, round_no: +e.target.value })}>{ROUNDS.map(r => <option key={r.no} value={r.no}>{r.no}</option>)}</select></label>
        <label>Soort <select className="hin" value={x.kind} onChange={e => setX({ ...x, kind: e.target.value as any })}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Volgorde <input className="hin num" type="number" value={x.sort} onChange={e => setX({ ...x, sort: +e.target.value })} /></label>
        <label>Punten <input className="hin num" type="number" value={x.points} onChange={e => setX({ ...x, points: +e.target.value })} /></label>
        <label>Niveau <select className="hin" value={x.difficulty} onChange={e => setX({ ...x, difficulty: +e.target.value })}><option value={1}>makkelijk</option><option value={2}>gemiddeld</option><option value={3}>moeilijk</option></select></label>
      </div>
      <label>Categorie <input className="hin" value={x.category || ''} onChange={e => setX({ ...x, category: e.target.value })} /></label>
      <label>{x.kind === 'mission' ? 'Opdrachttekst' : 'Vraagtekst'}<textarea className="hin" rows={2} style={{ width: '100%' }} value={x.body.text || ''} onChange={e => B({ text: e.target.value })} /></label>
      {hasOpts && <div style={{ display: 'grid', gap: 6 }}>
        {[0, 1, 2, 3].map(i => (
          <label key={i} className="row"><input type="radio" checked={(x.answer.correct ?? 0) === i} onChange={() => A({ correct: i })} /> {['A', 'B', 'C', 'D'][i]}
            <input className="hin" style={{ flex: 1 }} value={x.body.options?.[i] || ''} onChange={e => { const o = [...(x.body.options || ['', '', '', ''])]; o[i] = e.target.value; B({ options: o }) }} /></label>
        ))}
        <div className="note">Het geselecteerde rondje is het juiste antwoord.</div>
      </div>}
      {x.kind === 'wager' && <label>Inzetopties (komma's) <input className="hin" value={(x.body.wagers || [1, 2, 3, 5]).join(',')} onChange={e => B({ wagers: e.target.value.split(',').map(v => +v.trim()).filter(Boolean) })} /></label>}
      {['open', 'buzzer', 'hints'].includes(x.kind) && <label>Goede antwoorden (één per regel – de eerste wordt op tv getoond)<textarea className="hin" rows={3} style={{ width: '100%' }} value={lines(x.answer.accept)} onChange={e => A({ accept: unlines(e.target.value) })} /></label>}
      {x.kind === 'hints' && <label>Hints (één per regel, van vaag naar duidelijk)<textarea className="hin" rows={5} style={{ width: '100%' }} value={lines(x.body.hints)} onChange={e => B({ hints: unlines(e.target.value) })} /></label>}
      {x.kind === 'music' && <>
        <label>Audiobestand (bijv. media/muziek/11.mp3 of een https-link)<input className="hin" style={{ width: '100%' }} value={x.body.audio || ''} onChange={e => B({ audio: e.target.value })} /></label>
        <label>Artiest (goede varianten, één per regel)<textarea className="hin" rows={2} style={{ width: '100%' }} value={lines(x.answer.artist)} onChange={e => A({ artist: unlines(e.target.value) })} /></label>
        <label>Titel (goede varianten, één per regel)<textarea className="hin" rows={2} style={{ width: '100%' }} value={lines(x.answer.title)} onChange={e => A({ title: unlines(e.target.value) })} /></label>
      </>}
      {x.kind === 'board' && <div className="note">Het geheugenbord bewerk je in src/content/questions.ts (MEMORY_BOARD) of via Exporteren/Importeren.</div>}
      <label>Eigen timer (sec, leeg = standaard)<input className="hin num" type="number" value={x.body.seconds ?? ''} onChange={e => B({ seconds: e.target.value ? +e.target.value : undefined })} /></label>
      <label>Afbeelding (optioneel, pad of link)<input className="hin" style={{ width: '100%' }} value={x.body.image || ''} onChange={e => B({ image: e.target.value || undefined })} /></label>
      <div className="row"><button className="btn gold" onClick={finish}>Opslaan</button><button className="btn" onClick={onCancel}>Annuleren</button></div>
    </div>
  )
}
