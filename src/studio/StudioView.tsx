import { useEffect, useRef } from 'react'
import { BONDS, BOND_ORDER, asset } from '../lib/bonds'
import type { Ambience, DeskState, LedContent, Shot, Studio } from './scene'

/** De 3D-studio achter het tv-beeld. Lukt 3D niet (of te traag), dan meldt hij dat en neemt het gewone beeld het over. */
export function StudioView({ shot, desks, led, ambience, covered, onArrive, onReady, onFail }: {
  shot: Shot; desks: DeskState[]; led: LedContent; ambience: Ambience; covered: boolean
  onArrive: (kind: string) => void; onReady: () => void; onFail: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const studio = useRef<Studio | null>(null)
  const cur = useRef({ shot, desks, led, ambience, onArrive, onReady, onFail })
  cur.current = { shot, desks, led, ambience, onArrive, onReady, onFail }
  useEffect(() => {
    let off = false, s: Studio | null = null
    const canvas = ref.current!
    const fail = (e?: unknown) => { if (off) return; if (e) console.warn('3D-studio uit:', e); cur.current.onFail() }
    const lost = (e: Event) => { e.preventDefault(); fail('beeldkaart opnieuw gestart') }
    const size = () => s?.resize()
    canvas.addEventListener('webglcontextlost', lost)
    window.addEventListener('resize', size)
    const force = (() => { try { return localStorage.getItem('bg_3d') === 'altijd' } catch { return false } })()
    ;(async () => {
      try {
        const { Studio } = await import('./scene')
        if (off) return
        s = new Studio(canvas, {
          portraits: BOND_ORDER.map(b => BONDS[b].portrait), logos: BOND_ORDER.map(b => BONDS[b].logo),
          brick: asset('bg-brick.jpg'), logo: asset('logo-bondgenoten.jpg'),
        }, force)
        s.onSlow = () => fail('te traag op deze computer')
        s.onArrive = a => cur.current.onArrive(a.kind)
        await s.load()
        if (off) return
        studio.current = s
        s.setDesks(cur.current.desks); s.setLed(cur.current.led); s.setAmbience(cur.current.ambience); s.cut(cur.current.shot)
        cur.current.onReady()
      } catch (e) { fail(e) }
    })()
    return () => { off = true; studio.current = null; canvas.removeEventListener('webglcontextlost', lost); window.removeEventListener('resize', size); s?.dispose() }
  }, [])
  const sk = JSON.stringify(shot), dk = JSON.stringify(desks), lk = JSON.stringify(led), ak = JSON.stringify(ambience)
  useEffect(() => { studio.current?.setAmbience(ambience) }, [ak]) // eslint-disable-line
  useEffect(() => { studio.current?.setLed(led) }, [lk]) // eslint-disable-line
  useEffect(() => { studio.current?.setDesks(desks) }, [dk]) // eslint-disable-line
  useEffect(() => { studio.current?.setShot(shot) }, [sk]) // eslint-disable-line
  // ledwand vult het beeld: 3D even stilzetten, dat scheelt rekenkracht
  useEffect(() => { if (!covered) { studio.current?.setIdle(false); return } const t = setTimeout(() => studio.current?.setIdle(true), 900); return () => clearTimeout(t) }, [covered])
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 0 }} />
}
