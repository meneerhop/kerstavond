import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { BONDS, positionOf, ranked } from '../lib/bonds'
import type { Player } from '../lib/types'
import { asset } from '../lib/bonds'

/** 1920×1080 podium dat altijd passend op het scherm wordt geschaald. */
export function Stage({ children, dark, className = '' }: { children: ReactNode; dark?: boolean; className?: string }) {
  const [s, setS] = useState(1)
  useLayoutEffect(() => {
    const f = () => setS(Math.min(window.innerWidth / 1920, window.innerHeight / 1080))
    f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f)
  }, [])
  return (
    <div className="tv-root">
      <div className={'stage' + (dark ? ' dark' : '') + className} style={{ transform: `scale(${s}) translate(-50%, -50%)` }}>{children}</div>
    </div>
  )
}

/** Rustige sneeuwval voor de kerstsfeer. */
export function Snow({ n = 70 }: { n?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d')!
    const flakes = Array.from({ length: n }, () => ({ x: Math.random() * 1920, y: Math.random() * 1080, r: 1 + Math.random() * 3.2, v: 0.4 + Math.random() * 1.1, w: Math.random() * 6.28 }))
    let raf = 0
    const draw = () => {
      g.clearRect(0, 0, 1920, 1080)
      for (const f of flakes) {
        f.y += f.v; f.w += 0.01; f.x += Math.sin(f.w) * 0.4
        if (f.y > 1090) { f.y = -10; f.x = Math.random() * 1920 }
        g.beginPath(); g.fillStyle = `rgba(255,255,255,${0.35 + f.r / 8})`; g.arc(f.x, f.y, f.r, 0, 6.29); g.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    draw(); return () => cancelAnimationFrame(raf)
  }, [n])
  return <canvas ref={ref} className="snow" width={1920} height={1080} />
}

export function Countdown({ endsAt, duration, now, onTick, fast }: { endsAt?: string | null; duration?: number; now: number; fast?: { at: string; left: number } | null; onTick?: (s: number) => void }) {
  let ms = endsAt ? Math.max(0, new Date(endsAt).getTime() - now) : 0
  if (endsAt && fast) { // versneld aflopen: speel de resterende tijd af in de korte tijd tot endsAt
    const span = Math.max(1, new Date(endsAt).getTime() - new Date(fast.at).getTime())
    ms = Math.min(1, ms / span) * fast.left * 1000
  }
  const left = Math.ceil(ms / 1000)
  const last = useRef(left)
  useEffect(() => { if (left !== last.current) { last.current = left; onTick?.(left) } }, [left, onTick])
  if (!endsAt) return null
  const total = Math.max(1, duration || 20)
  const frac = Math.min(1, ms / (total * 1000))
  const C = 2 * Math.PI * 70
  return (
    <div className={'timer' + (left <= 5 ? ' low' : '')}>
      <svg viewBox="0 0 170 170">
        <circle cx="85" cy="85" r="70" stroke="rgba(0,0,0,.75)" strokeWidth="22" fill="rgba(0,0,0,.7)" />
        <circle cx="85" cy="85" r="70" stroke="url(#gg)" strokeWidth="14" fill="none" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} strokeLinecap="round" />
        <defs><linearGradient id="gg"><stop offset="0" stopColor="#f6e7b4" /><stop offset="1" stopColor="#a98c4a" /></linearGradient></defs>
      </svg>
      <div className="num">{left}</div>
    </div>
  )
}

/** Het gepersonaliseerde rankingbord – opgebouwd uit de originele elementen. */
export function RankingBoard({ players, deltas, title = true }: { players: Player[]; deltas?: Record<string, number>; title?: boolean }) {
  const order = ranked(players)
  const prev = useRef<string[]>([])
  const [risers, setRisers] = useState<string[]>([])
  const key = order.map(p => p.id).join(',')
  useEffect(() => {
    const was = prev.current
    if (was.length) setRisers(order.filter((p, i) => was.indexOf(p.id) > i).map(p => p.id))
    prev.current = order.map(p => p.id)
    const t = setTimeout(() => setRisers([]), 2600)
    return () => clearTimeout(t)
  }, [key])
  return (
    <>
      {title && <img className="rank-plate" src={asset('plate.png')} alt="RANKING" />}
      <div className="rank-row">
        {order.map(p => {
          const b = BONDS[p.bond]
          const pos = positionOf(players, p)
          const d = deltas?.[p.id]
          return (
            <motion.div key={p.id} layout transition={{ type: 'spring', stiffness: 70, damping: 14 }}
              className={'gframe rcard' + (pos === 1 && p.score > 0 ? ' first' : '')}>
              <div className="rbadge">{pos}</div>
              {pos === 1 && p.score > 0 && <div className="crown pop">👑</div>}
              {risers.includes(p.id) && <div className="delta pos pop" style={{ top: 'auto', bottom: 270 }}>▲</div>}
              {d != null && d !== 0 && <div className={'delta pop ' + (d > 0 ? 'pos' : 'neg')}>{d > 0 ? '+' : ''}{d}</div>}
              <div className="photo"><img src={b.portrait} alt="" /></div>
              <div className="name">{p.name}</div>
              <div className="scorebar"><AnimatedNumber value={p.score} className="pts" /></div>
              <div className="bondrow"><img src={b.logo} alt="" /><span>{b.bond}</span></div>
            </motion.div>
          )
        })}
      </div>
    </>
  )
}

export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const [v, setV] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value
    if (a === b) return
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900)
      const e = 1 - Math.pow(1 - k, 3)
      setV(Math.round(a + (b - a) * e))
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b
    }
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); from.current = b }
  }, [value])
  return <span className={className}>{v}</span>
}

export function Toasts({ items }: { items: { id: number; node: ReactNode }[] }) {
  return (
    <div className="toasts">
      <AnimatePresence>
        {items.map(t => (
          <motion.div key={t.id} className="gplate toast" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            {t.node}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function useCssAssets() {
  useMemo(() => {
    // absolute URL's: relatieve paden in CSS-variabelen worden anders t.o.v. het stylesheet opgelost
    const r = document.documentElement.style
    const abs = (f: string) => `url("${new URL(asset(f), location.href).href}")`
    r.setProperty('--frame-img', abs('empty-frame.png'))
    r.setProperty('--plate-img', abs('plate.png'))
    r.setProperty('--brick', abs('bg-brick.jpg'))
  }, [])
}
