// De studio in 3D: ledwand op de linkerwand, deuren en trappen achterin, vier desks in een rij langs rechts.
// De spelers kijken naar de ledwand; de camera zwenkt met het spel mee tussen desks en scherm.
import * as THREE from 'three'
import { makeDogs, moveDogs, type Dog } from './dogs'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

export type Shot = { kind: 'wide' | 'fly' | 'desks' | 'screen' | 'tree' } | { kind: 'hero'; desk: number }
const WHITEGOLD = [new THREE.Color('#a89c88'), new THREE.Color('#ffb52e')]
export interface DeskState { text: string; sub?: string; color?: string; strip?: string; blink?: boolean; out?: boolean; mood?: 'win' | 'sad' | null }
export type LedContent = { type: 'logo' } | { type: 'round'; small: string; big: string } | { type: 'brick' } | { type: 'panel'; small?: string; big?: string }
/** Sfeer van het licht. accent = bondkleur (buzzer), spot = desk van de winnaar. */
export interface Ambience { mode: 'normal' | 'finale' | 'tense' | 'winner'; accent?: string; spot?: number }
export interface StudioAssets { portraits: string[]; logos: string[]; brick: string; logo: string }

const FOV = 36
const LED = { c: new THREE.Vector3(-6.4, 2.72, -1.0), yaw: Math.PI / 2, w: 7.6, h: 7.6 * 9 / 16 }
// vanaf de ledwand gezien van links naar rechts: Vossen, Gieren, Slangen, Haaien
const DESKS = [{ x: 4.6, z: -3.0 }, { x: 4.6, z: -1.35 }, { x: 4.6, z: .35 }, { x: 4.6, z: 2.0 }].map(d => ({ ...d, yaw: Math.atan2(-9 - d.x, -.5 - d.z) }))
const DESK_H = 1.0   // meter
/**
 * Lengte in beeld (meter): John, Diana, Dieuwertje, Mitchell. Echt zijn ze 1,83 / 1,68 / 1,76 / 1,81, maar achter
 * een desk oogt dat verschil veel groter; daarom liggen ze hier dichter bij elkaar, in dezelfde volgorde.
 * kruin/kin: hoogte in de foto (0 = bovenkant, 1 = onderkant). Bij een nieuwe foto opnieuw opmeten.
 */
const PEOPLE = [
  { h: 1.80, kruin: .015, kin: .36, hoofd: .246 }, { h: 1.73, kruin: .05, kin: .416, hoofd: .256 },
  { h: 1.765, kruin: .04, kin: .383, hoofd: .262 }, { h: 1.79, kruin: .023, kin: .351, hoofd: .243 },
]
const CHAMPAGNE = '#b7ab8c'

// ---------------------------------------------------------------- texturen
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}
let seed = 7
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** Visgraatvloer in warm eiken; de tegel sluit aan alle kanten naadloos aan. */
const herringbone = () => {
  const t = canvasTex(2048, 2048, g => {
    const W = 128, K = 4, S = 2048
    const plank = (x: number, y: number, vert: boolean) => {
      const h = 26 + rnd() * 7, sat = 34 + rnd() * 12, l = 27 + rnd() * 10, grain = Array.from({ length: 16 }, () => [rnd(), 1 + rnd() * 3, rnd() > .5 ? 1 : 0, .04 + rnd() * .09])
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        g.save(); g.translate(x + dx, y + dy); if (vert) { g.translate(W, 0); g.rotate(Math.PI / 2) }
        g.fillStyle = `hsl(${h} ${sat}% ${l}%)`; g.fillRect(0, 0, W * K, W)
        for (const [p, w, d, o] of grain) { g.fillStyle = d ? `rgba(25,12,4,${o})` : `rgba(255,205,150,${o})`; g.fillRect(0, p * W, W * K, w) }
        g.strokeStyle = 'rgba(14,7,2,.85)'; g.lineWidth = 3; g.strokeRect(0, 0, W * K, W); g.restore()
      }
    }
    for (let n = 0; n < 16; n++) for (let m = 0; m < 2; m++) { plank(((n + m * 2 * K) % 16) * W, n * W, false); plank(((n + 2 * K - 1 + m * 2 * K) % 16) * W, n * W, true) }
  }, [15, 11.5])
  t.rotation = Math.PI / 4
  return t
}

/** Stralenkrans van de wandlampen. */
const sunburst = () => canvasTex(512, 512, g => {
  g.translate(256, 256)
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2, r = 150 + rnd() * 100
    const gr = g.createLinearGradient(0, 0, Math.cos(a) * r, Math.sin(a) * r)
    gr.addColorStop(0, 'rgba(255,190,90,.85)'); gr.addColorStop(1, 'rgba(255,160,60,0)')
    g.strokeStyle = gr; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke()
  }
  const c = g.createRadialGradient(0, 0, 0, 0, 0, 240); c.addColorStop(0, 'rgba(255,200,110,.9)'); c.addColorStop(.3, 'rgba(255,170,70,.35)'); c.addColorStop(1, 'rgba(255,150,50,0)')
  g.fillStyle = c; g.fillRect(-256, -256, 512, 512)
})
const softDot = () => canvasTex(128, 128, g => {
  const c = g.createRadialGradient(64, 64, 0, 64, 64, 64); c.addColorStop(0, 'rgba(255,255,255,1)'); c.addColorStop(.25, 'rgba(255,255,255,.45)'); c.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = c; g.fillRect(0, 0, 128, 128)
})
const FONT = 'Barlow, "Helvetica Neue", Arial, sans-serif'

export class Studio {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(FOV, 16 / 9, .1, 80)
  private composer?: EffectComposer
  private bloom?: UnrealBloomPass
  private raf = 0
  private t0 = performance.now()
  private last = 0
  private disposed = false
  private ledCanvas = document.createElement('canvas')
  private ledTex: THREE.CanvasTexture
  private ledContent: LedContent = { type: 'logo' }
  private img: Record<string, HTMLImageElement> = {}
  private desks: { state: DeskState; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; strip: THREE.MeshBasicMaterial; person: THREE.Group; mat: THREE.MeshStandardMaterial; top: THREE.MeshStandardMaterial; moodAt: number }[] = []
  private mirror?: THREE.Group
  private twinkle: THREE.Points[] = []
  private amb: Ambience = { mode: 'normal' }
  private lights: { l: THREE.Light; base: number; role: 'key' | 'warm' | 'cool' }[] = []
  private accent!: THREE.PointLight; private spot!: THREE.SpotLight
  private bars = new THREE.MeshBasicMaterial({ color: '#ffffff' }); private barCol = new THREE.Color('#d6e0ff'); private barK = 1.7
  private flashAt = -1e9
  private confetti!: THREE.InstancedMesh; private conf: { x: number; y: number; z: number; v: number; r: number; w: number }[] = []
  private dogs: Dog[] = []; private soft: THREE.Texture[] = []; private treeSun!: THREE.SpotLight
  private shot: Shot = { kind: 'wide' }
  private move = { from: new THREE.Vector3(), fromT: new THREE.Vector3(), fromF: FOV, at: 0, dur: 0, arrived: true }
  private pos = new THREE.Vector3(); private tgt = new THREE.Vector3(); private fov = FOV
  private level = 3; private drawn = 0; private keyL!: THREE.SpotLight
  private frames: number[] = []
  private idle = false    // ledwand beeldvullend en afgedekt: niet tekenen
  onArrive?: (s: Shot) => void
  onSlow?: () => void

  constructor(private canvas: HTMLCanvasElement, private a: StudioAssets, private force: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    const r = this.renderer
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
    this.ledCanvas.width = 1280; this.ledCanvas.height = 720
    this.ledTex = new THREE.CanvasTexture(this.ledCanvas); this.ledTex.colorSpace = THREE.SRGBColorSpace; this.ledTex.anisotropy = 8
  }

  async load() {
    const im = (k: string, u: string) => new Promise<void>(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = i.onerror = () => { this.img[k] = i; ok() }; i.src = u })
    await Promise.all([im('brick', this.a.brick), im('logo', this.a.logo), ...this.a.logos.map((u, i) => im('l' + i, u)), ...this.a.portraits.map((u, i) => im('p' + i, u)),
      document.fonts?.load(`700 40px Barlow`).catch(() => {})])
    if (this.disposed) return
    this.build(); this.drawLed()
    const w = this.goal({ kind: 'wide' }); this.pos.copy(w.p); this.tgt.copy(w.t); this.fov = w.f
    this.resize()
    await this.renderer.compileAsync(this.scene, this.cam).catch(() => {})
    if (this.disposed) return
    this.last = performance.now(); this.t0 = this.last
    this.loop()
  }

  // -------------------------------------------------------------- decor
  private build() {
    const s = this.scene
    s.background = new THREE.Color('#050506'); s.fog = new THREE.Fog('#070708', 16, 34)
    const pm = new THREE.PMREMGenerator(this.renderer); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .2; pm.dispose()

    const std = (color: string, rough = .8, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })
    const glow = (color: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) })
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, p: THREE.Object3D = s) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o }
    const black = std('#121213', .55, .4), beige = std('#a39479', .95), dark = std('#1c1d21', .9)

    // vloer, met daaronder een spiegelbeeld voor de glans
    const floor = add(new THREE.PlaneGeometry(34, 26), new THREE.MeshStandardMaterial({ map: herringbone(), roughness: .42, metalness: .05, transparent: true, opacity: .9 }), 1, 0, 1)
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
    const set = new THREE.Group(); s.add(set)          // alles wat in de vloer spiegelt

    // wanden en plafond
    add(new THREE.PlaneGeometry(14.6, 8), beige, 0, 4, -7.4).receiveShadow = true
    const side = add(new THREE.PlaneGeometry(26, 8), dark, 7.3, 4, 3); side.rotation.y = -Math.PI / 2
    const sideL = add(new THREE.PlaneGeometry(26, 8), dark, -7.2, 4, 3); sideL.rotation.y = Math.PI / 2
    const roof = add(new THREE.PlaneGeometry(34, 26), std('#0c0c0d', 1), 1, 7.2, 1); roof.rotation.x = Math.PI / 2
    for (const x of [-5.4, -2.2, 1.0, 4.2]) {
      const b = add(new THREE.BoxGeometry(.22, .3, 22), black, x, 6.95, 0); b.castShadow = false
      for (const o of [-.35, .35]) add(new THREE.BoxGeometry(.05, .05, 4.6), glow('#eef2ff', 1.7), x + o, 6.7, -2.4 + (x > 0 ? 1.2 : 0))
    }

    // ledwand in een antraciet blok
    const led = new THREE.Group(); led.position.copy(LED.c); led.rotation.y = LED.yaw; set.add(led)
    const slab = add(new RoundedBoxGeometry(LED.w + 1.1, 6.7, .5, 2, .03), std('#25272c', .85), 0, .63, -.31, led); slab.castShadow = true
    add(new THREE.BoxGeometry(LED.w + .16, LED.h + .16, .1), std('#0a0a0b', .4, .5), 0, 0, -.052, led)
    const scr = add(new THREE.PlaneGeometry(LED.w, LED.h), new THREE.MeshBasicMaterial({ map: this.ledTex, toneMapped: false }), 0, 0, .004, led); scr.name = 'led'

    // trap, bordes en deuren met de bondlogo's
    const plat = add(new THREE.BoxGeometry(4.3, .2, 1.5), black, -.5, 2.95, -6.6); plat.castShadow = true
    for (const x of [-2.6, 1.6]) add(new THREE.BoxGeometry(.12, 2.9, .12), black, x, 1.45, -5.95)
    const N = 15, tilt = Math.atan2(.197, .235)
    const bar = (x1: number, y1: number, x2: number, y2: number, z: number, th = .035) => { const o = add(new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1), th, th), black, (x1 + x2) / 2, (y1 + y2) / 2, z); o.rotation.z = Math.atan2(y2 - y1, x2 - x1) }
    for (const [x0, k] of [[1.65, 1], [-2.65, -1]]) {
      for (let i = 0; i < N; i++) add(new THREE.BoxGeometry(.3, .05, 1.05), black, x0 + k * (.12 + i * .235), 2.85 - i * .197, -6.6).castShadow = true
      for (const z of [-6.08, -7.12]) { const st = add(new THREE.BoxGeometry(4.75, .26, .07), black, x0 + k * 1.84, 1.42, z); st.rotation.z = -k * tilt }
      for (let n = 1; n <= 5; n++) bar(x0, 3.05 + n * .2, x0 + k * 3.5, .12 + n * .2, -6.05, n === 5 ? .06 : .015)
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(.045, 1, .045), black, x0 + k * (.9 + i * .85), 2.79 - i * .713, -6.05)
    }
    for (let n = 1; n <= 5; n++) bar(-2.65, 3.05 + n * .2, 1.65, 3.05 + n * .2, -5.9, n === 5 ? .06 : .015)
    for (const x of [-2.65, -1.22, .22, 1.65]) add(new THREE.BoxGeometry(.045, 1, .045), black, x, 3.55, -5.9)
    const doorM = std('#b9b0a0', .7), trim = std('#1a1a1b', .6)
    const door = (x: number, y: number, li: number) => {
      add(new THREE.BoxGeometry(1.14, 2.3, .06), trim, x, y + 1.13, -7.36)
      add(new THREE.BoxGeometry(1.0, 2.2, .1), doorM, x, y + 1.1, -7.34)
      add(new THREE.BoxGeometry(.56, .56, .04), trim, x, y + 1.6, -7.27)
      const t = new THREE.Texture(this.img['l' + li]); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true
      add(new THREE.PlaneGeometry(.5, .5), new THREE.MeshStandardMaterial({ map: t, roughness: .6, emissiveMap: t, emissive: '#fff', emissiveIntensity: .25 }), x, y + 1.6, -7.245)
      add(new THREE.SphereGeometry(.035, 12, 8), trim, x - .4, y + 1.02, -7.25)
    }
    door(-1.45, 0, 1); door(.45, 0, 0); door(-1.45, 3.05, 3); door(.45, 3.05, 2)

    // wandlampen met stralenkrans
    const burst = new THREE.MeshBasicMaterial({ map: sunburst(), transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })
    for (const [x, y] of [[3.0, 4.6], [4.4, 3.7], [-4.0, 4.6], [-5.4, 3.7], [2.35, 1.5], [-3.35, 1.5]]) {
      add(new THREE.PlaneGeometry(2.7, 2.7), burst, x, y, -7.36)
      const d = add(new THREE.CylinderGeometry(.17, .17, .06, 28), std('#c08a3c', .3, .9), x, y, -7.28); d.rotation.x = Math.PI / 2
      add(new THREE.TorusGeometry(.17, .02, 8, 32), glow('#ffcf80', 2), x, y, -7.24)
    }

    // lichtgordijn achter de desks
    const wall = new THREE.Group(); wall.position.set(6.7, 0, 0); wall.rotation.y = -Math.PI / 2; set.add(wall)
    add(new THREE.PlaneGeometry(12.4, 7.2), std('#08090d', .9), .8, 3.6, 0, wall)
    const pts: number[] = [], cols: number[] = []
    for (let i = 0; i < 34; i++) { const x = -5.2 + i * .36 + (rnd() - .5) * .12, st = .07 + rnd() * .06; for (let y = .15; y < 7; y += st) { pts.push(x, y, .1 + (rnd() - .5) * .1); const c = new THREE.Color(i % 4 === 1 ? '#8fa0ff' : '#dfe6ff').multiplyScalar(.35 + rnd() * .65); cols.push(c.r, c.g, c.b) } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
    const dot = softDot()
    wall.add(new THREE.Points(lg, new THREE.PointsMaterial({ size: .085, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))
    for (const x of [-4.4, -1.35, 1.5, 4.6]) add(new THREE.BoxGeometry(.045, 6.6, .03), this.bars, x, 3.5, .12, wall)
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(1.1, .035, .04), this.bars, -4.4 + i * 1.8, .06, .2, wall)

    // hanglampen van amberkleurig glas
    const glass = new THREE.MeshPhysicalMaterial({ color: '#b5650f', roughness: .05, metalness: .35, transparent: true, opacity: .58, emissive: '#9a4c04', emissiveIntensity: .3, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
    const lampG = new THREE.SphereGeometry(.25, 32, 22)
    { const p = lampG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); const f = (1 - y * .9) * (1 + .07 * Math.sin(a * 3 + y * 9)); p.setXYZ(i, p.getX(i) * f, y * 1.4, p.getZ(i) * f) } lampG.computeVertexNormals() }
    const bulb = glow('#ffd28a', 3.2), halo = new THREE.SpriteMaterial({ map: dot, color: '#ff9d2e', transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false })
    for (let i = 0; i < 15; i++) {
      const x = -1.7 + (i % 5) * .85 + (rnd() - .5) * .5, z = -4.2 + Math.floor(i / 5) * .9 + (rnd() - .5) * .5, y = 4.75 + rnd() * .9
      const l = new THREE.Group(); l.position.set(x, y, z); set.add(l)
      add(lampG, glass, 0, 0, 0, l); add(new THREE.CapsuleGeometry(.03, .11, 4, 8), bulb, 0, .02, 0, l)
      add(new THREE.CylinderGeometry(.05, .05, .14, 12), black, 0, .36, 0, l); add(new THREE.CylinderGeometry(.006, .006, 7.2 - y - .4, 4), black, 0, .4 + (7.2 - y - .4) / 2, 0, l)
      const h = new THREE.Sprite(halo); h.scale.setScalar(.85); l.add(h)
    }

    // planten
    const leaf = new THREE.PlaneGeometry(.3, 1.0, 4, 10)
    { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + .5; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, v * .92 + .06)) * 1.15); p.setZ(i, -.6 * v * v * v + Math.abs(p.getX(i)) * .4); p.setY(i, v - .22 * v * v * v) } leaf.computeVertexNormals() }
    const green = std('#1f5a2c', .55, 0, { side: THREE.DoubleSide }), gold = std('#c79a45', .28, .95)
    const plant = (x: number, z: number, k: number) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k); s.add(g)
      add(new THREE.CylinderGeometry(.26, .2, .45, 28), gold, 0, .23, 0, g).castShadow = true
      for (let i = 0; i < 13; i++) { const l = add(leaf, green, 0, .45, 0, g); l.rotation.set(0, i * 2.4, 0); l.rotateX(-.15 - (i % 4) * .22); l.scale.set(.75 + rnd() * .3, .8 + rnd() * .6, 1) } }
    plant(1.55, -5.5, .95); plant(-2.55, -5.5, .95); plant(6.0, 4.3, 1.25); plant(5.9, -2.4, .8)

    this.tree(set, -4.7, -5.0, 1, dot, add, glow, std); this.tree(set, 5.75, -5.2, .82, dot, add, glow, std)

    // desks met spelers
    DESKS.forEach((d, i) => this.desk(set, d, i, add, glow, std))

    // licht
    const hemi = new THREE.HemisphereLight('#ffd9b0', '#2a1c12', .32); s.add(hemi)
    const key = new THREE.SpotLight('#ffe6c8', 105, 22, .72, .6, 1.7); key.position.set(-1.6, 6.7, .6); key.target.position.set(4.6, .8, -.5); s.add(key, key.target)
    this.keyL = key; key.castShadow = true; key.shadow.autoUpdate = false; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0006; key.shadow.normalBias = .03; key.shadow.camera.near = 3; key.shadow.camera.far = 16
    const back = new THREE.SpotLight('#9fb4ff', 90, 14, .8, .8, 1.6); back.position.set(6.3, 6.6, -.5); back.target.position.set(4.2, 1, -.5); s.add(back, back.target)
    const warm = new THREE.PointLight('#ff9b3d', 13, 9, 1.7); warm.position.set(0, 3.9, -3.4); s.add(warm)
    const wallL = new THREE.PointLight('#ffb25c', 9, 9, 1.6); wallL.position.set(-.4, 3.4, -5.2); s.add(wallL)
    const wall2 = new THREE.PointLight('#ffb25c', 8, 8, 1.6); wall2.position.set(4.2, 3.2, -5.6); s.add(wall2)
    const ledL = new THREE.PointLight('#dfe6f2', 9, 9, 1.6); ledL.position.copy(LED.c).add(new THREE.Vector3(Math.sin(LED.yaw), 0, Math.cos(LED.yaw)).multiplyScalar(1.8)); s.add(ledL)

    const role = (l: THREE.Light, r: 'key' | 'warm' | 'cool') => this.lights.push({ l, base: l.intensity, role: r })
    role(hemi, 'key'); role(key, 'key'); role(back, 'cool'); role(warm, 'warm'); role(wallL, 'warm'); role(wall2, 'warm'); role(ledL, 'cool')
    // extra lampen staan er altijd (sterkte 0), zodat de beeldkaart halverwege niets hoeft om te bouwen
    this.accent = new THREE.PointLight('#ffffff', 0, 12, 1.4); this.accent.position.set(2.6, 2.6, -.5); s.add(this.accent)
    this.spot = new THREE.SpotLight('#ffca70', 0, 12, .2, .55, 1.4); this.spot.position.set(2.2, 6.6, -.5); s.add(this.spot, this.spot.target)
    const boom = new THREE.PointLight('#ffc27a', 7, 5, 1.6); boom.position.set(-3.0, 2.3, -2.6); s.add(boom)
    // eigen lamp voor de kerstboomhoek, met echte schaduw van boom, cadeaus en honden
    const sun = this.treeSun = new THREE.SpotLight('#ffe0b4', 88, 12, .55, .7, 1.7); sun.position.set(-5.3, 4.7, -1.1); sun.target.position.set(-3.5, .3, -4.0); sun.castShadow = true
    sun.shadow.mapSize.set(1536, 1536); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; sun.shadow.camera.near = 1.5; sun.shadow.camera.far = 9; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; s.add(sun, sun.target); role(sun, 'warm')
    this.placeDogs(set)
    for (const d of this.dogs) { d.root.updateWorldMatrix(true, false); const v = new THREE.Vector3(0, 0, -.02).applyMatrix4(d.root.matrixWorld), k = d.root.scale.x; this.contact(v.x, v.z, 1.0 * k, 1.1 * k, .32 + d.root.rotation.y) }
    for (const [x, z, w, ry] of [[1.0, .9, .46, .4], [-.45, 1.45, .4, -.3], [.35, 1.5, .34, .15], [1.4, .35, .38, -.2], [-1.2, 1.0, .42, .6]]) this.contact(-4.7 + x, -5 + z, w * 1.62, w * 1.62, ry, .9)
    this.contact(-4.7, -5, 2.6, 2.61, 0, .55)
    // confetti voor de winnaar
    const N2 = 420; this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(.055, .085), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N2)
    this.confetti.visible = false; this.confetti.frustumCulled = false; s.add(this.confetti)
    const cc = ['#e6c46a', '#f7ecc8', '#e0401c', '#ffffff', '#22b14c', '#0e6fc9'].map(c => new THREE.Color(c))
    for (let k = 0; k < N2; k++) { this.conf.push({ x: (rnd() - .5) * 1.7, y: rnd() * 5.5, z: (rnd() - .5) * 4.5, v: .5 + rnd() * .7, r: rnd() * 6.3, w: 1 + rnd() * 4 }); this.confetti.setColorAt(k, cc[k % 6]) }

    // spiegelbeeld
    this.mirror = set.clone(true) as THREE.Group; this.mirror.scale.y = -1; s.add(this.mirror)
    this.mirror.traverse(o => { o.castShadow = false; o.receiveShadow = false })

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(this.renderer, rt)
    this.composer.addPass(new RenderPass(s, this.cam))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(480, 270), .3, .5, 1); this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  /** Binkie, Jax en Ozzy bewaken de cadeaus. */
  private placeDogs(p: THREE.Object3D) {
    const g = new THREE.Group(); g.position.set(-2.95, 0, -3.6); g.rotation.y = .32; p.add(g)
    this.dogs = makeDogs(); this.dogs.forEach(d => g.add(d.root))
  }
  /** Zachte schaduw waar iets de vloer raakt. */
  private contact(x: number, z: number, w: number, d: number, ry = 0, a = .95) {
    const box = w === d, key = box ? 1 : 0
    // vierkant met zachte rand onder een cadeau, rond onder een hond
    this.soft[key] ||= canvasTex(128, 128, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128); c.filter = `blur(${box ? 8 : 13}px)`; c.fillStyle = '#fff'; if (box) c.fillRect(20, 20, 88, 88); else { c.beginPath(); c.arc(64, 64, 42, 0, 7); c.fill() } })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: this.soft[key], transparent: true, opacity: a, depthWrite: false }))
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, .012, z); m.renderOrder = 2; this.scene.add(m)
  }

  private tree(p: THREE.Object3D, x: number, z: number, k0: number, dot: THREE.Texture, add: any, glow: any, std: any) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(k0); p.add(g)
    add(new THREE.CylinderGeometry(.09, .12, .6, 12), std('#3a2415', .9), 0, .3, 0, g)
    const H = 3.0, n = 3200, twig = new THREE.ConeGeometry(.045, .3, 5); twig.translate(0, .15, 0)
    const im = new THREE.InstancedMesh(twig, std('#ffffff', .85), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < n; i++) {
      const v = Math.pow(rnd(), 1.45), tier = .82 + .18 * (1 - ((v * 7) % 1)), a = rnd() * 6.283, r = (1 - v) * 1.42 * tier * (.6 + .4 * Math.sqrt(rnd()))
      const dir = new THREE.Vector3(Math.cos(a), -.25 + v * .5, Math.sin(a)).normalize()
      q.setFromUnitVectors(up, dir); m.compose(new THREE.Vector3(Math.cos(a) * r * .8, .45 + v * H, Math.sin(a) * r * .8), q, new THREE.Vector3(1, .75 + rnd() * .5, 1))
      im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color().setHSL(.36 + rnd() * .03, .5, .045 + rnd() * .07))
    }
    im.castShadow = true; g.add(im)
    const ball = new THREE.SphereGeometry(.065, 16, 12), mats = [std('#c9992e', .18, .95), std('#a51c1c', .2, .6), std('#e9dcc0', .2, .8)]
    for (let i = 0; i < 46; i++) { const v = i / 46, a = i * 2.4, r = (1 - v) * 1.22 + .08; add(ball, mats[i % 3], Math.cos(a) * r, .5 + v * H * .97, Math.sin(a) * r, g) }
    for (let k = 0; k < 2; k++) {
      const a: number[] = []; for (let i = 0; i < 90; i++) { const v = (i + rnd()) / 90, an = i * 1.9 + k, r = (1 - v) * 1.28 + .08; a.push(Math.cos(an) * r, .48 + v * H, Math.sin(an) * r) }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(a, 3))
      const pt = new THREE.Points(b, new THREE.PointsMaterial({ size: .2, map: dot, color: new THREE.Color('#ffd08a').multiplyScalar(2.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(pt); this.twinkle.push(pt)
    }
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .09 : .21, a = i / 10 * 6.283 + Math.PI / 2; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
    add(new THREE.ExtrudeGeometry(st, { depth: .04, bevelSize: .01, bevelThickness: .01 }), glow('#ffdf9a', 1.6), 0, 3.72, -.02, g)
    const box = (x: number, z: number, w: number, h: number, c: string, rib: string, ry: number) => { const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; g.add(b)
      add(new RoundedBoxGeometry(w, h, w, 2, .015), std(c, .5), 0, h / 2, 0, b).castShadow = true; const r = std(rib, .3, .5)
      add(new THREE.BoxGeometry(w + .012, h + .012, .07), r, 0, h / 2, 0, b); add(new THREE.BoxGeometry(.07, h + .012, w + .012), r, 0, h / 2, 0, b)
      for (const k of [-1, 1]) { const t = add(new THREE.TorusGeometry(.07, .02, 8, 16), r, k * .07, h + .05, 0, b); t.rotation.y = k * .5 } }
    box(1.0, .9, .46, .38, '#8d1f1f', '#d8b45c', .4); box(-.45, 1.45, .4, .3, '#1c1c1e', '#d8b45c', -.3); box(.35, 1.5, .34, .26, '#d8c9a4', '#8d1f1f', .15); box(1.4, .35, .38, .5, '#173d6b', '#e9dcc0', -.2); box(-1.2, 1.0, .42, .34, '#1f5a34', '#e9dcc0', .6)
  }

  private desk(p: THREE.Object3D, d: { x: number; z: number; yaw: number }, i: number, add: any, glow: any, std: any) {
    const g = new THREE.Group(); g.position.set(d.x, 0, d.z); g.rotation.y = d.yaw; p.add(g)
    const dg = new THREE.Group(); dg.scale.set(.87, DESK_H / 1.092, .87); g.add(dg)   // het blad ligt precies op deskhoogte
    const steel = std('#c4c6cc', .28, .95), blk = std('#101012', .45, .4), strip = glow('#ffffff', 1.5) as THREE.MeshBasicMaterial
    // ovaal blad
    const el = new THREE.Shape(); el.absellipse(0, 0, .82, .4, 0, Math.PI * 2, false, 0)
    const topG = new THREE.ExtrudeGeometry(el, { depth: .06, bevelEnabled: true, bevelSize: .015, bevelThickness: .012, bevelSegments: 3, curveSegments: 64 }); topG.rotateX(Math.PI / 2)
    const top = add(topG, new THREE.MeshStandardMaterial({ color: '#a89c88', roughness: .6 }), 0, 1.08, 0, dg); top.castShadow = true; top.receiveShadow = true
    // lichtstrips langs de voorrand
    const arc = (y: number, k: number, r: number) => { const c = new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, n) => { const a = Math.PI / 2 + (n / 24 - .5) * 1.75; return new THREE.Vector3(Math.cos(a) * .82 * k, y, Math.sin(a) * .4 * k) })); return new THREE.TubeGeometry(c, 40, r, 6) }
    add(arc(1.06, 1.035, .014), strip, 0, 0, 0, dg); add(arc(1.0, .97, .011), strip, 0, 0, 0, dg)
    // stalen zuil met lichtringen
    add(new THREE.CylinderGeometry(.215, .215, 1.0, 44), steel, 0, .53, 0, dg).castShadow = true
    const ring = new THREE.TorusGeometry(.226, .0125, 8, 52); ring.rotateX(Math.PI / 2)
    for (let k = 0; k < 6; k++) add(ring, strip, 0, .16 + k * .155, 0, dg)
    // voet
    add(new THREE.CylinderGeometry(.46, .48, .05, 56), blk, 0, .025, 0, dg).castShadow = true
    const br = new THREE.TorusGeometry(.31, .014, 8, 56); br.rotateX(Math.PI / 2); add(br, strip, 0, .07, 0, dg)
    // scoredisplay
    const box = add(new RoundedBoxGeometry(.62, .47, .13, 3, .025), blk, 0, .77, .245, dg); box.castShadow = true
    const canvas = document.createElement('canvas'); canvas.width = 384; canvas.height = 272
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
    add(new THREE.PlaneGeometry(.55, .39), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, .77, .313, dg)
    // logo van de bond
    const lt = new THREE.Texture(this.img['l' + i]); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8; lt.needsUpdate = true
    add(new RoundedBoxGeometry(.34, .34, .1, 2, .012), blk, 0, .345, .235, dg)
    add(new THREE.PlaneGeometry(.31, .31), new THREE.MeshStandardMaterial({ map: lt, roughness: .5, emissive: '#fff', emissiveMap: lt, emissiveIntensity: .35 }), 0, .345, .288, dg)

    // speler: uitgesneden foto, licht gebogen zodat hij diepte krijgt, op een 3D-onderlijf
    const person = new THREE.Group(); person.position.set(0, 0, -.45); g.add(person)
    // op ware lengte: de hoofdhoogte in de foto bepaalt de schaal, de kruin komt op de lengte van de speler
    const im = this.img['p' + i], me = PEOPLE[i], iw = im?.naturalWidth || 720, ih = im?.naturalHeight || 960
    const perM = (me.kin - me.kruin) * ih / me.hoofd, foot = .9
    const oh = Math.max(ih, Math.round((me.h - foot) * perM + me.kruin * ih)), H = oh / perM, W = iw / perM
    const pc = document.createElement('canvas'); pc.width = iw; pc.height = oh
    { // foto loopt niet ver genoeg door: het onderste stuk (effen shirt en armen) vloeiend uitrekken tot achter de desk
      const c = pc.getContext('2d')!, y0 = Math.round(ih * .8), src = ih - y0, dst = oh - y0
      if (im?.naturalWidth) {
        c.drawImage(im, 0, 0, iw, y0, 0, 0, iw, y0)
        const k = dst / src, at = (v: number) => y0 + src * (k <= 1.001 ? v : (1 - Math.pow(1 - v, k)))   // begint op ware grootte
        for (let y = 0; y < dst; y++) { const a = at(y / dst), b = at((y + 1) / dst); c.drawImage(im, 0, Math.min(a, ih - 1.01), iw, Math.max(.01, Math.min(b, ih) - a), 0, y0 + y, iw, 1) }
      } }
    const pg = new THREE.PlaneGeometry(W, H, 24, 12); { const a = pg.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, -.55 * a.getX(k) ** 2) } pg.computeVertexNormals(); pg.translate(0, H / 2, 0)
    const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8
    const mat = new THREE.MeshStandardMaterial({ map: pt, emissiveMap: pt, emissive: '#ffffff', emissiveIntensity: .3, roughness: .95, transparent: true, alphaTest: .35, side: THREE.DoubleSide })
    const body = add(pg, mat, 0, me.h + me.kruin * ih / perM - H, 0, person); body.castShadow = true; body.name = 'body'
    const jeans = std('#1d2736', .9), shoe = std('#d9d6cf', .7)
    const hip = add(new THREE.CapsuleGeometry(.155, .1, 6, 16), jeans, 0, .82, -.05, person); hip.rotation.z = Math.PI / 2
    for (const k of [-1, 1]) { const l = add(new THREE.CapsuleGeometry(.082, .68, 6, 14), jeans, k * .1, .47, -.05, person); l.rotation.z = k * .035; l.castShadow = true; add(new RoundedBoxGeometry(.11, .08, .27, 3, .035), shoe, k * .125, .05, .02, person) }

    this.desks.push({ state: { text: '' }, canvas, tex, strip, person, mat, top: top.material as THREE.MeshStandardMaterial, moodAt: 0 })
    this.drawDisplay(i)
  }

  // -------------------------------------------------------------- beeldschermen
  private drawDisplay(i: number) {
    const d = this.desks[i], g = d.canvas.getContext('2d')!, s = d.state
    const bg = g.createLinearGradient(0, 0, 0, 272); bg.addColorStop(0, '#2a3031'); bg.addColorStop(1, '#161a1b'); g.fillStyle = bg; g.fillRect(0, 0, 384, 272)
    g.strokeStyle = s.color || '#8f9a93'; g.lineWidth = 6; g.beginPath(); g.roundRect(14, 14, 356, 244, 16); g.stroke()
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = s.color || '#eef4f4'
    let f = s.sub ? 118 : 158; g.font = `700 ${f}px ${FONT}`; while (g.measureText(s.text).width > 320 && f > 30) { f -= 6; g.font = `700 ${f}px ${FONT}` }
    g.fillText(s.text, 192, s.sub ? 100 : 144)
    if (s.sub) { g.font = `700 74px ${FONT}`; g.fillText(s.sub, 192, 200) }
    d.tex.needsUpdate = true
  }
  setDesks(list: DeskState[]) {
    list.forEach((n, i) => {
      const d = this.desks[i]; if (!d) return
      const o = d.state; d.state = n
      if (o.text !== n.text || o.sub !== n.sub || o.color !== n.color) this.drawDisplay(i)
      if (o.mood !== n.mood) d.moodAt = performance.now()
      d.mat.color.set(n.out ? '#6a6a6a' : '#ffffff')
    })
  }
  setAmbience(a: Ambience) {
    if (a.accent && a.accent !== this.amb.accent) this.flashAt = performance.now()
    if (a.mode === 'winner' && this.amb.mode !== 'winner') this.conf.forEach(c => { c.y = 3.2 + Math.random() * 6 })
    this.amb = a
  }
  /** Laat het licht vloeiend naar de gevraagde sfeer lopen. */
  private light(t: number, dt: number) {
    const m = this.amb.mode, k = 1 - Math.exp(-dt / 420), pulse = m === 'tense' ? .8 + .2 * Math.sin(t / 1000 * Math.PI * 1.6) : 1
    const lvl = { normal: { key: 1, warm: 1, cool: 1 }, finale: { key: .62, warm: .5, cool: .7 }, tense: { key: .5, warm: .3, cool: .55 }, winner: { key: .16, warm: .3, cool: .35 } }[m]
    for (const x of this.lights) x.l.intensity += (x.base * lvl[x.role] * pulse - x.l.intensity) * k
    // buzzer: één zachte golf in de kleur van de bond, geen geflits
    const f = Math.max(0, 1 - (t - this.flashAt) / 1100), on = this.amb.accent ? .32 + .68 * f : 0
    if (this.amb.accent) this.accent.color.set(this.amb.accent)
    this.accent.intensity += (on * 46 - this.accent.intensity) * (1 - Math.exp(-dt / 120))
    const col = new THREE.Color(this.amb.accent || (m === 'finale' || m === 'winner' ? '#ffb850' : m === 'tense' ? '#ff5a3c' : '#d6e0ff'))
    this.barCol.lerp(col, 1 - Math.exp(-dt / 160)); this.barK += ((this.amb.accent ? 1.5 + f : m === 'normal' ? 1.7 : 1.35 * pulse) - this.barK) * k
    this.bars.color.copy(this.barCol).multiplyScalar(this.barK)
    const w = m === 'winner' && this.amb.spot != null ? DESKS[this.amb.spot] : null
    if (w) { this.spot.position.set(w.x - 2.4, 6.6, w.z + .2); this.spot.target.position.set(w.x + .25, 1.2, w.z); this.spot.target.updateMatrixWorld() }
    this.spot.intensity += ((w ? 44 : 0) - this.spot.intensity) * k
    this.confetti.visible = !!w
    if (w) {
      const o = new THREE.Object3D(), s = t / 1000
      this.conf.forEach((c, i) => { c.y -= c.v * dt / 1000; if (c.y < .02) c.y = 4 + Math.random() * 2; o.position.set(w.x - .5 + c.x + Math.sin(s * c.w * .5 + c.r) * .12, c.y, w.z + c.z); o.rotation.set(s * c.w + c.r, c.r, s * c.w * .7); o.updateMatrix(); this.confetti.setMatrixAt(i, o.matrix) })
      this.confetti.instanceMatrix.needsUpdate = true
    }
  }
  setLed(c: LedContent) { if (JSON.stringify(c) === JSON.stringify(this.ledContent)) return; this.ledContent = c; this.drawLed() }
  private drawLed() {
    const g = this.ledCanvas.getContext('2d')!, c = this.ledContent, b = this.img.brick, K = 1280 / 1920
    g.save(); g.scale(K, K)
    if (b?.naturalWidth) g.drawImage(b, 0, 0, 1920, 1080); else { g.fillStyle = '#6d655c'; g.fillRect(0, 0, 1920, 1080) }
    if (c.type === 'brick') { g.restore(); this.ledTex.needsUpdate = true; return }
    // zelfde maten als .led-panel in styles.css
    const p = g.createRadialGradient(960, 420, 100, 960, 520, 1000); p.addColorStop(0, '#3a3a39'); p.addColorStop(1, '#141414')
    g.fillStyle = p; g.fillRect(226, 66, 1468, 948); g.strokeStyle = CHAMPAGNE; g.lineWidth = 5; g.strokeRect(226, 66, 1468, 948)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const text = (t: string, y: number, f: number, col: string, ls = '0px') => { (g as any).letterSpacing = ls; g.font = `700 ${f}px ${FONT}`; while (g.measureText(t).width > 1340 && f > 40) { f -= 6; g.font = `700 ${f}px ${FONT}` } g.fillStyle = col; g.fillText(t, 960, y); (g as any).letterSpacing = '0px' }
    if (c.type === 'logo') {
      const l = this.img.logo
      if (l?.naturalWidth) { g.globalCompositeOperation = 'lighten'; const w = 1180, h = w * l.naturalHeight / l.naturalWidth; g.drawImage(l, 960 - w / 2, 400 - h / 2, w, h); g.globalCompositeOperation = 'source-over' }
      text('KERSTEDITIE 2026', 850, 104, '#efe2bd', '10px')
    } else {
      const big = c.type === 'round' ? c.big : c.big || '', small = c.small || ''
      if (small) text(small, big ? 390 : 540, 96, '#cfc6ab', '14px')
      if (big) text(big, small ? 560 : 540, 190, '#ffffff')
    }
    g.restore(); this.ledTex.needsUpdate = true
  }

  // -------------------------------------------------------------- camera
  private goal(s: Shot): { p: THREE.Vector3; t: THREE.Vector3; f: number } {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    if (s.kind === 'wide') return { p: v(.5, 2.15, 9.3), t: v(-.35, 2.05, -4), f: 50 }
    if (s.kind === 'fly') return { p: v(1.0, 1.8, 4.6), t: v(-1.6, 2.15, -5), f: 50 }
    if (s.kind === 'tree') return { p: v(-1.75, 1.4, -.35), t: v(-3.6, .3, -4.4), f: 37 }
    if (s.kind === 'desks') return { p: v(-1.55, 1.58, -.52), t: v(4.7, 1.12, -.5), f: FOV }
    if (s.kind === 'hero') { const d = DESKS[s.desk] || DESKS[0], sx = Math.sin(d.yaw), sz = Math.cos(d.yaw); return { p: v(d.x + sx * 2.75, 1.52, d.z + sz * 2.75 - .2), t: v(d.x, 1.2, d.z), f: 38 } }
    const n = v(Math.sin(LED.yaw), 0, Math.cos(LED.yaw)), dist = LED.h / 2 / Math.tan(FOV * Math.PI / 360) * .985
    return { p: LED.c.clone().addScaledVector(n, dist), t: LED.c.clone(), f: FOV }
  }
  setShot(s: Shot, secs?: number) {
    const same = s.kind === this.shot.kind && (s as any).desk === (this.shot as any).desk
    if (same) { if (this.move.arrived) this.onArrive?.(s); return }
    this.shot = s
    const g = this.goal(s), dist = g.p.distanceTo(this.pos)
    this.move = { from: this.pos.clone(), fromT: this.tgt.clone(), fromF: this.fov, at: performance.now(), dur: (secs ?? (s.kind === 'fly' ? 5 : s.kind === 'hero' && dist < 7 ? 1.2 : 2.3)) * 1000, arrived: false }
    this.idle = false
  }
  /** Direct naar een beeld, zonder beweging. */
  cut(s: Shot) { this.setShot(s, 0) }
  setIdle(b: boolean) { this.idle = b }

  private frame(t: number) {
    const m = this.move, g = this.goal(this.shot), k = m.dur ? Math.min(1, (t - m.at) / m.dur) : 1, e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
    if (m.arrived) { this.pos.copy(g.p); this.tgt.copy(g.t); this.fov = g.f }
    else {
      // positie schuift, kijkrichting draait: van desks naar ledwand zwenkt de camera dus langs de deuren
      const a = new THREE.Vector3().subVectors(m.fromT, m.from), b = new THREE.Vector3().subVectors(g.t, g.p)
      const yaw = (d: THREE.Vector3) => Math.atan2(d.x, -d.z), pit = (d: THREE.Vector3) => Math.atan2(d.y, Math.hypot(d.x, d.z))
      const y = yaw(a) + (yaw(b) - yaw(a)) * e, q = pit(a) + (pit(b) - pit(a)) * e, len = a.length() + (b.length() - a.length()) * e
      this.pos.lerpVectors(m.from, g.p, e); this.fov = m.fromF + (g.f - m.fromF) * e + Math.sin(e * Math.PI) * Math.min(10, Math.abs(yaw(b) - yaw(a)) * 4)
      this.tgt.set(Math.sin(y) * Math.cos(q), Math.sin(q), -Math.cos(y) * Math.cos(q)).multiplyScalar(len).add(this.pos)
    }
    if (k >= 1 && !m.arrived) { m.arrived = true; this.onArrive?.(this.shot) }
    // rustige kraanbeweging, behalve als de ledwand het beeld vult
    const s = (t - this.t0) / 1000, w = this.shot.kind === 'screen' ? 1 - e : 1, amp = this.shot.kind === 'wide' ? .55 : this.shot.kind === 'fly' ? .8 : this.shot.kind === 'hero' ? .07 : this.shot.kind === 'tree' ? .14 : .3
    this.cam.position.copy(this.pos); this.cam.position[this.shot.kind === 'wide' || this.shot.kind === 'fly' || this.shot.kind === 'tree' ? 'x' : 'z'] += Math.sin(s * .21) * amp * w; this.cam.position.y += Math.sin(s * .33) * amp * .16 * w
    this.cam.lookAt(this.tgt); if (Math.abs(this.cam.fov - this.fov) > .001) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix() }

    this.desks.forEach((d, i) => {
      const u = s * 1.5 + i * 1.9, p = d.person, st = d.state, since = (t - d.moodAt) / 1000
      const ang = Math.atan2(this.cam.position.x - DESKS[i].x, this.cam.position.z - DESKS[i].z) - DESKS[i].yaw, toCam = Math.atan2(Math.sin(ang), Math.cos(ang))
      // kijken naar de camera, of juist naar de ledwand als daar iets te zien is
      p.rotation.y = THREE.MathUtils.clamp(toCam, -.95, .95) * .85 + Math.sin(s * .37 + i * 2.1) * .06
      p.position.y = 0; p.rotation.z = Math.sin(u * .43) * .012; p.position.x = Math.sin(u * .31) * .018
      p.rotation.x = 0; const body = p.getObjectByName('body')!; body.scale.set(1 + Math.sin(u) * .003, 1 + Math.sin(u) * .008, 1)
      if (st.mood === 'win') { p.position.y = Math.abs(Math.sin(since * 6.5)) * .11 * Math.max(0, 1 - since / 3.2); p.rotation.z += Math.sin(since * 6.5) * .05 * Math.max(0, 1 - since / 3.2) }
      if (st.mood === 'sad') { const q = Math.min(1, since * 1.6); p.rotation.x = .07 * q; p.position.y = -.025 * q }
      if (st.blink) p.position.z = -.38; else p.position.z = -.45
      // winnaar: haar of zijn desk wordt goud, de anderen staan in het donker
      const wm = this.amb.mode === 'winner', me = this.amb.spot === i, gl = st.out ? .05 : wm ? (me ? .42 : .035) : .3
      d.mat.emissiveIntensity += (gl - d.mat.emissiveIntensity) * .06
      d.top.color.lerp(WHITEGOLD[wm && me ? 1 : 0], .06); d.top.metalness += ((wm && me ? .45 : 0) - d.top.metalness) * .06; d.top.roughness += ((wm && me ? .3 : .6) - d.top.roughness) * .06
      const on = st.blink ? .55 + .45 * Math.sin(s * 9) : 1
      d.strip.color.set(st.strip || (this.amb.mode === 'finale' || this.amb.mode === 'winner' ? '#ffcf7d' : '#ffffff')).multiplyScalar((st.out ? .45 : this.amb.mode === 'winner' ? (this.amb.spot === i ? 1.9 : .12) : 1.3) * on)
    })
    if (this.shot.kind === 'tree' || this.shot.kind === 'wide' || this.shot.kind === 'fly') { moveDogs(this.dogs, s); if (this.shot.kind === 'tree' && this.level >= 2) this.treeSun.shadow.needsUpdate = true }
    this.twinkle.forEach((p, i) => { (p.material as THREE.PointsMaterial).opacity = .62 + .38 * Math.sin(s * 1.7 + i * Math.PI) })
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const t = performance.now()
    if (this.idle && this.move.arrived) { this.last = t; this.frames = []; return }
    this.light(t, Math.min(200, t - this.last)); this.frame(t)
    if (++this.drawn <= 4) this.keyL.shadow.needsUpdate = this.treeSun.shadow.needsUpdate = true   // decor en desks staan stil: schaduw maar één keer nodig
    if (this.composer && this.level >= 3) this.composer.render(); else this.renderer.render(this.scene, this.cam)
    this.watch(t - this.last); this.last = t
  }
  /** Houdt de snelheid in de gaten: eerst minder mooi, en als dat niet genoeg is terug naar het gewone beeld. */
  private watch(dt: number) {
    if (this.force || document.hidden || performance.now() - this.t0 < 1500) return
    this.frames.push(dt); if (this.frames.length < 6 || this.frames.length < 40 && this.frames.reduce((a, b) => a + b, 0) < 4000) return
    const avg = this.frames.sort((a, b) => a - b)[Math.floor(this.frames.length / 2)]; this.frames = []
    if (avg > 350) { this.disposed = true; this.onSlow?.(); return }   // geen bruikbare videokaart
    if (avg < 45) return   // 25 of 30 beelden per seconde is op veel tv's gewoon normaal
    if (this.level > 0) { this.level = Math.max(0, this.level - (avg > 90 ? 2 : 1)); this.quality() } else if (avg > 90) { this.disposed = true; this.onSlow?.() }
  }
  private quality() {
    if (this.mirror) this.mirror.visible = this.level >= 2
    this.drawn = 0
    this.resize()
  }
  resize() {
    // Uit het venster rekenen, niet uit het canvas: dat wordt bij 'volledig scherm' pas ná deze melding groter.
    // Altijd scherp: bij een trage computer vervallen eerst gloed, spiegeling en schaduw, niet de scherpte.
    const w = 1920, h = 1080, dpr = window.devicePixelRatio || 1
    const px = Math.min(w, Math.max(1440, w * Math.min(window.innerWidth / w, window.innerHeight / h) * dpr)), f = this.level ? 1 : .8
    this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(px * f), Math.round(px * f * h / w), false)
    this.composer?.setPixelRatio(1); this.composer?.setSize(Math.round(px * f), Math.round(px * f * h / w))
  }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf)
    this.scene.traverse((o: any) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) { (m as any).map?.dispose?.(); (m as any).dispose?.() } })
    this.composer?.dispose(); this.renderer.dispose()
  }
}
