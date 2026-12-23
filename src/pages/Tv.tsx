import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { serverNow, useAwake, useGame, useTick } from '../lib/useGame'
import { cached, preload } from '../lib/preload'
import voices from '../content/voice.json'
import { DEFAULT_QUESTIONS } from '../content/questions'
import { TEST_QUESTIONS } from '../content/testquestions'
import { hasVoice, say, studioSecs, voiceKey } from '../lib/speech'
import { BONDS, asset, byBondOrder, isOnline, ranked } from '../lib/bonds'
import { giftMoment, giftStats } from '../lib/gifts'
import { sfx, setSoundEnabled, unlockAudio } from '../lib/sound'
import { Countdown, RankingBoard, Snow, Stage, Toasts } from '../components/common'
import { Cheque } from '../components/Cheque'
import { roundMeta, CARD_INFO } from '../content/rounds'
import type { GameState, LiveItem, Player } from '../lib/types'
import { settingsOf } from '../lib/types'

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: .6 } }

/** "×2" als iemand met één vraag meer cadeaurechten verdient. */
const times = (gifts: string[] | undefined, id: string) => { const n = (gifts || []).filter(x => x === id).length; return n > 1 ? `×${n}` : '' }
const media = (p: string) => p.startsWith('http') ? p : `${import.meta.env.BASE_URL}${p}`

/** Presentator: opgenomen stem als die er is, anders de Nederlandse stem van de browser. */
let voiceAudio: HTMLAudioElement | null = null
function hush() { voiceAudio?.pause(); voiceAudio = null; try { speechSynthesis.cancel() } catch { /* niet ondersteund */ } }
function speak(text: string) {
  hush()
  if (!text) return
  const browserVoice = () => { try {
    const u = new SpeechSynthesisUtterance(text); u.lang = 'nl-NL'
    const vs = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('nl'))
    u.voice = vs.find(v => /natural|google/i.test(v.name)) || vs[0] || null
    speechSynthesis.speak(u)
  } catch { /* geen stem beschikbaar */ } }
  if (!hasVoice(text)) return browserVoice()
  voiceAudio = new Audio(cached(media(`media/stem/${voiceKey(text)}.mp3`)))
  const a = voiceAudio
  a.play().catch(e => { if (a === voiceAudio && e?.name !== 'AbortError') browserVoice() })   // opname niet te laden
}

export default function TvPage() {
  const { code } = useParams()
  const g = useGame(code)
  const now = useTick(200)
  const [started, setStarted] = useState(false)
  const st = g.game?.state as GameState | undefined
  const settings = settingsOf(g.game)
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound])
  useAwake()
  // alles alvast binnenhalen: leidervideo, stem en muziek
  const test = g.game ? !!settings.test : null
  useEffect(() => {
    if (test == null) return
    const music = (test ? TEST_QUESTIONS : DEFAULT_QUESTIONS).map(q => q.body.audio).filter((a): a is string => !!a && !a.startsWith('http'))
    preload([asset('leader.mp4'), ...Object.keys(voices).map(k => media(`media/stem/${k}.mp3`)), ...music.map(media)])
  }, [test])

  // ---------- geluid bij overgangen ----------
  const prev = useRef<{ screen?: string; seq?: number; revealed?: boolean; leader?: string; answered?: number; buzz?: string; claimed?: number }>({})
  const leader = g.players.length ? ranked(g.players)[0] : undefined
  useEffect(() => {
    if (!st || !started) return
    const p = prev.current
    const it = st.item
    if (st.screen !== p.screen) {
      if (st.screen === 'round_intro') sfx(st.round === 8 ? 'finale' : 'roundIntro')
      else if (st.screen === 'ranking' || st.screen === 'round_results') sfx('hit')
      else if (st.screen === 'gifts') sfx('gift')
      else if (st.screen === 'end') sfx('finale')
    }
    if (it && it.seq !== p.seq && st.screen === 'item') sfx('whoosh')
    if (it && it.revealed && !p.revealed && it.seq === p.seq) {
      sfx('reveal')
      const anyOk = Object.values(it.results || {}).some(r => r.ok)
      setTimeout(() => sfx(anyOk ? 'correct' : 'wrong'), 650)
    }
    if (leader && p.leader && leader.id !== p.leader && leader.score > 0) setTimeout(() => sfx('leader'), 900)
    const answered = it ? g.players.filter(x => x.answered_seq === it.seq).length : 0
    if (p.answered != null && answered > p.answered && it?.seq === p.seq) sfx('lock')
    const firstBuzz = it ? g.players.filter(x => x.buzz_seq === it.seq).sort((a, b) => +new Date(a.buzz_at!) - +new Date(b.buzz_at!))[0]?.id : undefined
    if (firstBuzz && firstBuzz !== p.buzz) sfx('buzz')
    const claimed = g.players.filter(x => x.claimed).length
    if (p.claimed != null && claimed > p.claimed) sfx('join')
    prev.current = { screen: st.screen, seq: it?.seq, revealed: !!it?.revealed, leader: leader?.id, answered, buzz: firstBuzz, claimed }
  })

  // ---------- presentator ----------
  const it0 = st?.item
  const line = !st || st.paused ? null
    : st.screen === 'round_intro' ? { id: `r${st.round}-${st.seq}`, text: say.round(st.round || 0) }
    : st.screen === 'end' && (st.endStep || 0) >= 2 && leader ? { id: 'winner', text: say.winner(leader.name) }
    : st.screen === 'item' && it0?.answering && !it0.revealed ? { id: `b${it0.seq}${it0.answering}`, text: say.buzz(g.players.find(p => p.id === it0.answering)?.name || '') }
    : st.screen === 'item' && it0?.speak && !it0.revealed && serverNow() - it0.speak.at < 6000 ? { id: `i${it0.speak.at}`, text: it0.speak.text }
    : null
  const spoken = useRef('')
  useEffect(() => {
    if (!started || !settings.presenter || !line || spoken.current === line.id) return
    spoken.current = line.id
    const t = setTimeout(() => speak(line.text), line.id === 'winner' ? 1500 : line.id[0] === 'b' ? 250 : 400)   // na het overgangsgeluid
    timers.current.push(t)
  }, [started, settings.presenter, line?.id]) // eslint-disable-line
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  // stil bij pauze, bij het antwoord en bij een ander scherm
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; hush() }, [st?.paused, st?.screen, it0?.seq, it0?.revealed, it0?.phase])

  // ---------- events → toasts en cadeaumomenten ----------
  const seenEvent = useRef<number | null>(null)
  const [toasts, setToasts] = useState<{ id: number; node: ReactNode }[]>([])
  const pById = useCallback((id?: string) => g.players.find(p => p.id === id), [g.players])
  useEffect(() => {
    if (g.loading || !g.game) return
    const last = g.events[g.events.length - 1]?.id ?? 0
    if (seenEvent.current == null) { seenEvent.current = last; return }
    const fresh = g.events.filter(e => e.id > (seenEvent.current as number))
    seenEvent.current = last
    for (const e of fresh) {
      const p = pById(e.data?.player || e.data?.earner)
      const t = pById(e.data?.target || e.data?.recipient)
      let node: ReactNode = null
      if (e.type === 'card_played') {
        const c = CARD_INFO[e.data.type]
        node = <><img src={p && BONDS[p.bond].logo} />{p?.name.toUpperCase()} SPEELT {c?.icon} {c?.name}{t ? <> OP {t.name.toUpperCase()}</> : null}</>
        started && sfx('card')
      } else if (e.type === 'card_granted') {
        const c = CARD_INFO[e.data.type]
        node = <><img src={p && BONDS[p.bond].logo} />{p?.name.toUpperCase()} VERDIENT DE KAART {c?.icon} {c?.name}</>
        started && sfx('card')
      } else if (e.type === 'rights') {
        if (st?.screen !== 'item') node = <><img src={p && BONDS[p.bond].logo} />{p?.name.toUpperCase()} VERDIENT {e.data.count} 🎁 CADEAURECHT{e.data.count > 1 ? 'EN' : ''}</>
        started && sfx('gift')
      } else if (e.type === 'gift_used') {
        node = <>🎁 {t?.name.toUpperCase()} HEEFT EEN CADEAU GEKREGEN</>
      } else if (e.type === 'gift_chosen') {
        started && sfx('gift')
        if (st?.screen === 'item') node = <>🎁 {p?.name.toUpperCase()} PAKT EEN CADEAU VOOR {t?.name.toUpperCase()}</>
      } else if (e.type === 'message') {
        node = <>{e.data.text}</>
      }
      if (node) {
        const id = e.id
        setToasts(x => [...x.slice(-2), { id, node }])
        setTimeout(() => setToasts(x => x.filter(t => t.id !== id)), 6000)
      }
    }
  }, [g.events, pById, started])

  // Actueel cadeaumoment: gekozen, nog niet uitgepakt
  const moment = useMemo(() => g.rights.filter(r => r.status === 'chosen').sort((a, b) => +new Date(a.chosen_at || 0) - +new Date(b.chosen_at || 0))[0], [g.rights])

  if (!started) return (
    <div className="tv-start">
      <img src={asset('logo-bondgenoten.jpg')} style={{ width: 520 }} />
      <div className="muted">Spelcode {code}</div>
      <button onClick={() => { unlockAudio(); setStarted(true); document.documentElement.requestFullscreen?.().catch(() => {}) }}>
        ▶ Start tv-scherm (volledig scherm + geluid)
      </button>
    </div>
  )
  if (!g.game || !st) return <Stage dark><div className="layer center title-s">{g.error || 'Laden…'}</div></Stage>

  const it = st.item
  const showMoment = moment && st.screen !== 'item' && st.screen !== 'intro'
  return (
    <Stage dark={st.screen === 'intro'}>
      {st.screen !== 'intro' && <Snow />}
      <AnimatePresence mode="wait">
        <motion.div key={st.screen + (st.screen === 'item' ? '-' + it?.seq : st.screen === 'round_intro' ? '-' + st.round : st.screen === 'intro' ? '-' + st.intro : '')} className="layer" {...fade}>
          {st.screen === 'lobby' && <Lobby code={g.game.code} players={g.players} now={now} />}
          {st.screen === 'intro' && <Intro nonce={st.intro || 0} players={g.players} presenter={settings.presenter} />}
          {st.screen === 'ranking' && <RankingBoard players={g.players} />}
          {st.screen === 'round_intro' && <><RoundIntro round={st.round || 1} />{st.advance_at && <div className="gplate next-up">WE BEGINNEN OVER <b className="goldtext">{Math.max(0, Math.ceil((new Date(st.advance_at).getTime() - now) / 1000))}</b></div>}</>}
          {st.screen === 'item' && it && <><ItemScreen it={it} players={g.players} now={now} st={st} /><NextUp it={it} now={now} /></>}
          {st.screen === 'round_results' && <RoundResults st={st} players={g.players} />}
          {st.screen === 'gifts' && <Gifts g={g} />}
          {st.screen === 'round_results' && st.advance_at && <div className="gplate next-up">{(st.round || 0) >= 8 ? 'EINDSTAND' : 'WE GAAN VERDER'} OVER <b className="goldtext">{Math.max(0, Math.ceil((new Date(st.advance_at).getTime() - now) / 1000))}</b></div>}
          {st.screen === 'end' && <End players={g.players} step={st.endStep || 0} gifts={giftStats(g.players, g.targets, g.rights)} />}
        </motion.div>
      </AnimatePresence>
      <AnimatePresence>{showMoment && <GiftMoment key={moment.id} earner={pById(moment.earner_id)} recipient={pById(moment.recipient_id || undefined)} />}</AnimatePresence>
      <Toasts items={toasts} />
      {st.paused && <div className="paused"><div className="title-xl goldtext">PAUZE</div><div className="title-s">We zijn zo terug</div></div>}
      {settings.test && <div style={{ position: 'absolute', top: 14, right: 18, zIndex: 50, fontSize: 24, background: '#c26a00', padding: '6px 16px', borderRadius: 8 }}>TEST</div>}
      {!g.online && <div style={{ position: 'absolute', top: 16, right: 20, zIndex: 50, fontSize: 22, background: '#5a1a12', padding: '8px 14px', borderRadius: 8 }}>Verbinding herstellen…</div>}
    </Stage>
  )
}

// =====================================================================
function Lobby({ code, players, now }: { code: string; players: Player[]; now: number }) {
  const url = `${location.origin}${location.pathname}#/play/${code}`
  return (
    <>
      <img src={asset('logo-bondgenoten.jpg')} style={{ position: 'absolute', left: 70, top: 60, width: 780, borderRadius: 18, boxShadow: '0 20px 60px rgba(0,0,0,.6)' }} />
      <div style={{ position: 'absolute', left: 70, top: 520, width: 780 }}>
        <div className="title-l goldtext">KERSTEDITIE 2026</div>
        <div className="title-s" style={{ marginTop: 10, color: '#f3ead0', textShadow: '0 2px 8px #000' }}>THE CHRISTMAS GAMES</div>
      </div>
      <div className="gframe" style={{ position: 'absolute', right: 70, top: 70, width: 900, padding: 30, display: 'flex', gap: 30, alignItems: 'center' }}>
        <div style={{ background: '#fff', padding: 16, borderRadius: 12 }}><QRCodeSVG value={url} size={300} /></div>
        <div>
          <div className="title-s" style={{ color: '#cfc3a0' }}>SCAN & SPEEL MEE</div>
          <div style={{ fontSize: 26, marginTop: 14, color: '#cfc3a0' }}>SPELCODE</div>
          <div className="goldtext" style={{ fontSize: 76, letterSpacing: '.1em' }}>{code}</div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 70, right: 90, bottom: 70, display: 'flex', gap: 26, justifyContent: 'flex-end' }}>
        {byBondOrder(players).map(p => {
          const on = isOnline(p, now)
          const b = BONDS[p.bond]
          return (
            <motion.div key={p.id} className="gframe" animate={{ scale: on ? 1 : .96, opacity: on ? 1 : .6 }} style={{ width: 270, padding: 0 }}>
              <div style={{ height: 200, position: 'relative', overflow: 'hidden', background: '#202020' }}>
                <img src={b.portrait} style={{ position: 'absolute', left: '50%', top: '5%', width: '92%', transform: 'translateX(-50%)', filter: on ? 'none' : 'grayscale(1) brightness(.5)' }} />
              </div>
              <div className="gbar" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8 }}>
                <img src={b.logo} style={{ width: 44, height: 44, borderRadius: 6 }} />
                <div style={{ fontSize: 24 }}>{p.name.toUpperCase()}<div style={{ fontSize: 16, color: on ? '#8fffaa' : '#999' }}>{on ? '● VERBONDEN' : p.claimed ? '○ OPNIEUW VERBINDEN…' : '○ WACHT OP TELEFOON'}</div></div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </>
  )
}

// =====================================================================
function Intro({ nonce, players, presenter }: { nonce: number; players: Player[]; presenter: boolean }) {
  type Ph = 'video' | 'studio' | 'title' | 'bond' | 'ranking'
  const [ph, setPh] = useState<Ph>('video')
  const [bi, setBi] = useState(0)
  const vid = useRef<HTMLVideoElement>(null)
  const video = useMemo(() => cached(asset('leader.mp4')), [nonce])
  const order = byBondOrder(players)
  useEffect(() => { setPh('video'); setBi(0) }, [nonce])
  useEffect(() => {
    if (ph === 'video') {
      const v = vid.current
      if (v) { v.currentTime = 0; v.play().catch(() => setPh('studio')) }
    }
    if (ph === 'studio') {
      sfx('whoosh'); if (presenter) speak(say.welcome)
      const t = setTimeout(() => setPh('title'), studioSecs(presenter) * 1000); return () => clearTimeout(t)
    }
    if (ph === 'title') { sfx('hit'); const t = setTimeout(() => setPh('bond'), 5500); return () => clearTimeout(t) }
    if (ph === 'bond') {
      sfx('whoosh'); setTimeout(() => sfx('hit'), 350)
      const t = setTimeout(() => { if (bi < order.length - 1) setBi(bi + 1); else setPh('ranking') }, 3600)
      return () => clearTimeout(t)
    }
    if (ph === 'ranking') sfx('leader')
  }, [ph, bi, order.length])

  return (
    <AnimatePresence mode="wait">
      {ph === 'video' && (
        <motion.div key="v" className="layer" {...fade} style={{ background: '#000' }}>
          <video ref={vid} src={video} style={{ width: '100%', height: '100%', objectFit: 'cover' }} playsInline onEnded={() => setPh('studio')} />
        </motion.div>
      )}
      {ph === 'studio' && (
        <motion.div key="s" className="layer" {...fade} style={{ overflow: 'hidden', background: '#000' }}>
          <motion.img src={asset('studio.jpg')} initial={{ scale: 1.25, x: 80 }} animate={{ scale: 1.05, x: -40 }} transition={{ duration: 5.5, ease: 'easeOut' }}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(.75) saturate(1.1)' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,.75) 100%), linear-gradient(0deg, rgba(0,0,0,.85), rgba(0,0,0,0) 45%)' }} />
          <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1, duration: 1 }}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 110, textAlign: 'center' }}>
            <div className="title-s" style={{ letterSpacing: '.4em', color: '#e9dcb0' }}>WELKOM IN HET HUIS VAN</div>
            <div className="title-xl goldtext" style={{ marginTop: 10 }}>DE BONDGENOTEN</div>
          </motion.div>
        </motion.div>
      )}
      {ph === 'title' && (
        <motion.div key="t" className="layer center" {...fade} style={{ background: 'radial-gradient(circle at center, #2a2210 0%, #000 70%)' }}>
          <motion.img src={asset('logo-bondgenoten.jpg')} initial={{ scale: 1.6, opacity: 0, filter: 'blur(20px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 1.4, ease: 'easeOut' }}
            style={{ width: 1100, mixBlendMode: 'screen' }} />
          <motion.div className="title-l goldtext" initial={{ y: 40, opacity: 0, letterSpacing: '0.6em' }} animate={{ y: 0, opacity: 1, letterSpacing: '0.12em' }} transition={{ delay: 1.2, duration: 1.2 }}>KERSTEDITIE 2026</motion.div>
          <motion.div className="title-s" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.3 }} style={{ marginTop: 18, color: '#d9cba0', letterSpacing: '.4em' }}>THE CHRISTMAS GAMES</motion.div>
        </motion.div>
      )}
      {ph === 'bond' && order[bi] && (() => {
        const p = order[bi]; const b = BONDS[p.bond]
        return (
          <motion.div key={'b' + bi} className="layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ background: `radial-gradient(circle at 35% 50%, ${b.color}66 0%, #000 65%)` }}>
            <div className="bond-intro">
              <motion.img className="logo" src={b.logo} initial={{ scale: .2, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 90, damping: 12 }} />
              <div>
                <motion.div className="title-xl goldtext" initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: .35, duration: .7 }}>{b.bond}</motion.div>
                <motion.div className="title-l" initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: .7, duration: .7 }} style={{ color: '#fff', marginTop: 12 }}>{p.name}</motion.div>
              </div>
              <motion.div className="who" initial={{ y: 200, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .9, duration: .9 }}>
                <img src={b.portrait} />
              </motion.div>
            </div>
          </motion.div>
        )
      })()}
      {ph === 'ranking' && (
        <motion.div key="r" className="layer" {...fade} style={{ background: 'var(--brick) center/cover' }}>
          <Snow />
          <RankingBoard players={players} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// =====================================================================
function RoundIntro({ round }: { round: number }) {
  const m = roundMeta(round)
  const fin = round === 8
  return (
    <div className="layer center" style={{ background: fin ? 'radial-gradient(circle, rgba(80,50,0,.55), rgba(0,0,0,.85))' : 'rgba(0,0,0,.35)' }}>
      <motion.div initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 80, damping: 12, delay: .3 }}
        className="gplate" style={{ padding: '30px 90px', textAlign: 'center' }}>
        <div className="title-s" style={{ color: '#cfc3a0', letterSpacing: '.3em' }}>{fin ? 'DE LAATSTE RONDE' : `RONDE ${round}`}</div>
        <div className="title-xl goldtext" style={{ marginTop: 6 }}>{m?.name}</div>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="title-m" style={{ marginTop: 40, textShadow: '0 4px 14px #000' }}>{m?.tagline}</motion.div>
      <div style={{ marginTop: 40, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
        {m?.explain.map((e, i) => (
          <motion.div key={i} initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.8 + i * .5 }}
            style={{ fontSize: 38, background: 'rgba(0,0,0,.7)', padding: '10px 30px', borderRadius: 12, border: '2px solid #6b5b33' }}>{e}</motion.div>
        ))}
      </div>
    </div>
  )
}

// =====================================================================
/** Rechtsboven, nadat het antwoord is getoond. */
function NextUp({ it, now }: { it: LiveItem; now: number }) {
  if (!it.next_at) return null
  const s = Math.max(0, Math.ceil((new Date(it.next_at).getTime() - now) / 1000))
  return <div className="gplate next-up">{it.brief ? 'VOLGENDE RONDE' : it.index + 1 < it.total ? 'VOLGENDE VRAAG' : 'RONDEUITSLAG'} OVER <b className="goldtext">{s}</b></div>
}

function Head({ it }: { it: LiveItem }) {
  const m = roundMeta(it.round)
  return (
    <div className="q-head">
      <div className="gplate"><span className="goldtext">{m?.name}</span></div>
      {it.kind !== 'mission' && it.kind !== 'board' && <div className="gplate">VRAAG {it.num} / {it.count}</div>}
      {it.category && it.kind !== 'mission' && <div className="gplate" style={{ color: '#cfc3a0' }}>{it.category}</div>}
    </div>
  )
}

function Answered({ it, players }: { it: LiveItem; players: Player[] }) {
  const since = it.phase_at ? new Date(it.phase_at).getTime() : 0
  return (
    <div className="answered">
      <span className="lbl">{it.phase === 'wager' ? 'Inzet bepaald' : it.kind === 'mission' ? 'Gemeld' : 'Geantwoord'}</span>
      {byBondOrder(players).map(p => {
        const on = p.answered_seq === it.seq && (!p.answered_at || new Date(p.answered_at).getTime() >= since - 1500)
        return <img key={p.id} src={BONDS[p.bond].logo} className={on ? 'on' : ''} />
      })}
    </div>
  )
}

function ResultsStrip({ it, players }: { it: LiveItem; players: Player[] }) {
  if (!it.revealed || !it.results) return null
  return (
    <div className="results-strip">
      {byBondOrder(players).map((p, i) => {
        const r = it.results![p.id]
        return (
          <motion.div key={p.id} className="gplate rchip" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .8 + i * .25 }}>
            <img src={BONDS[p.bond].logo} />
            <div style={{ flex: 1 }}>
              <div>{p.name.toUpperCase()}</div>
              <div className="txt">{r?.text || (it.kind === 'wager' && r?.wager ? '' : '—')}{r?.wager ? ` inzet ${r.wager}` : ''}</div>
            </div>
            {it.gifts?.includes(p.id) && <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1] }} style={{ fontSize: 34 }}>🎁{times(it.gifts, p.id)}</motion.span>}
            <div className={r?.ok ? 'r-ok' : 'r-bad'}>{r?.ok ? '✓' : '✗'}</div>
            <div style={{ fontSize: 34, minWidth: 54, textAlign: 'right', color: (r?.pts || 0) < 0 ? '#ff8a7a' : '#f1e1a8' }}>{r?.pts ? (r.pts > 0 ? '+' : '') + r.pts : '0'}</div>
          </motion.div>
        )
      })}
    </div>
  )
}

function ItemScreen({ it, players, now, st }: { it: LiveItem; players: Player[]; now: number; st: GameState }) {
  const audio = useRef<HTMLAudioElement>(null)
  // zolang de presentator voorleest: nog geen antwoorden, timer of muziek
  const open = !it.open_at || now >= new Date(it.open_at).getTime()
  const playing = useRef<number | null>(null)
  const song = useMemo(() => it.audio ? (it.audio.startsWith('http') ? it.audio : cached(media(it.audio))) : undefined, [it.audio])
  useEffect(() => {
    const a = audio.current
    if (!a || it.kind !== 'music' || !it.play) return
    if (!open) playing.current = null                       // wordt (opnieuw) voorgelezen: straks vanaf het begin
    const again = playing.current !== it.play               // nieuw fragment, of 'Fragment opnieuw'
    if (!open || st.paused || (it.revealed && !again)) { a.pause(); return }
    if (again) { playing.current = it.play; a.currentTime = 0 }
    a.play().catch(() => {})
  }, [it.play, it.kind, it.revealed, open, st.paused])
  const onTick = useCallback((s: number) => { if (s <= 5 && s > 0) sfx(s <= 3 ? 'tickHigh' : 'tick') }, [])
  const timer = !open ? <Listening /> : !st.paused && <Countdown endsAt={it.ends_at} duration={it.duration} fast={it.fast} now={now} onTick={onTick} />

  // ---------- geheugenbord ----------
  if (it.kind === 'board') {
    const hidden = !open || it.board_hidden || (it.ends_at ? new Date(it.ends_at).getTime() < now : false)
    return (
      <>
        <Head it={it} />
        <div className="board">
          {(it.board || []).map((t, i) => (
            <motion.div key={i} className={'tile' + (hidden ? ' hidden' : '')} style={{ background: t.color }}
              initial={{ rotateY: 90 }} animate={{ rotateY: hidden ? 180 : 0 }} transition={{ delay: hidden ? i * .03 : i * .05, duration: .5 }}>
              <span style={{ transform: hidden ? 'scaleX(-1)' : undefined }}>{hidden ? '?' : t.emoji}</span>
            </motion.div>
          ))}
        </div>
        {timer}
        {hidden && open && <div className="correct-banner gplate" style={{ top: 'auto', bottom: 30, fontSize: 44, padding: '14px 50px' }}>DE VRAGEN KOMEN OP JE TELEFOON</div>}
      </>
    )
  }

  // ---------- geheime opdrachten ----------
  if (it.kind === 'mission') {
    return (
      <>
        <Head it={it} />
        {!it.missions_reveal ? (
          <div className="layer center">
            <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 3 }} className="gplate" style={{ padding: '40px 80px', textAlign: 'center' }}>
              <div style={{ fontSize: 120 }}>🕵️</div>
              <div className="title-l goldtext">{it.brief ? 'DE SABOTEURS ZIJN ACTIEF' : 'DE ONTKNOPING'}</div>
              <div className="title-s" style={{ marginTop: 16, color: '#cfc3a0' }}>{it.brief ? <>Bekijk je geheime opdracht op je telefoon.<br />Je hebt de tijd t/m ronde {st.mission?.until}. Vertrouw niemand…</> : 'Is jouw opdracht gelukt? Meld het op je telefoon.'}</div>
            </motion.div>
            {!it.brief && <Answered it={it} players={players} />}
          </div>
        ) : (
          <div style={{ position: 'absolute', left: 140, right: 140, top: 200, display: 'flex', flexDirection: 'column', gap: 22 }}>
            {it.missions_reveal.map((m, i) => {
              const p = players.find(x => x.id === m.player)!
              if (!p) return null
              return (
                <motion.div key={m.player} className="gplate" initial={{ x: -100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * .8 }}
                  style={{ display: 'flex', alignItems: 'center', gap: 26, padding: '14px 28px' }}>
                  <img src={BONDS[p.bond].logo} style={{ width: 100, height: 100, borderRadius: 10 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 30, color: '#cfc3a0' }}>{p.name.toUpperCase()}</div>
                    <div style={{ fontSize: 40 }}>{m.text}</div>
                  </div>
                  <div style={{ fontSize: 70, color: m.ok ? '#8fffaa' : '#ff8a7a' }}>{m.ok ? '✓' : '✗'}</div>
                </motion.div>
              )
            })}
          </div>
        )}
      </>
    )
  }

  // ---------- buzzer: het uitdagingsduel met desks ----------
  if (it.kind === 'buzzer') {
    const order = players.filter(p => p.buzz_seq === it.seq && p.buzz_at).sort((a, b) => +new Date(a.buzz_at!) - +new Date(b.buzz_at!))
    const out = it.out || []
    const active = order.find(p => !out.includes(p.id))
    const winner = Object.entries(it.results || {}).find(([, r]) => r.ok)?.[0]
    const heroId = winner || active?.id
    const hero = players.find(p => p.id === heroId)
    return (
      <>
        <Head it={it} />
        <div className="q-text gframe" style={{ top: 150, minHeight: 200, flexDirection: 'column', gap: 14 }}>
          <div>{it.text}</div>
          <AnimatePresence mode="wait">
            <motion.div key={(hero?.id || 'none') + (winner ? 'w' : '') + (it.revealed ? 'r' : '')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              style={{ fontSize: 34, color: winner ? '#8fffaa' : '#f1e1a8' }}>
              {it.revealed
                ? <>{winner && hero ? `${hero.name.toUpperCase()} HEEFT HET GOED!${it.gifts?.includes(hero.id) ? ` +🎁${times(it.gifts, hero.id)}` : ''} ` : ''}ANTWOORD: <span style={{ color: '#fff' }}>{it.correct_text}</span></>
                : hero ? <>{hero.name.toUpperCase()} {it.answering === hero.id ? 'GEEFT ANTWOORD…' : 'DRUKTE ALS EERSTE!'}</>
                : !open ? <>LUISTER NAAR DE VRAAG…</> : <motion.span animate={{ opacity: [.5, 1, .5] }} transition={{ repeat: Infinity, duration: 1.4 }}>DRUK OP DE KNOP!</motion.span>}
            </motion.div>
          </AnimatePresence>
        </div>
        {it.answering && it.ends_at && !it.revealed && <div className="buzz-clock">{Math.max(0, Math.ceil((new Date(it.ends_at).getTime() - now) / 1000))}</div>}
        <div className="studio-floor"><div /></div>
        <div className="desks">
          {byBondOrder(players).map(p => {
            const b = BONDS[p.bond]
            const pos = order.findIndex(x => x.id === p.id)
            const isOut = out.includes(p.id)
            const isHero = p.id === heroId
            const ok = winner === p.id
            const strip = ok ? '#5cff8d' : isOut ? '#ff4b3a' : pos >= 0 ? b.color2 : '#f4f4f4'
            return (
              <motion.div key={p.id} className={'desk' + (isOut ? ' out' : '') + (isHero ? ' hero' : '')} style={{ '--bond': ok ? '#5cff8d' : b.color2 } as any}>
                {pos >= 0 && <div className="desk-pos">{pos + 1}</div>}
                <div className="who"><img src={b.portrait} /></div>
                <div className="top">
                  <motion.div className="strip" style={{ background: strip, boxShadow: `0 0 22px ${strip}, 0 0 6px ${strip}` }}
                    animate={isHero && !it.revealed ? { opacity: [1, .35, 1] } : { opacity: 1 }} transition={{ repeat: isHero && !it.revealed ? Infinity : 0, duration: .5 }} />
                </div>
                <div className="pillar">
                  <div className="display">{p.score}</div>
                  <img className="cube" src={b.logo} />
                </div>
                <div className="base" />
              </motion.div>
            )
          })}
        </div>
      </>
    )
  }

  // ---------- wie ben ik ----------
  if (it.kind === 'hints') {
    const shown = it.revealed ? (it.hints?.length || 0) : (it.hints_shown || 1)
    return (
      <>
        <Head it={it} />
        <div className="hints">
          {(it.hints || []).slice(0, shown).map((h, i) => (
            <motion.div key={i} className="gplate hint" initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
              <span className="n">HINT {i + 1}</span><span>{h}</span>
            </motion.div>
          ))}
        </div>
        {it.revealed
          ? <motion.div className="correct-banner gplate" style={{ top: 'auto', bottom: 190 }} initial={{ scale: .4 }} animate={{ scale: 1 }}><small>IK BEN…</small><span className="goldtext">{it.correct_text}</span></motion.div>
          : <div style={{ position: 'absolute', right: 80, top: 60, fontSize: 30, color: '#f1e1a8', textShadow: '0 2px 6px #000' }}>NU NOG {(it.hints?.length || 5) - (it.hints_shown || 1) + 1}× PUNTEN{it.ends_at && (it.hints_shown || 1) < (it.hints?.length || 0) ? ` · HINT OVER ${Math.max(0, Math.ceil((new Date(it.ends_at).getTime() - now) / 1000))}` : ''}</div>}
        {!it.revealed && <Answered it={it} players={players} />}
        <ResultsStrip it={it} players={players} />
      </>
    )
  }

  // ---------- inzet ----------
  if (it.kind === 'wager' && it.phase === 'wager') {
    return (
      <>
        <Head it={it} />
        <div className="layer center">
          <div className="gplate" style={{ padding: '30px 80px', textAlign: 'center' }}>
            <div className="title-xl goldtext">ZET IN!</div>
            <div className="title-s" style={{ marginTop: 10, color: '#cfc3a0' }}>Hoeveel punten durf jij te riskeren? Categorie: {it.category}</div>
          </div>
          <div style={{ display: 'flex', gap: 30, marginTop: 60 }}>
            {(it.wagers || [1, 2, 3, 5]).map(w => <div key={w} className="gframe" style={{ width: 170, height: 170, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 90 }}><span className="goldtext">{w}</span></div>)}
          </div>
        </div>
        {timer}
        <Answered it={it} players={players} />
      </>
    )
  }

  // ---------- meerkeuze / open / muziek ----------
  const letters = ['A', 'B', 'C', 'D']
  const pickers = (i: number) => it.revealed ? players.filter(p => it.results?.[p.id]?.text === it.options?.[i]) : []
  return (
    <>
      <Head it={it} />
      {it.kind === 'music' && <audio ref={audio} src={song} preload="auto" />}
      <div className="q-text gframe" style={it.options ? undefined : { top: 230, minHeight: 300 }}>
        {it.kind === 'music' && !it.revealed
          ? <div className="center" style={{ gap: 20 }}>
              <Equalizer />
              <div>{it.text}</div>
              <div style={{ fontSize: 30, color: '#cfc3a0' }}>VUL DE ARTIEST ÉN DE TITEL IN</div>
            </div>
          : <div className="center" style={{ gap: 16 }}>
              {it.image && <img src={it.image.startsWith('http') ? it.image : `${import.meta.env.BASE_URL}${it.image}`} style={{ maxHeight: 200, maxWidth: 700, borderRadius: 10 }} />}
              <div>{it.text}</div>
            </div>}
      </div>
      {it.wagers_shown && (
        <div style={{ position: 'absolute', left: 140, right: 140, top: 470, display: 'flex', gap: 20, justifyContent: 'center' }}>
          {byBondOrder(players).map(p => <div key={p.id} className="pill" style={{ fontSize: 26, padding: '8px 18px', background: 'rgba(0,0,0,.75)', border: '2px solid #6b5b33' }}>
            <img src={BONDS[p.bond].logo} style={{ width: 36, height: 36 }} /> {p.name.toUpperCase()}: {it.wagers_shown?.[p.id] ?? 0}
          </div>)}
        </div>
      )}
      {it.options && (open || it.revealed) && (
        <div className="opts" style={it.wagers_shown ? { top: 560 } : undefined}>
          {it.options.map((o, i) => (
            <motion.div key={i} className={'gframe opt' + (it.revealed ? (i === it.correct_index ? ' right' : ' wrong') : '')}
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .3 + i * .15 }}>
              <span className="letter">{letters[i]}</span><span>{o}</span>
              <span className="pickers">{pickers(i).map(p => <img key={p.id} src={BONDS[p.bond].logo} />)}</span>
            </motion.div>
          ))}
        </div>
      )}
      {!it.options && it.revealed && (
        <motion.div className="correct-banner gplate" initial={{ scale: .4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring' }}>
          <small>HET JUISTE ANTWOORD</small><span className="goldtext">{it.correct_text}</span>
        </motion.div>
      )}
      {!it.revealed && timer}
      {!it.revealed && open && <Answered it={it} players={players} />}
      {it.revealed && !it.options && <ResultsStrip it={it} players={players} />}
      {it.revealed && it.options && <ResultsMini it={it} players={players} />}
    </>
  )
}

function ResultsMini({ it, players }: { it: LiveItem; players: Player[] }) {
  return (
    <div style={{ position: 'absolute', left: 140, right: 140, bottom: 40, display: 'flex', gap: 18, justifyContent: 'center' }}>
      {byBondOrder(players).map((p, i) => {
        const r = it.results?.[p.id]
        return (
          <motion.div key={p.id} className="gplate" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1 + i * .2 }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 20px', fontSize: 30 }}>
            <img src={BONDS[p.bond].logo} style={{ width: 52, height: 52, borderRadius: 6 }} />
            {p.name.toUpperCase()}
            <span style={{ color: r?.ok ? '#8fffaa' : '#ff8a7a', fontSize: 38 }}>{r?.ok ? '✓' : '✗'}</span>
            <span style={{ color: (r?.pts || 0) < 0 ? '#ff8a7a' : '#f1e1a8' }}>{r?.pts ? (r.pts > 0 ? '+' : '') + r.pts : 0}</span>
            {it.gifts?.includes(p.id) && <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1] }} style={{ fontSize: 38 }}>🎁{times(it.gifts, p.id)}</motion.span>}
          </motion.div>
        )
      })}
    </div>
  )
}

function Listening() {
  return <div className="listening gplate"><Equalizer small /> LUISTER GOED…</div>
}

function Equalizer({ small }: { small?: boolean } = {}) {
  return (
    <div style={{ display: 'flex', gap: small ? 5 : 10, alignItems: 'flex-end', height: small ? 40 : 90 }}>
      {Array.from({ length: small ? 5 : 12 }).map((_, i) => (
        <motion.div key={i} style={{ width: small ? 8 : 18, background: 'linear-gradient(180deg,#f6e7b4,#a98c4a)', borderRadius: 4 }}
          animate={{ height: small ? [10, 38, 16, 30, 10] : [20, 90, 35, 70, 20] }} transition={{ repeat: Infinity, duration: 1 + (i % 4) * .25, delay: i * .07 }} />
      ))}
    </div>
  )
}

// =====================================================================
function RoundResults({ st, players }: { st: GameState; players: Player[] }) {
  const m = roundMeta(st.roundResults?.round)
  return (
    <>
      <div className="gplate" style={{ position: 'absolute', left: '50%', top: 60, transform: 'translateX(-50%)', padding: '18px 60px', textAlign: 'center', whiteSpace: 'nowrap' }}>
        <div style={{ fontSize: 28, color: '#cfc3a0' }}>TUSSENSTAND NA</div>
        <div className="title-m goldtext">{m?.name}</div>
      </div>
      <RankingBoard players={players} deltas={st.roundResults?.deltas} title={false} />
    </>
  )
}

// =====================================================================
function Gifts({ g }: { g: ReturnType<typeof useGame> }) {
  const s = giftStats(g.players, g.targets, g.rights)
  const st = g.game!.state as GameState
  const m = giftMoment(g.rights, st.gift?.at)
  const busyWith = st.gift && !m.open ? byBondOrder(g.players).filter(p => m.recipients.includes(p.id) && p.answered_seq !== st.item?.seq) : []
  return (
    <>
      <div className="gplate" style={{ position: 'absolute', left: '50%', top: 60, transform: 'translateX(-50%)', padding: '18px 60px', textAlign: 'center', whiteSpace: 'nowrap' }}>
        <div className="title-m">🎁 <span className="goldtext">CADEAUTJES</span> 🎁</div>
        <div style={{ fontSize: 28, color: '#cfc3a0', marginTop: 6 }}>{s.unwrapped} VAN DE {s.total} UITGEPAKT · {s.open} RECHT{s.open === 1 ? '' : 'EN'} OPEN</div>
        {s.open > 0 && <div style={{ fontSize: 30, color: '#f1e1a8', marginTop: 6 }}>KIES OP JE TELEFOON: {byBondOrder(g.players).filter(p => s.stats.find(x => x.player.id === p.id)?.openRights).map(p => p.name.toUpperCase()).join(' · ')}</div>}
      </div>
      {busyWith.length > 0 && <motion.div className="gplate" initial={{ y: 60, opacity: 0, x: '-50%' }} animate={{ y: 0, opacity: 1, x: '-50%' }}
        style={{ position: 'absolute', left: '50%', bottom: 26, padding: '12px 44px', fontSize: 34, whiteSpace: 'nowrap', zIndex: 6 }}>
        <span className="goldtext">{busyWith.map(p => p.name.toUpperCase()).join(' & ')}</span> {busyWith.length > 1 ? 'PAKKEN' : 'PAKT'} UIT… KLAAR? MELD HET OP JE TELEFOON</motion.div>}
      <div className="gift-grid">
        {byBondOrder(g.players).map((p, i) => {
          const x = s.stats.find(y => y.player.id === p.id)!
          const b = BONDS[p.bond]
          return (
            <motion.div key={p.id} className="gframe gcol" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * .15 }}>
              <div className="top"><img src={b.portrait} /></div>
              <div className="gbar" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, fontSize: 32 }}>
                <img src={b.logo} style={{ width: 50, height: 50, borderRadius: 6 }} />{p.name.toUpperCase()}
              </div>
              <div className="meta">
                <div style={{ fontSize: 24, color: '#cfc3a0' }}>UITGEPAKT</div>
                <div style={{ fontSize: 46 }}><span className="goldtext">{x.received}</span> / {x.total}</div>
                <div className="bar"><div style={{ width: `${x.total ? (x.received / x.total) * 100 : 0}%` }} /></div>
                <div style={{ fontSize: 24, color: '#cfc3a0', marginTop: 8 }}>MAG NOG PAKKEN VOOR EEN ANDER</div>
                <div className="giftlist">{x.openRights ? Array.from({ length: x.openRights }).map((_, k) => <motion.span key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: .5 + k * .1 }}>🎁</motion.span>) : <span style={{ fontSize: 26, color: '#777' }}>—</span>}</div>
                {x.remaining <= 0 && x.total > 0 && <div style={{ fontSize: 24, color: '#8fffaa' }}>✓ ALLES ONTVANGEN</div>}
              </div>
            </motion.div>
          )
        })}
      </div>
    </>
  )
}

function GiftMoment({ earner, recipient }: { earner?: Player; recipient?: Player }) {
  if (!earner || !recipient) return null
  const e = BONDS[earner.bond], r = BONDS[recipient.bond]
  return (
    <motion.div className="moment" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="title-l" initial={{ scale: .3 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}>🎁 <span className="goldtext">CADEAUMOMENT</span> 🎁</motion.div>
      <div className="row">
        <motion.div className="gframe pp" initial={{ x: -300, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: .3 }}><img src={e.portrait} /></motion.div>
        <motion.div className="title-l" initial={{ scale: 0 }} animate={{ scale: [0, 1.4, 1] }} transition={{ delay: .9 }}>➜</motion.div>
        <motion.div className="gframe pp" initial={{ x: 300, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: .6 }}><img src={r.portrait} /></motion.div>
      </div>
      <motion.div className="title-m" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 }} style={{ textAlign: 'center' }}>
        {earner.name} pakt een cadeau voor <span className="goldtext">{recipient.name}</span>
      </motion.div>
      <motion.div className="title-s" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, .5, 1] }} transition={{ delay: 2.2, duration: 2, repeat: Infinity }} style={{ color: '#cfc3a0' }}>
        ONDER DE KERSTBOOM…
      </motion.div>
    </motion.div>
  )
}

// =====================================================================
function End({ players, step, gifts }: { players: Player[]; step: number; gifts: ReturnType<typeof giftStats> }) {
  const order = ranked(players)
  const winner = order[0]
  useEffect(() => { if (step >= 2) { sfx('winner') } else if (step === 1) sfx('roundIntro') }, [step])
  return (
    <div className="layer">
      {step === 0 && (
        <div className="layer center">
          <div className="gplate" style={{ padding: '30px 90px', textAlign: 'center' }}>
            <div className="title-s" style={{ color: '#cfc3a0', letterSpacing: '.3em' }}>DE BONDGENOTEN – KERSTEDITIE 2026</div>
            <div className="title-xl goldtext">DE EINDSTAND</div>
          </div>
        </div>
      )}
      {step === 1 && <RankingBoard players={players} />}
      {step === 1 && order[1] && order[0].score === order[1].score && <div className="gplate" style={{ position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', padding: '12px 40px', fontSize: 32, whiteSpace: 'nowrap', zIndex: 6 }}>GELIJKE STAND! <span className="goldtext">DE MEESTE GOEDE ANTWOORDEN</span> GEVEN DE DOORSLAG</div>}
      {step >= 2 && winner && (
        <div className="layer center" style={{ background: `radial-gradient(circle, ${BONDS[winner.bond].color}55, rgba(0,0,0,.85) 70%)` }}>
          <Confetti />
          <motion.div initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="title-s" style={{ letterSpacing: '.3em', color: '#f1e1a8' }}>DE WINNAAR VAN DE KERSTEDITIE 2026</motion.div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 60, marginTop: 40 }}>
            <div style={{ position: 'relative' }}>
            <motion.div initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', delay: 1.8 }}
              style={{ position: 'absolute', top: -84, left: 0, right: 0, textAlign: 'center', fontSize: 90, lineHeight: 1, zIndex: 5 }}>👑</motion.div>
            <motion.div className="gframe" initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: .4 }}
              style={{ width: 400, height: 500, overflow: 'hidden', position: 'relative', padding: 0 }}>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,#3a3a3a,#141414)' }} />
              <img src={BONDS[winner.bond].portrait} style={{ position: 'absolute', left: '50%', top: '4%', width: '94%', transform: 'translateX(-50%)' }} />
            </motion.div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
              <motion.div initial={{ x: 200, opacity: 0, rotate: 4 }} animate={{ x: 0, opacity: 1, rotate: -1.5 }} transition={{ delay: 1, type: 'spring', stiffness: 60, damping: 12 }}>
                <Cheque name={winner.name} />
              </motion.div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.4 }} style={{ display: 'flex', gap: 30, fontSize: 30, color: '#e8dfc2', textShadow: '0 2px 6px #000' }}>
                <span><img src={BONDS[winner.bond].logo} style={{ width: 40, height: 40, borderRadius: 6, verticalAlign: 'middle', marginRight: 8 }} />{winner.score} PUNTEN</span>
                {order.slice(1).map((p, i) => <span key={p.id}>{i + 2}. {p.name.toUpperCase()} – {p.score}</span>)}
              </motion.div>
            </div>
          </div>
          {!gifts.done && gifts.total > 0 && <div className="gplate" style={{ position: 'absolute', bottom: 40, padding: '10px 30px', fontSize: 28 }}>🎁 Nog {gifts.remaining} cadeautje(s) onder de boom</div>}
        </div>
      )}
    </div>
  )
}

function Confetti() {
  const pieces = useMemo(() => Array.from({ length: 140 }, (_, i) => ({
    x: Math.random() * 1920, d: 3 + Math.random() * 4, delay: Math.random() * 3, r: Math.random() * 360,
    c: ['#f6e7b4', '#c9a64e', '#e0401c', '#22b14c', '#0e6fc9', '#ffffff'][i % 6], w: 10 + Math.random() * 14,
  })), [])
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {pieces.map((p, i) => (
        <motion.div key={i} style={{ position: 'absolute', left: p.x, top: -40, width: p.w, height: p.w * .45, background: p.c, borderRadius: 2 }}
          animate={{ y: 1200, rotate: p.r + 720 }} transition={{ duration: p.d, delay: p.delay, repeat: Infinity, ease: 'linear' }} />
      ))}
    </div>
  )
}
