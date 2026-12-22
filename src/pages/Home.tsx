import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { asset } from '../lib/bonds'
import { errText, rpc } from '../lib/supabase'
import { DEFAULT_QUESTIONS } from '../content/questions'
import { TEST_QUESTIONS } from '../content/testquestions'
import { DEFAULT_SETTINGS } from '../lib/types'

export interface HostCreds { id: string; code: string; secret: string }
export const loadHost = (): HostCreds | null => { try { return JSON.parse(localStorage.getItem('bg_host') || 'null') } catch { return null } }
export const saveHost = (c: HostCreds | null) => { try { c ? localStorage.setItem('bg_host', JSON.stringify(c)) : localStorage.removeItem('bg_host') } catch { /* */ } }

export default function Home() {
  const nav = useNavigate()
  const existing = loadHost()
  const [code, setCode] = useState('')
  const [rcode, setRcode] = useState(existing?.code || '')
  const [rsecret, setRsecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function create(test = false) {
    if (existing && !confirm(`Er is al een spelsessie (${existing.code}) op deze laptop. Een nieuwe sessie starten?`)) return
    setBusy(true); setErr(null)
    try {
      const g = await rpc<{ id: string; code: string; secret: string }>('bg_create_game', { p_title: test ? 'TESTSESSIE' : null, p_settings: { ...DEFAULT_SETTINGS, test } })
      await rpc('bg_host_import_questions', { p_game: g.id, p_secret: g.secret, p_items: test ? TEST_QUESTIONS : DEFAULT_QUESTIONS, p_replace: true })
      saveHost(g)
      nav('/host')
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  async function restore() {
    setBusy(true); setErr(null)
    try {
      const id = await rpc<string>('bg_host_login', { p_code: rcode, p_secret: rsecret })
      saveHost({ id, code: rcode.toUpperCase().trim(), secret: rsecret.trim() })
      nav('/host')
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }

  return (
    <div className="home">
      <div className="card gframe">
        <img className="logo" src={asset('logo-bondgenoten.jpg')} alt="De Bondgenoten" />
        <div style={{ textAlign: 'center' }}>
          <div className="title-s goldtext" style={{ fontSize: 30 }}>KERSTEDITIE 2026</div>
          <div className="muted upper">The Christmas Games</div>
        </div>
        {err && <div className="err">{err}</div>}

        <div className="ph-card" style={{ display: 'grid', gap: 10 }}>
          <b className="upper">Meespelen</b>
          <input className="ph-input" placeholder="SPELCODE" value={code} maxLength={6}
            onChange={e => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: '.3em', textAlign: 'center' }} />
          <button className="ph-btn ph-gold" disabled={code.length < 6} onClick={() => nav('/play/' + code)}>Meedoen</button>
        </div>

        <div className="ph-card" style={{ display: 'grid', gap: 10 }}>
          <b className="upper">Quizmaster</b>
          {existing && <button className="ph-btn ph-gold" onClick={() => nav('/host')}>Verder met sessie {existing.code}</button>}
          <button className="ph-btn ph-ghost" disabled={busy} onClick={() => create()}>{busy ? 'Bezig…' : 'Nieuwe spelsessie starten'}</button>
          <button className="ph-btn ph-ghost" disabled={busy} onClick={() => create(true)}>🧪 Testsessie (andere vragen)</button>
          <details>
            <summary className="muted small" style={{ cursor: 'pointer' }}>Sessie herstellen op een ander apparaat</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              <input className="ph-input" placeholder="Spelcode" value={rcode} onChange={e => setRcode(e.target.value.toUpperCase())} />
              <input className="ph-input" placeholder="Herstelcode (staat bij Instellingen)" value={rsecret} onChange={e => setRsecret(e.target.value)} />
              <button className="ph-btn ph-ghost" disabled={busy || !rcode || !rsecret} onClick={restore}>Herstellen</button>
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}
