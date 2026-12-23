import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BONDS, BOND_ORDER, asset, positionOf, ranked } from '../lib/bonds'
import { Cheque } from '../components/Cheque'
import { errText, retry, rpc } from '../lib/supabase'
import { serverNow, useAwake, useGame, useTick } from '../lib/useGame'
import { giftMoment, giftStats } from '../lib/gifts'
import { CARD_INFO, roundMeta } from '../content/rounds'
import { settingsOf } from '../lib/types'
import type { BondId, GameState, LiveItem, Player } from '../lib/types'

interface Seat { token: string; player_id: string; bond: BondId }
const seatKey = (code: string) => 'bg_p_' + code.toUpperCase()
const loadSeat = (code: string): Seat | null => { try { return JSON.parse(localStorage.getItem(seatKey(code)) || 'null') } catch { return null } }
const saveSeat = (code: string, s: Seat | null) => { try { s ? localStorage.setItem(seatKey(code), JSON.stringify(s)) : localStorage.removeItem(seatKey(code)) } catch { /* */ } }

export default function PlayPage() {
  const { code: pcode } = useParams()
  const nav = useNavigate()
  const [codeIn, setCodeIn] = useState('')
  if (!pcode) return (
    <div className="phone"><div className="phone-inner" style={{ justifyContent: 'center' }}>
      <img src={asset('logo-bondgenoten.jpg')} style={{ width: '100%', borderRadius: 12 }} />
      <input className="ph-input" placeholder="SPELCODE" value={codeIn} maxLength={6} onChange={e => setCodeIn(e.target.value.toUpperCase())} style={{ textAlign: 'center', letterSpacing: '.3em', fontSize: 28 }} />
      <button className="ph-btn ph-gold" disabled={codeIn.length < 6} onClick={() => nav('/play/' + codeIn)}>Meedoen</button>
    </div></div>
  )
  return <Joined code={pcode.toUpperCase()} />
}

function Joined({ code }: { code: string }) {
  const g = useGame(code)
  useAwake()
  const [seat, setSeat] = useState<Seat | null>(() => loadSeat(code))
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tried = useRef(false)

  // automatisch opnieuw verbinden met een bewaard toestel-token
  useEffect(() => {
    if (!seat || tried.current) return
    tried.current = true
    rpc('bg_join', { p_code: code, p_bond: seat.bond, p_token: seat.token }).catch(e => {
      const m = String(e?.message || '')
      if (m.includes('BOND_TAKEN') || m.includes('NO_GAME') || m.includes('BAD_TOKEN')) { saveSeat(code, null); setSeat(null); setErr(errText(e)) }
    })
  }, [seat, code])

  async function claim(bond: BondId) {
    setBusy(true); setErr(null)
    try {
      const r = await rpc<any>('bg_join', { p_code: code, p_bond: bond, p_token: null })
      const s = { token: r.token, player_id: r.player_id, bond }
      saveSeat(code, s); tried.current = true; setSeat(s)
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }

  if (g.error && !g.game) return <div className="phone"><div className="phone-inner" style={{ justifyContent: 'center' }}><div className="err">{g.error}</div></div></div>
  if (!g.game) return <div className="phone"><div className="phone-inner" style={{ justifyContent: 'center', alignItems: 'center' }}>Laden…</div></div>

  const me = seat ? g.players.find(p => p.id === seat.player_id) : undefined
  if (!seat || !me) {
    return (
      <div className="phone"><div className="phone-inner">
        <img src={asset('logo-bondgenoten.jpg')} style={{ width: '100%', borderRadius: 12 }} />
        <div style={{ textAlign: 'center' }} className="upper">Kies jouw bondje</div>
        {err && <div className="err">{err}</div>}
        {BOND_ORDER.map(b => {
          const p = g.players.find(x => x.bond === b)
          const meta = BONDS[b]
          return (
            <button key={b} className="ph-btn" disabled={busy || p?.claimed} onClick={() => claim(b)}
              style={{ background: `linear-gradient(90deg, ${meta.color}, #111 80%)`, border: '2px solid #6b5b33' }}>
              <img src={meta.logo} style={{ width: 52, height: 52, borderRadius: 8 }} />
              <div><div style={{ fontSize: 22 }}>{(p?.name || meta.person).toUpperCase()}</div><div className="small" style={{ opacity: .85 }}>{meta.bond}{p?.claimed ? ' · al bezet' : ''}</div></div>
            </button>
          )
        })}
        <div className="muted small" style={{ textAlign: 'center' }}>Spelcode {code}</div>
      </div></div>
    )
  }
  return <Controller g={g} seat={seat} me={me} onLost={() => { saveSeat(code, null); setSeat(null) }} />
}

// =====================================================================
function Controller({ g, seat, me, onLost }: { g: ReturnType<typeof useGame>; seat: Seat; me: Player; onLost: () => void }) {
  const st = g.game!.state as GameState
  const it = st.item
  const now = useTick(200)
  const [tab, setTab] = useState<'spel' | 'cadeaus' | 'kaarten'>('spel')
  const [mine, setMine] = useState<{ mission?: any; answers: Record<string, any>; seq?: number }>({ answers: {} })
  const [local, setLocal] = useState<Record<string, any>>({})
  const [err, setErr] = useState<string | null>(null)
  const b = BONDS[me.bond]

  // hartslag + persoonlijke gegevens
  const refreshMe = useCallback(async () => {
    try { setMine(await rpc('bg_me', { p_token: seat.token })) }
    catch (e: any) { if (String(e?.message).includes('BAD_TOKEN')) onLost() }
  }, [seat.token, onLost])
  useEffect(() => {
    const ping = () => rpc('bg_ping', { p_token: seat.token }).catch(e => { if (String(e?.message).includes('BAD_TOKEN')) onLost() })
    ping(); refreshMe()
    const i = setInterval(() => { ping(); refreshMe() }, 8000)
    const v = () => { if (document.visibilityState === 'visible') { ping(); refreshMe() } }
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', v) }
  }, [seat.token, refreshMe, onLost])
  useEffect(() => { refreshMe(); setErr(null) }, [it?.seq, it?.phase, it?.revealed, refreshMe])
  useEffect(() => { if (it?.seq) navigator.vibrate?.(80) }, [it?.seq])

  const answersNow = { ...(mine.seq === it?.seq ? mine.answers : {}), ...(local[String(it?.seq)] || {}) }
  async function submit(slot: string, payload: any) {
    if (!it) return
    setErr(null)
    setLocal(l => ({ ...l, [String(it.seq)]: { ...(l[String(it.seq)] || {}), [slot]: payload } }))
    navigator.vibrate?.(40)
    try {   // haperende wifi: vanzelf opnieuw sturen (de database telt een antwoord nooit dubbel)
      await retry(() => rpc('bg_submit', { p_token: seat.token, p_seq: it.seq, p_slot: slot, p_payload: payload })
        .catch(e => { if (String(e?.message).includes('ALREADY')) return; throw e }))
    }
    catch (e: any) {
      const m = String(e?.message || '')
      if (!m.includes('ALREADY')) setLocal(l => { const x = { ...(l[String(it.seq)] || {}) }; delete x[slot]; return { ...l, [String(it.seq)]: x } })
      if (!(slot === 'buzz' && m.includes('CLOSED')) && slot !== 'claim') setErr(errText(e))   // net te laat gedrukt: geen foutmelding nodig
    }
    refreshMe(); g.reload()
  }

  const gs = giftStats(g.players, g.targets, g.rights)
  const myRights = g.rights.filter(r => r.earner_id === me.id && (r.status === 'open' || r.status === 'chosen'))
  const openRights = myRights.filter(r => r.status === 'open')
  const saving = settingsOf(g.game).giftMode !== 'off' && ['item', 'round_intro', 'intro'].includes(st.screen)
  // nieuwe vraag: vanzelf terug naar het spel
  // nieuwe vraag, nieuwe ronde of cadeaumoment voorbij: altijd terug naar het spel
  useEffect(() => { if (st.screen !== 'gifts') setTab('spel') }, [st.screen, it?.seq])
  // zelf 'Alles uitgepakt' gemeld: ook meteen terug
  const unpacked = st.screen === 'gifts' && answersNow.claim != null
  useEffect(() => { if (unpacked) setTab('spel') }, [unpacked])
  // na de ronde een cadeau te kiezen? Meteen het juiste scherm
  useEffect(() => { if (st.screen === 'gifts' && openRights.length > 0) setTab('cadeaus') }, [st.screen, openRights.length > 0]) // eslint-disable-line
  const myCards = g.cards.filter(c => c.player_id === me.id && c.status === 'available')

  return (
    <div className="phone desk-phone" style={{ '--bond': b.color2 } as any}>
      <div className="desk-strip" />
      <div className="phone-inner tablet">
        <div className="ph-head" style={{ borderColor: b.color === '#f2f2f2' ? '#ddd' : b.color }}>
          <img src={b.logo} />
          <div><div className="nm">{me.name}</div><div className="bd">{b.bond}</div></div>
          <div className="sc"><b>{me.score}</b><span>punten · #{positionOf(g.players, me)}</span></div>
        </div>
        <div className="ph-tabs">
          <button className={tab === 'spel' ? 'on' : ''} onClick={() => setTab('spel')}>Spel</button>
          <button className={tab === 'cadeaus' ? 'on' : ''} onClick={() => setTab('cadeaus')}>Cadeaus{openRights.length > 0 && <span className="dot">{openRights.length}</span>}</button>
          <button className={tab === 'kaarten' ? 'on' : ''} onClick={() => setTab('kaarten')}>Kaarten{myCards.length > 0 && <span className="dot">{myCards.length}</span>}</button>
        </div>
        {err && <div className="err">{err}</div>}
        {!g.online && <div className="err">Verbinding weggevallen – we proberen het opnieuw…</div>}
        {st.paused && <div className="ph-big"><div style={{ fontSize: 60 }}>⏸</div><div className="upper" style={{ fontSize: 26 }}>Pauze</div><div className="muted">Even wachten op de quizmaster.</div></div>}

        {!st.paused && st.screen === 'gifts' && st.gift && <Uitpakken g={g} st={st} me={me} now={now} done={answersNow.claim != null} openRights={openRights.length} submit={submit} />}
        {!st.paused && tab === 'spel' && (
          <>
            {openRights.length > 0 && (saving
              ? <div className="okmsg">🎁 {openRights.length} cadeaurecht{openRights.length > 1 ? 'en' : ''} verdiend. Pakken mag bij het volgende cadeaumoment.</div>
              : <button className="ph-btn ph-gold" onClick={() => setTab('cadeaus')}>🎁 Je mag {openRights.length > 1 ? `${openRights.length} cadeaus` : 'een cadeau'} pakken! Tik hier</button>)}
            <GameView st={st} it={it} me={me} players={g.players} answers={answersNow} mission={mine.mission} submit={submit} now={now} />
            {st.mission && !st.mission.done && mine.mission?.seq === st.mission.seq && !(st.screen === 'item' && it?.kind === 'mission') && <MissionReminder text={mine.mission.text} until={st.mission.until} />}
          </>
        )}
        {!st.paused && tab === 'cadeaus' && <GiftsView g={g} me={me} seat={seat} gs={gs} saving={saving} />}
        {!st.paused && tab === 'kaarten' && <CardsView g={g} me={me} seat={seat} />}
      </div>
    </div>
  )
}

/** Cadeaumoment: de ontvanger meldt zelf dat alles is uitgepakt; daarna gaat het spel verder. */
function Uitpakken({ g, st, me, now, done, openRights, submit }: { g: ReturnType<typeof useGame>; st: GameState; me: Player; now: number; done: boolean; openRights: number; submit: (slot: string, p: any) => void }) {
  const m = giftMoment(g.rights, st.gift?.at)
  const mine = m.rights.filter(r => r.recipient_id === me.id)
  const nm = (id: string) => g.players.find(p => p.id === id)?.name || ''
  const from = [...new Set(mine.map(r => nm(r.earner_id)))].join(' en ')
  const wait = m.recipients.filter(id => id !== me.id && g.players.find(p => p.id === id)?.answered_seq !== st.item?.seq).map(nm)
  const late = now - new Date(st.gift!.at).getTime() > settingsOf(g.game).giftBreak * 1000
  return (
    <div className="ph-card" style={{ display: 'grid', gap: 10, textAlign: 'center' }}>
      {mine.length > 0 && !done && <>
        <div className="upper" style={{ fontSize: 22 }}>🎁 {mine.length > 1 ? `${mine.length} cadeaus` : 'Een cadeau'} voor jou!</div>
        <div className="muted">{from} {from.includes(' en ') ? 'pakken' : 'pakt'} {mine.length > 1 ? 'ze' : 'het'} onder de boom.</div>
        {m.open === 0
          ? <button className="ph-btn ph-gold" onClick={() => submit('claim', { ok: true })}>✅ Alles uitgepakt, verder!</button>
          : <div className="muted small">Wacht tot iedereen heeft gekozen…</div>}
      </>}
      {mine.length > 0 && done && <div className="okmsg">Uitgepakt ✓</div>}
      {(mine.length === 0 || done) && openRights === 0 && <div className="muted">{m.open > 0 ? 'Er wordt nog een cadeau gekozen…' : wait.length ? `${wait.join(' en ')} ${wait.length > 1 ? 'pakken' : 'pakt'} uit…` : 'We gaan zo verder!'}</div>}
      {late && !done && <button className="ph-btn ph-ghost" onClick={() => submit('claim', { ok: true, force: true })}>⏭ Toch verder gaan</button>}
    </div>
  )
}

/** Lopende geheime opdracht, onderaan het scherm terug te lezen. */
function MissionReminder({ text, until }: { text: string; until: number }) {
  const [show, setShow] = useState(false)
  useEffect(() => { if (!show) return; const t = setTimeout(() => setShow(false), 6000); return () => clearTimeout(t) }, [show])
  return <button className="ph-btn ph-ghost" style={{ fontSize: 16, textTransform: 'none' }} onClick={() => setShow(s => !s)}>{show ? text : `🕵️ Geheime opdracht (t/m ronde ${until}) · tik om te lezen`}</button>
}

function Big({ icon, title, sub }: { icon: string; title: string; sub?: string }) {
  return <div className="ph-big"><div style={{ fontSize: 64 }}>{icon}</div><div className="upper" style={{ fontSize: 24 }}>{title}</div>{sub && <div className="muted">{sub}</div>}</div>
}

function GameView({ st, it, me, players, answers, mission, submit, now }: {
  st: GameState; it?: LiveItem | null; me: Player; players: Player[]; answers: Record<string, any>; mission: any
  submit: (slot: string, p: any) => void; now: number
}) {
  const [text, setText] = useState('')
  const [artist, setArtist] = useState('')
  const [title, setTitle] = useState('')
  const [showMission, setShowMission] = useState(false)
  useEffect(() => { setText(''); setArtist(''); setTitle(''); setShowMission(false) }, [it?.seq])
  const b = BONDS[me.bond]
  const colors = ['#c0392b', '#1f6fd1', '#d4a017', '#2a9d48']
  const letters = ['A', 'B', 'C', 'D']
  const left = it?.ends_at ? Math.max(0, Math.ceil((new Date(it.ends_at).getTime() - now) / 1000)) : null

  // tijd bijna om en wel iets getypt: vanzelf insturen
  const sent = useRef(0)
  useEffect(() => {
    if (st.screen !== 'item' || !it?.ends_at || it.phase !== 'answer' || it.options || it.revealed || answers.answer != null || sent.current === it.seq) return
    if (it.kind === 'buzzer' && it.answering !== me.id) return
    if (it.kind === 'hints' && (it.hints_shown || 1) < (it.hints?.length || 0)) return   // er komt nog een hint
    const draft = it.kind === 'music' ? (artist.trim() || title.trim() ? { artist: artist.trim(), title: title.trim() } : null) : text.trim() ? { text: text.trim() } : null
    if (!draft || now < new Date(it.ends_at).getTime() - 600) return
    sent.current = it.seq
    submit('answer', draft)
  }, [now]) // eslint-disable-line

  if (st.screen !== 'item' || !it) {
    const m = roundMeta(st.round)
    if (st.screen === 'lobby') return <Big icon="📺" title="Je bent verbonden!" sub="Kijk naar de tv. Het spel begint zo." />
    if (st.screen === 'intro') return <Big icon="🎬" title="De show begint" sub="Kijk naar de tv!" />
    if (st.screen === 'round_intro') return <Big icon="🎯" title={`Ronde ${st.round}: ${m?.name}`} sub={m?.explain.join(' ')} />
    if (st.screen === 'end' && (st.endStep || 0) >= 2 && ranked(players)[0]?.id === me.id) return (
      <div className="ph-big"><div className="upper" style={{ fontSize: 24 }}>Gefeliciteerd!</div><Cheque name={me.name} small /></div>
    )
    if (st.screen === 'end') return <Big icon="🏆" title="Eindstand" sub={`Jij eindigt op plek ${positionOf(players, me)} met ${me.score} punten.`} />
    if (st.screen === 'gifts') return <Big icon="🎁" title="Cadeaumoment" sub="Is alles uitgepakt? Dan gaan we vanzelf verder." />
    return <Big icon="📺" title="Kijk naar de tv" sub={`Je staat op plek ${positionOf(players, me)} met ${me.score} punten.`} />
  }

  const res = it.results?.[me.id]
  if (it.revealed && it.kind !== 'mission') {
    return (
      <div className="ph-big">
        <div style={{ fontSize: 80 }}>{res?.ok ? '✅' : '❌'}</div>
        <div className="upper" style={{ fontSize: 26 }}>{res?.ok ? 'Goed!' : 'Helaas'}</div>
        {res?.pts ? <div style={{ fontSize: 38, color: res.pts > 0 ? '#8fffaa' : '#ff8a7a' }}>{res.pts > 0 ? '+' : ''}{res.pts}</div> : null}
        {it.gifts?.includes(me.id) && <div className="okmsg" style={{ fontSize: 20 }}>🎁 Je verdient {(n => n > 1 ? `${n} cadeaurechten` : 'een cadeaurecht')(it.gifts.filter(x => x === me.id).length)}!</div>}
        {it.correct_text && <div className="ph-card" style={{ width: '100%' }}><div className="muted small upper">Juiste antwoord</div><div style={{ fontSize: 20 }}>{it.correct_text}</div></div>}
      </div>
    )
  }

  // de presentator leest de vraag voor; iedereen gaat op hetzelfde moment open
  if (it.open_at && now < new Date(it.open_at).getTime()) return <Big icon="👂" title="Luister naar de vraag" sub={it.kind === 'buzzer' ? 'Zo meteen mag je drukken!' : it.kind === 'music' ? 'Zo start het fragment.' : it.kind === 'board' ? 'Kijk naar de tv.' : 'Straks kan iedereen tegelijk antwoorden.'} />

  const timerLine = left != null && <div className="muted" style={{ textAlign: 'right' }}>⏱ {left} sec</div>
  const done = (slot = 'answer') => answers[slot] != null
  const closed = it.phase === 'closed'

  switch (it.kind) {
    case 'board':
      return <Big icon="👀" title="Kijk goed naar de tv!" sub={left ? `Onthoud alles… nog ${left} seconden.` : 'De vragen komen zo op je telefoon.'} />
    case 'mission': {
      const m = mission && mission.seq === st.mission?.seq ? mission : null
      if (!m) return <Big icon="🕵️" title="Even wachten" sub="Je geheime opdracht wordt klaargezet…" />
      const judged = it.results?.[me.id]
      return (
        <div className="ph-big" style={{ justifyContent: 'flex-start' }}>
          <div className="ph-card" style={{ width: '100%', borderColor: b.color }}>
            <div className="muted small upper">Jouw geheime opdracht (laat niemand meekijken!)</div>
            <div style={{ fontSize: 22, marginTop: 10, minHeight: 80, filter: showMission ? 'none' : 'blur(9px)' }} onClick={() => setShowMission(s => !s)}>{m.text}</div>
            <button className="ph-btn ph-ghost" style={{ marginTop: 10 }} onClick={() => setShowMission(s => !s)}>{showMission ? '🙈 Verbergen' : '👁 Tik om te bekijken'}</button>
            <div className="muted small" style={{ marginTop: 8 }}>Waard: {m.points} punten</div>
          </div>
          {judged ? <div className={judged.ok ? 'okmsg' : 'err'} style={{ width: '100%' }}>{judged.ok ? `Goedgekeurd! +${judged.pts}` : 'Afgekeurd door de quizmaster'}</div>
            : it.brief ? <div className="okmsg" style={{ width: '100%' }}>Voer hem ongemerkt uit. Je hebt de tijd t/m ronde {st.mission?.until}. Je kunt hem steeds onderaan je scherm teruglezen.</div>
            : done('claim') ? <div className="okmsg" style={{ width: '100%' }}>Gemeld! Wacht op de ontknoping op tv…</div>
            : closed ? null : <>
                <div className="upper" style={{ fontSize: 22 }}>Is het gelukt?</div>
                <button className="ph-btn ph-gold" onClick={() => submit('claim', { ok: true })}>✅ Ja, gelukt!</button>
                <button className="ph-btn ph-ghost" onClick={() => submit('claim', { ok: false })}>❌ Nee, niet gelukt</button>
              </>}
        </div>
      )
    }
    case 'buzzer': {
      const out = it.out?.includes(me.id)
      const order = players.filter(p => p.buzz_seq === it.seq && p.buzz_at).sort((a, z) => +new Date(a.buzz_at!) - +new Date(z.buzz_at!))
      const pos = order.findIndex(p => p.id === me.id)
      return (
        <div className="ph-big">
          <div className="ph-q" style={{ textAlign: 'center' }}>{it.text}</div>
          {out ? <Big icon="❌" title="Fout – je bent uitgeschakeld" />
            : it.answering === me.id ? (done() ? <Big icon="📨" title="Ingestuurd" sub={answers.answer.text} /> : <>
                {timerLine}
                <div className="upper" style={{ fontSize: 22 }}>🥇 Jij was de snelste!</div>
                <input className="ph-input" autoFocus placeholder="Typ je antwoord" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && text.trim() && submit('answer', { text: text.trim() })} />
                <button className="ph-btn ph-gold" disabled={!text.trim()} onClick={() => submit('answer', { text: text.trim() })}>Insturen</button>
              </>)
            : it.answering && !done('buzz') ? <Big icon="🔔" title={`${players.find(p => p.id === it.answering)?.name} was sneller`} sub="Fout antwoord? Dan mag jij weer drukken." />
            : done('buzz') || pos >= 0 ? <Big icon={pos === 0 ? '🥇' : '🔔'} title={pos === 0 ? 'Jij was de snelste!' : pos < 0 ? 'Gedrukt!' : `Je drukte als ${pos + 1}e`} sub={pos === 0 ? 'Jij mag zo antwoorden!' : pos < 0 ? 'Wie was de snelste?' : 'Wacht af…'} />
            : <button className="buzzer dome" disabled={closed} style={{ '--bond': b.color2 } as any} onClick={() => submit('buzz', {})}><span>DRUK!</span></button>}
        </div>
      )
    }
  }

  // inzetfase
  if (it.kind === 'wager' && it.phase === 'wager') {
    const opts = [...(it.wagers || [1, 2, 3, 5]), ...(me.mods.allin ? [10] : [])]
    if (done('wager')) return <Big icon="🔒" title={`Inzet: ${answers.wager.amount} punten`} sub="Wacht tot iedereen heeft ingezet." />
    return (
      <div className="ph-big">
        {timerLine}
        <div className="upper" style={{ fontSize: 22 }}>Hoeveel zet je in?</div>
        <div className="muted">Categorie: {it.category}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, width: '100%' }}>
          {opts.map(w => <button key={w} className="ph-btn ph-gold" style={{ fontSize: 34, minHeight: 90 }} onClick={() => submit('wager', { amount: w })}>{w}</button>)}
        </div>
      </div>
    )
  }

  if (closed && !done()) return <Big icon="⏱" title="De tijd is om" sub="Wacht op de onthulling…" />

  if (it.options) {
    const chosen = answers.answer?.choice
    return (
      <>
        {timerLine}
        <div className="ph-card ph-q">{it.text}{it.wagers_shown?.[me.id] != null && <div className="muted small">Jouw inzet: {it.wagers_shown[me.id]}</div>}</div>
        {it.options.map((o, i) => (
          <button key={i} className={'ph-btn' + (chosen === i ? ' sel' : '')} disabled={chosen != null || closed}
            style={{ background: colors[i], opacity: chosen != null && chosen !== i ? .35 : 1 }} onClick={() => submit('answer', { choice: i })}>
            <span className="l">{letters[i]}</span>{o}
          </button>
        ))}
        {chosen != null && <div className="okmsg">Antwoord ingestuurd ✓</div>}
      </>
    )
  }

  if (it.kind === 'music') {
    if (done()) return <Big icon="🎵" title="Ingestuurd" sub={`${answers.answer.artist || '–'} · ${answers.answer.title || '–'}`} />
    return (
      <>
        {timerLine}
        <div className="ph-card ph-q">🎵 {it.text}</div>
        <input className="ph-input" placeholder="Artiest" value={artist} onChange={e => setArtist(e.target.value)} />
        <input className="ph-input" placeholder="Titel van het nummer" value={title} onChange={e => setTitle(e.target.value)} />
        <button className="ph-btn ph-gold" disabled={!artist.trim() && !title.trim()} onClick={() => submit('answer', { artist: artist.trim(), title: title.trim() })}>Insturen</button>
      </>
    )
  }

  // open vraag / wie ben ik
  if (done()) return <Big icon="📨" title="Ingestuurd" sub={answers.answer.text} />
  return (
    <>
      {timerLine}
      <div className="ph-card ph-q">{it.text}</div>
      {it.kind === 'hints' && (it.hints || []).slice(0, it.hints_shown || 1).map((h, i) => <div key={i} className="ph-card small">Hint {i + 1}: {h}</div>)}
      <input className="ph-input" placeholder="Jouw antwoord" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && text.trim() && submit('answer', { text: text.trim() })} />
      <button className="ph-btn ph-gold" disabled={!text.trim()} onClick={() => submit('answer', { text: text.trim() })}>Insturen{it.kind === 'hints' ? ' (één poging!)' : ''}</button>
    </>
  )
}

function GiftsView({ g, me, seat, gs, saving }: { saving: boolean; g: ReturnType<typeof useGame>; me: Player; seat: Seat; gs: ReturnType<typeof giftStats> }) {
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [spent, setSpent] = useState<string[]>([])   // zojuist gebruikt, ook als het scherm nog niet is bijgewerkt
  const open = g.rights.filter(r => r.earner_id === me.id && r.status === 'open' && !spent.includes(r.id))
  // blijft na het afvinken nog even staan, zodat je weet voor wie je iets moet pakken
  const chosen = g.rights.filter(r => r.earner_id === me.id && (r.status === 'chosen' || (r.status === 'used' && r.chosen_at && serverNow() - new Date(r.chosen_at).getTime() < 180000)))
  const others = gs.stats.filter(s => s.player.id !== me.id)
  const mine = gs.stats.find(s => s.player.id === me.id)
  async function choose(rid: string, pid: string) {
    setBusy(true); setErr(null)
    try { await rpc('bg_choose_gift', { p_token: seat.token, p_right: rid, p_recipient: pid }); setSpent(x => [...x, rid]); g.reload(); navigator.vibrate?.([60, 40, 60]) }
    catch (e: any) {   // keuze was toch al aangekomen: gewoon bijwerken
      if (String(e?.message).includes('NOT_OPEN')) { setSpent(x => [...x, rid]); g.reload() } else setErr(errText(e))
    } finally { setBusy(false) }
  }
  return (
    <>
      {err && <div className="err">{err}</div>}
      {chosen.map(r => {
        const p = g.players.find(x => x.id === r.recipient_id)
        return <div key={r.id} className="okmsg" style={{ fontSize: 18 }}>🎁 Pak nu een cadeau voor <b>{p?.name}</b> onder de kerstboom!</div>
      })}
      {open.length > 0 ? (
        <div className="ph-card" style={{ display: 'grid', gap: 10 }}>
          <div className="upper">Je hebt {open.length} cadeaurecht{open.length > 1 ? 'en' : ''}</div>
          <div className="muted small">{saving ? 'Zo meteen kies je voor wie je een cadeau pakt.' : 'Voor wie pak je een cadeau? (Nooit voor jezelf!)'}</div>
          {others.map(s => {
            const full = s.remaining <= 0
            const bb = BONDS[s.player.bond]
            return (
              <button key={s.player.id} className="ph-btn" disabled={busy || full || saving} onClick={() => choose(open[0].id, s.player.id)}
                style={{ background: `linear-gradient(90deg, ${bb.color}, #111 85%)`, border: '2px solid #6b5b33' }}>
                <img src={bb.logo} style={{ width: 44, height: 44, borderRadius: 8 }} />
                <div><div>{s.player.name.toUpperCase()}</div><div className="small" style={{ opacity: .85 }}>{full ? 'Heeft al alles' : `nog ${s.remaining} tegoed`}</div></div>
              </button>
            )
          })}
        </div>
      ) : chosen.length === 0 && <div className="ph-card muted">Je hebt op dit moment geen cadeaurechten. Win spellen om cadeautjes te mogen pakken!</div>}
      <div className="ph-card">
        <div className="muted small upper">Jouw cadeautjes</div>
        <div style={{ fontSize: 22, marginTop: 6 }}>{mine?.received ?? 0} van de {mine?.total ?? 0} uitgepakt</div>
      </div>
    </>
  )
}

function CardsView({ g, me, seat }: { g: ReturnType<typeof useGame>; me: Player; seat: Seat }) {
  const [err, setErr] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const cards = g.cards.filter(c => c.player_id === me.id)
  async function play(id: string, target?: string) {
    setErr(null)
    try { await rpc('bg_play_card', { p_token: seat.token, p_card: id, p_target: target ?? null }); setPick(null) }
    catch (e) { setErr(errText(e)) }
  }
  if (!cards.length) return <div className="ph-card muted">Je hebt nog geen speciale kaarten. De quizmaster deelt ze uit tijdens het spel.</div>
  return (
    <>
      {err && <div className="err">{err}</div>}
      {cards.map(c => {
        const info = CARD_INFO[c.type]
        const used = c.status === 'used'
        return (
          <div key={c.id} className="ph-card" style={{ opacity: used ? .45 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ fontSize: 30 }}>{info.icon}</span><b className="upper">{info.name}</b>{used && <span className="muted small">gebruikt</span>}</div>
            <div className="muted" style={{ margin: '6px 0 10px' }}>{info.text}</div>
            {!used && (pick === c.id ? (
              <div style={{ display: 'grid', gap: 8 }}>
                {g.players.filter(p => p.id !== me.id).map(p => (
                  <button key={p.id} className="ph-btn ph-ghost" onClick={() => play(c.id, p.id)}><img src={BONDS[p.bond].logo} style={{ width: 34, height: 34, borderRadius: 6 }} />{p.name}</button>
                ))}
                <button className="ph-btn ph-ghost" onClick={() => setPick(null)}>Annuleren</button>
              </div>
            ) : <button className="ph-btn ph-gold" onClick={() => info.target ? setPick(c.id) : confirm(`${info.name} nu spelen?`) && play(c.id)}>Speel kaart</button>)}
          </div>
        )
      })}
    </>
  )
}
