// Alle geluidseffecten worden live gesynthetiseerd (geen externe bestanden nodig).
let ctx: AudioContext | null = null
let enabled = true
let master: GainNode | null = null

export function setSoundEnabled(v: boolean) { enabled = v }
export function unlockAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
}
export const audioReady = () => !!ctx && ctx.state === 'running'

/** Geluidsbestand (stem, leader, muziek) via dezelfde geluidsmotor als de effecten. Die is met de klik op
 *  'Start tv-scherm' ontgrendeld, dus de browser kan het afspelen niet meer tegenhouden. */
const buffers = new Map<string, Promise<AudioBuffer>>()
function load(url: string) {
  let p = buffers.get(url)
  if (!p) {
    p = fetch(url).then(r => { if (!r.ok) throw new Error('geluid ' + r.status); return r.arrayBuffer() }).then(b => ctx!.decodeAudioData(b))
    buffers.set(url, p); p.catch(() => buffers.delete(url))
    if (buffers.size > 12) buffers.delete(buffers.keys().next().value!)   // geheugen beperkt houden
  }
  return p
}
export class Clip {
  private src: AudioBufferSourceNode | null = null
  private el: HTMLAudioElement | null = null
  private run = 0; private from = 0; private at = 0
  constructor(private url: string, private onFail?: () => void) { if (ctx) load(url).catch(() => {}) }
  /** Waar zijn we (seconden)? */
  get time() { return this.src && ctx ? ctx.currentTime - this.at + this.from : this.el ? this.el.currentTime : this.from }
  async play(from = this.time) {
    const run = ++this.run; this.halt(); this.from = from
    const asked = performance.now()
    try {
      unlockAudio(); const b = await load(this.url)
      if (run !== this.run) return
      const s = ctx!.createBufferSource(); s.buffer = b; s.connect(ctx!.destination)
      const late = (performance.now() - asked) / 1000; if (from > 0) this.from = from + late   // laden kostte tijd: inhalen
      if (this.from >= b.duration) return
      this.at = ctx!.currentTime; s.start(0, this.from); this.src = s
      const log = (window as any).__v as unknown[] | undefined, naam = (this.url.split('#')[1] || this.url).split('/').slice(-2).join('/')   // alleen voor de testtools
      log?.push([Date.now(), naam])
      s.onended = () => { if (this.src === s) { this.src = null; log?.push([Date.now(), 'KLAAR ' + naam]) } }
    } catch {
      if (run !== this.run) return
      const a = this.el = new Audio(this.url); a.currentTime = from   // bijv. een muzieklink van een andere site
      a.play().catch(() => { if (run === this.run) this.onFail?.() })
    }
  }
  private halt() { const s = this.src; this.src = null; try { s?.stop() } catch { /* al klaar */ } this.el?.pause(); this.el = null }
  pause() { const t = this.time; this.run++; this.halt(); this.from = t }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, slideTo?: number) {
  if (!ctx || !master) return
  const t = ctx.currentTime + start
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05)
}
function noise(start: number, dur: number, vol = 0.25, from = 400, to = 4000) {
  if (!ctx || !master) return
  const t = ctx.currentTime + start
  const len = Math.floor(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource(); src.buffer = buf
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur)
}
const boom = (s = 0, v = 0.6) => { tone(90, s, 0.9, 'sine', v, 35); noise(s, 0.35, 0.15, 200, 80) }

export type Sfx = 'whoosh' | 'hit' | 'tick' | 'tickHigh' | 'correct' | 'wrong' | 'leader' | 'gift' | 'reveal'
  | 'roundIntro' | 'finale' | 'buzz' | 'lock' | 'card' | 'winner' | 'join'

export function sfx(name: Sfx) {
  if (!enabled || !ctx) return
  switch (name) {
    case 'whoosh': noise(0, 0.6, 0.3, 300, 6000); break
    case 'hit': boom(0, 0.7); tone(55, 0, 1.2, 'triangle', 0.25); break
    case 'tick': tone(1200, 0, 0.05, 'square', 0.08); break
    case 'tickHigh': tone(1760, 0, 0.08, 'square', 0.12); break
    case 'lock': tone(660, 0, 0.08, 'triangle', 0.2); tone(990, 0.07, 0.12, 'triangle', 0.2); break
    case 'join': [523, 784].forEach((f, i) => tone(f, i * 0.09, 0.25, 'triangle', 0.22)); break
    case 'correct': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.35, 'triangle', 0.25)); break
    case 'wrong': tone(180, 0, 0.5, 'sawtooth', 0.18, 110); tone(120, 0.05, 0.5, 'square', 0.08, 90); break
    case 'buzz': tone(880, 0, 0.12, 'square', 0.2); tone(1320, 0.1, 0.25, 'square', 0.18); break
    case 'reveal': boom(0, 0.5); noise(0, 0.5, 0.2, 2000, 300); [392, 523, 659].forEach((f, i) => tone(f, 0.05 + i * 0.03, 0.8, 'triangle', 0.14)); break
    case 'leader':
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'sawtooth', 0.12))
      tone(1047, 0.75, 0.9, 'triangle', 0.25); break
    case 'gift':
      [1568, 2093, 2637, 3136, 2637, 3136].forEach((f, i) => tone(f, i * 0.09, 0.6, 'sine', 0.13))
      noise(0, 0.8, 0.05, 6000, 9000); break
    case 'card': noise(0, 0.25, 0.25, 800, 5000); tone(440, 0.15, 0.4, 'sawtooth', 0.12, 880); break
    case 'roundIntro': noise(0, 0.9, 0.3, 200, 5000); boom(0.85, 0.8); tone(110, 0.85, 1.6, 'sawtooth', 0.1, 108); break
    case 'finale':
      boom(0, 0.8); boom(0.6, 0.8); boom(1.2, 0.9)
      ;[220, 277, 330, 440].forEach((f, i) => tone(f, 1.6 + i * 0.05, 2.2, 'sawtooth', 0.08)); break
    case 'winner':
      ;[523, 523, 523, 698, 880, 784, 698, 1047].forEach((f, i) => tone(f, i * 0.16, 0.35, 'triangle', 0.25))
      boom(1.3, 0.8); break
  }
}
