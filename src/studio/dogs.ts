// Binkie, Jax en Ozzy als 3D-figuren, geboetseerd uit bollen en capsules die vloeiend in elkaar overlopen.
// Alles wordt bij het laden één keer uitgerekend, daarna zijn het gewone modellen met echte schaduw.
import * as THREE from 'three'

type V = [number, number, number]
/** Capsule van a naar b; flat drukt hem plat in de z-richting (oren). */
interface Prim { a: V; b: V; ra: number; rb: number; c: string; k?: number; flat?: number }
/** Vlek op de vacht. */
interface Paint { p: V; r: number; c: string; soft?: number; sy?: number }

const mirrorX = (l: Prim[]): Prim[] => l.concat(l.map(p => ({ ...p, a: [-p.a[0], p.a[1], p.a[2]] as V, b: [-p.b[0], p.b[1], p.b[2]] as V })))
const mirrorP = (l: Paint[]): Paint[] => l.concat(l.map(p => ({ ...p, p: [-p.p[0], p.p[1], p.p[2]] as V })))

function dist(q: Prim, x: number, y: number, z: number) {
  const f = q.flat || 1, bx = q.b[0] - q.a[0], by = q.b[1] - q.a[1], bz = (q.b[2] - q.a[2]) * f
  const px = x - q.a[0], py = y - q.a[1], pz = (z - q.a[2]) * f
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9)))
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (q.ra + (q.rb - q.ra) * t)
}
function field(ps: Prim[], x: number, y: number, z: number) {
  let d = 1e3
  for (const q of ps) { const e = dist(q, x, y, z), k = q.k ?? .05, h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * .25 }
  return d
}

/** Maakt een glad oppervlak van de vormen (surface nets) met de vachtkleuren per punt. */
function sculpt(ps: Prim[], paint: Paint[], cell: number, fluff = 0) {
  const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3]
  for (const q of ps) for (const [e, r] of [[q.a, q.ra], [q.b, q.rb]] as [V, number][]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], e[i] - r - .03); hi[i] = Math.max(hi[i], e[i] + r + .03) }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), X = n[0], Y = n[1], Z = n[2]
  const F = new Float32Array(X * Y * Z), id = (x: number, y: number, z: number) => x + X * (y + Y * z)
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) F[id(x, y, z)] = field(ps, lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell)
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], at = new Int32Array(X * Y * Z).fill(-1)
  const cols = ps.map(q => new THREE.Color(q.c)), pc = paint.map(q => new THREE.Color(q.c)), c = new THREE.Color(), e = cell * .7
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]]
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map(i => F[id(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))])
    let m = 0; for (let i = 0; i < 8; i++) if (v[i] < 0) m |= 1 << i
    if (!m || m === 255) continue
    let sx = 0, sy = 0, sz = 0, k = 0
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; k++ }
    let wx = lo[0] + (x + sx / k) * cell, wy = lo[1] + (y + sy / k) * cell, wz = lo[2] + (z + sz / k) * cell
    let nx = field(ps, wx + e, wy, wz) - field(ps, wx - e, wy, wz), ny = field(ps, wx, wy + e, wz) - field(ps, wx, wy - e, wz), nz = field(ps, wx, wy, wz + e) - field(ps, wx, wy, wz - e)
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    let r = 0, g = 0, bl = 0, w = 0
    ps.forEach((q, i) => { const u = Math.exp(-Math.max(0, dist(q, wx, wy, wz)) * 90); r += cols[i].r * u; g += cols[i].g * u; bl += cols[i].b * u; w += u })
    c.setRGB(r / w, g / w, bl / w)
    // haarrichting naar beneden: fijne streepjes in de kleur en in de vorm
    const hair = Math.sin(wx * 310 + Math.sin(wy * 60) * 2.2) * Math.sin(wz * 290 + Math.sin(wy * 47) * 2) * .5 + Math.sin(wx * 131 - wz * 117 + wy * 40) * .5
    paint.forEach((q, i) => { const d = Math.hypot(wx - q.p[0], (wy - q.p[1]) / (q.sy || 1), wz - q.p[2]) - q.r + hair * .004, s = q.soft ?? .012, u = Math.max(0, Math.min(1, .5 - d / s)); c.lerp(pc[i], u * u * (3 - 2 * u)) })
    c.multiplyScalar(1 + hair * .09)
    wx += nx * hair * fluff; wy += ny * hair * fluff; wz += nz * hair * fluff
    nx += hair * fluff * 38 * (nz + .3); nz -= hair * fluff * 38 * nx
    at[id(x, y, z)] = pos.length / 3; pos.push(wx, wy, wz); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b)
  }
  const quad = (a: number, b: number, d: number, f: number, flip: boolean) => { if (a < 0 || b < 0 || d < 0 || f < 0) return; flip ? idx.push(a, d, b, b, d, f) : idx.push(a, b, d, b, f, d) }
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) {
    const o = F[id(x, y, z)] < 0
    if (o !== F[id(x + 1, y, z)] < 0) quad(at[id(x, y - 1, z - 1)], at[id(x, y, z - 1)], at[id(x, y - 1, z)], at[id(x, y, z)], !o)
    if (o !== F[id(x, y + 1, z)] < 0) quad(at[id(x - 1, y, z - 1)], at[id(x - 1, y, z)], at[id(x, y, z - 1)], at[id(x, y, z)], !o)
    if (o !== F[id(x, y, z + 1)] < 0) quad(at[id(x - 1, y - 1, z)], at[id(x, y - 1, z)], at[id(x - 1, y, z)], at[id(x, y, z)], !o)
  }
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); b.setIndex(idx); b.normalizeNormals()
  return b
}

interface Look {
  body: Prim[]; bodyPaint: Paint[]; head: Prim[]; headPaint: Paint[]; tail: Prim[]; neck: V; tailAt: V; collar: { y: number; z: number; r: number; tilt: number; c: string }
  eye: [number, number, number]; iris: string; nose: [number, number]; mouth: [number, number]; size: number; fluff: number; antlers?: number
}

const JAX: Look = (() => {
  const Z = '#070606', T = '#6b2f0f', D = '#5c280d'
  return {
    size: 1.12, fluff: .0006, neck: [0, .56, .07], tailAt: [0, .1, -.3], collar: { y: .535, z: .07, r: .128, tilt: .3, c: '#a51c1c' },
    body: [{ a: [0, .2, -.17], b: [0, .43, .03], ra: .165, rb: .152, c: Z, k: .08 }, { a: [0, .38, .09], b: [0, .44, .08], ra: .118, rb: .122, c: Z, k: .06 }, { a: [0, .46, .04], b: [0, .63, .07], ra: .125, rb: .096, c: Z, k: .08 },
      ...mirrorX([{ a: [.115, .4, .08], b: [.115, .22, .115], ra: .074, rb: .046, c: Z, k: .05 }, { a: [.115, .22, .115], b: [.115, .055, .13], ra: .045, rb: .039, c: Z, k: .03 }, { a: [.115, .038, .14], b: [.118, .036, .19], ra: .042, rb: .042, c: T, k: .04 },
        { a: [.14, .16, -.16], b: [.19, .13, -.02], ra: .115, rb: .072, c: Z, k: .08 }, { a: [.205, .042, -.03], b: [.222, .036, .1], ra: .042, rb: .038, c: T, k: .05 }])],
    bodyPaint: mirrorP([{ p: [.075, .4, .235], r: .055, c: T, sy: .45, soft: .025 }, { p: [.115, .05, .16], r: .1, c: T, soft: .05, sy: 1.05 }, { p: [.22, .04, .06], r: .09, c: T, soft: .03 }]),
    head: [{ a: [0, .085, -.01], b: [0, .1, .05], ra: .118, rb: .108, c: Z, k: .06 }, { a: [0, .045, .1], b: [0, .03, .2], ra: .078, rb: .062, c: Z, k: .06 }, { a: [0, -.01, .08], b: [0, -.012, .175], ra: .055, rb: .042, c: Z, k: .04 },
      ...mirrorX([{ a: [.065, .035, .055], b: [.05, .02, .13], ra: .066, rb: .05, c: Z, k: .05 }, { a: [.095, .155, .0], b: [.15, .125, .015], ra: .03, rb: .034, c: Z, k: .035, flat: 1.5 }, { a: [.15, .125, .015], b: [.158, .02, .035], ra: .038, rb: .02, c: '#0a0908', k: .02, flat: 1.7 }])],
    headPaint: mirrorP([{ p: [.045, .165, .15], r: .02, c: T, soft: .014 }, { p: [.078, .005, .14], r: .074, c: T, soft: .03 }, { p: [.05, -.025, .2], r: .05, c: D, soft: .03 }]),
    tail: [{ a: [0, 0, 0], b: [.02, -.02, -.12], ra: .035, rb: .026, c: Z }, { a: [.02, -.02, -.12], b: [.1, -.03, -.24], ra: .026, rb: .015, c: Z }],
    eye: [.052, .112, .021], iris: '#3a1a0a', nose: [.056, .034], mouth: [.0, .05], antlers: 1,
  }
})()

const OZZY: Look = (() => {
  const W = '#d9d3c8', Z = '#070606', T = '#6e3c1c'
  return {
    size: .78, fluff: .0006, neck: [0, .5, .07], tailAt: [0, .1, -.24], collar: { y: .49, z: .065, r: .105, tilt: .3, c: '#173d6b' },
    body: [{ a: [0, .18, -.14], b: [0, .37, .02], ra: .15, rb: .128, c: W, k: .09 }, { a: [0, .34, .06], b: [0, .4, .06], ra: .1, rb: .1, c: W, k: .07 }, { a: [0, .42, .04], b: [0, .56, .07], ra: .105, rb: .08, c: W, k: .08 },
      ...mirrorX([{ a: [.085, .34, .06], b: [.088, .18, .095], ra: .06, rb: .038, c: W, k: .05 }, { a: [.088, .18, .095], b: [.088, .04, .105], ra: .037, rb: .032, c: W, k: .03 }, { a: [.088, .032, .115], b: [.09, .03, .16], ra: .035, rb: .033, c: W, k: .03 },
        { a: [.115, .14, -.13], b: [.16, .11, .0], ra: .1, rb: .066, c: W, k: .07 }, { a: [.168, .038, -.02], b: [.178, .03, .09], ra: .038, rb: .032, c: W, k: .04 }])],
    bodyPaint: [{ p: [.145, .31, .045], r: .072, c: Z, sy: 1.5 }, { p: [.19, .15, -.05], r: .07, c: Z }, { p: [.17, .17, -.17], r: .085, c: Z }, { p: [-.14, .36, .0], r: .07, c: Z, sy: 1.3 }, { p: [-.21, .1, -.08], r: .06, c: Z }, { p: [-.1, .16, -.27], r: .1, c: Z }, { p: [0, .56, -.02], r: .1, c: Z, soft: .02 }, { p: [.1, .5, .0], r: .055, c: Z }],
    head: [{ a: [0, .075, -.01], b: [0, .08, .04], ra: .092, rb: .084, c: Z, k: .05 }, { a: [0, .04, .08], b: [0, .015, .19], ra: .06, rb: .04, c: Z, k: .06 }, { a: [0, .0, .07], b: [0, -.012, .165], ra: .042, rb: .027, c: Z, k: .03 },
      ...mirrorX([{ a: [.045, .03, .04], b: [.03, .015, .1], ra: .05, rb: .036, c: Z, k: .04 }, { a: [.07, .135, -.01], b: [.118, .15, .0], ra: .025, rb: .028, c: Z, k: .03, flat: 1.6 }, { a: [.118, .15, .0], b: [.148, .085, .04], ra: .03, rb: .014, c: Z, k: .018, flat: 1.6 }])],
    headPaint: mirrorP([{ p: [.034, .137, .115], r: .014, c: '#8a5c38', soft: .014 }, { p: [.062, -.005, .1], r: .04, c: T, soft: .03 }, { p: [.028, -.03, .17], r: .024, c: '#8d7a63', soft: .025 }]),
    tail: [{ a: [0, 0, 0], b: [0, .07, -.07], ra: .027, rb: .022, c: W }, { a: [0, .07, -.07], b: [.01, .18, -.08], ra: .022, rb: .011, c: W }],
    eye: [.041, .09, .0185], iris: '#2e1508', nose: [.034, .024], mouth: [-.006, .032],
  }
})()

const BINKIE: Look = (() => {
  const G = '#8f4f20', L = '#d2b48c', W = '#efe3d0'
  return {
    size: .66, fluff: .0022, neck: [0, .47, .08], tailAt: [0, .13, -.24], collar: { y: .465, z: .07, r: .124, tilt: .32, c: '#1f5a34' },
    body: [{ a: [0, .19, -.13], b: [0, .35, .02], ra: .165, rb: .14, c: G, k: .09 }, { a: [0, .3, .07], b: [0, .4, .08], ra: .12, rb: .11, c: W, k: .07 }, { a: [0, .4, .04], b: [0, .52, .07], ra: .12, rb: .095, c: G, k: .08 },
      ...mirrorX([{ a: [.085, .3, .07], b: [.085, .15, .11], ra: .06, rb: .036, c: '#b57a42', k: .05 }, { a: [.085, .15, .11], b: [.085, .04, .12], ra: .035, rb: .03, c: L, k: .03 }, { a: [.085, .032, .13], b: [.087, .03, .165], ra: .033, rb: .031, c: W, k: .03 },
        { a: [.12, .14, -.12], b: [.16, .11, .0], ra: .11, rb: .07, c: G, k: .07 }, { a: [.168, .036, -.01], b: [.178, .03, .09], ra: .036, rb: .031, c: L, k: .04 }])],
    bodyPaint: [{ p: [0, .33, .19], r: .115, c: W, soft: .06, sy: 1.3 }],
    head: [{ a: [0, .085, -.01], b: [0, .085, .035], ra: .108, rb: .1, c: G, k: .05 }, { a: [0, .035, .09], b: [0, .02, .155], ra: .054, rb: .034, c: L, k: .06 }, { a: [0, .002, .08], b: [0, -.006, .135], ra: .038, rb: .024, c: W, k: .03 },
      ...mirrorX([{ a: [.06, .035, .03], b: [.045, .02, .08], ra: .062, rb: .045, c: L, k: .05 }, { a: [.078, .15, -.01], b: [.142, .285, .0], ra: .052, rb: .012, c: G, k: .03, flat: 1.9 }])],
    headPaint: mirrorP([{ p: [.108, .205, .045], r: .03, c: '#d9a58a', soft: .02, sy: 1.7 }, { p: [.045, .125, .13], r: .024, c: L, soft: .03 }, { p: [.055, .02, .12], r: .06, c: W, soft: .05 }]),
    tail: [{ a: [0, 0, 0], b: [.03, .1, -.09], ra: .035, rb: .055, c: G }, { a: [.03, .1, -.09], b: [.06, .22, -.05], ra: .055, rb: .022, c: L }],
    eye: [.047, .086, .021], iris: '#140a06', nose: [.03, .022], mouth: [-.004, .03],
  }
})()

export interface Dog { name: string; root: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D; body: THREE.Object3D }

function makeDog(name: string, L: Look): Dog {
  const root = new THREE.Group(); root.name = name; root.scale.setScalar(L.size)
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; p.add(o); return o }
  const fur = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: L.fluff > .001 ? .8 : .5, envMapIntensity: .8 })
  const body = mesh(sculpt(L.body, L.bodyPaint, .0165, L.fluff), fur, root)
  const head = new THREE.Group(); head.position.set(...L.neck); root.add(head); mesh(sculpt(L.head, L.headPaint, .0105, L.fluff), fur, head)
  const tail = new THREE.Group(); tail.position.set(...L.tailAt); root.add(tail); mesh(sculpt(L.tail, [], .012, L.fluff), fur, tail)
  const toe = new THREE.MeshStandardMaterial({ color: '#1a0f0a', roughness: .8 })
  for (const q of L.body) if (q.b[1] < .045 && q.b[2] > .08) for (const o of [-.34, .34]) { const t = mesh(new THREE.CapsuleGeometry(q.rb * .055, q.rb * .55, 4, 6), toe, root); t.castShadow = false; t.position.set(q.b[0] + o * q.rb, q.b[1] + q.rb * .12, q.b[2] + q.rb * .925); t.rotation.x = -.35 }
  /** punt op de voorkant van de kop */
  const front = (x: number, y: number) => { let z = .4; for (let i = 0; i < 90; i++) { const d = field(L.head, x, y, z); if (d < .0008) break; z -= Math.max(.0008, d * .7) } return z }
  const gloss = (c: string) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 })
  const black = gloss('#070606'), iris = gloss(L.iris), spark = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  for (const k of [-1, 1]) {
    const [x, y, r] = L.eye, z = front(k * x, y)
    mesh(new THREE.SphereGeometry(r * 1.16, 20, 16), black, head).position.set(k * x, y, z - r * .62)
    mesh(new THREE.SphereGeometry(r, 20, 16), iris, head).position.set(k * x, y, z - r * .36)
    mesh(new THREE.SphereGeometry(r * .56, 16, 12), black, head).position.set(k * x, y, z + r * .12)
    mesh(new THREE.SphereGeometry(r * .17, 8, 8), spark, head).position.set(k * x + r * .3, y + r * .36, z + r * .58)
  }
  const [ny, nr] = L.nose, nz = front(0, ny); const nose = mesh(new THREE.SphereGeometry(nr, 24, 18), new THREE.MeshPhysicalMaterial({ color: '#0b0a0a', roughness: .38, clearcoat: .5 }), head); nose.position.set(0, ny, nz - nr * .3); nose.scale.set(1.05, .78, .7)
  const [my, mw] = L.mouth, line = new THREE.MeshStandardMaterial({ color: '#0a0706', roughness: .8 }), on = (x: number, y: number) => new THREE.Vector3(x, y, front(x, y) + .0004)
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([on(0, ny - nr * .6), on(0, my)]), 8, nr * .07, 6), line, head)
  for (const k of [-1, 1]) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([on(0, my), on(k * mw * .4, my - mw * .16), on(k * mw * .8, my - mw * .06), on(k * mw * 1.1, my + mw * .22)]), 16, nr * .07, 6), line, head)
  // kerstige halsband met gouden belletje
  const c = L.collar, band = new THREE.Group(); band.position.set(0, c.y, c.z); band.rotation.x = c.tilt; root.add(band)
  const t = mesh(new THREE.TorusGeometry(c.r, .013, 10, 48), new THREE.MeshStandardMaterial({ color: c.c, roughness: .45 }), band); t.rotation.x = Math.PI / 2; t.scale.z = 1.5
  mesh(new THREE.SphereGeometry(.023, 18, 14), new THREE.MeshStandardMaterial({ color: '#d8a83c', roughness: .2, metalness: .9 }), band).position.set(0, -.03, c.r + .012)
  if (L.antlers) {
    // net als op de foto: Jax draagt het gewei
    const felt = new THREE.MeshStandardMaterial({ color: '#7a4a22', roughness: .9 }), red = new THREE.MeshStandardMaterial({ color: '#a51c1c', roughness: .6 })
    const hb = mesh(new THREE.TorusGeometry(.112, .009, 8, 40, Math.PI), red, head); hb.position.set(0, .108, .005)
    for (const k of [-1, 1]) {
      const tube = (pts: V[], r: number) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(k * p[0], p[1], p[2]))), 20, r, 10), felt, head)
      const tip = (p: V, r: number) => mesh(new THREE.SphereGeometry(r, 12, 10), felt, head).position.set(k * p[0], p[1], p[2])
      tube([[.05, .2, .0], [.075, .28, .0], [.125, .34, .0], [.135, .42, .0]], .015); tip([.135, .42, 0], .015)
      tube([[.085, .295, 0], [.075, .35, 0], [.085, .385, 0]], .012); tip([.085, .385, 0], .012)
      tube([[.115, .33, 0], [.16, .345, 0], [.185, .38, 0]], .012); tip([.185, .38, 0], .012)
    }
  }
  return { name, root, head, tail, body }
}

export function makeDogs(): Dog[] {
  const d = [makeDog('Binkie', BINKIE), makeDog('Jax', JAX), makeDog('Ozzy', OZZY)]
  d[0].root.position.set(-.42, 0, .2); d[0].root.rotation.y = .22
  d[1].root.position.set(0, 0, -.12); d[1].root.rotation.y = .02
  d[2].root.position.set(.46, 0, .16); d[2].root.rotation.y = -.25
  return d
}

/** Ademen, rondkijken, scheve kopjes en kwispelen. */
export function moveDogs(list: Dog[], s: number) {
  list.forEach((d, i) => {
    const q = s + i * 7.3, hold = (f: number, o: number) => { const v = Math.sin(q * f + o) + Math.sin(q * f * 1.71 + o * 2.3); return Math.tanh(v * 1.6) }
    d.head.rotation.set(hold(.31, 1) * .07 + .02, hold(.27, 2.4) * .3, hold(.19, .7) * (i === 1 ? .07 : .16))
    const wag = .35 + .65 * Math.max(0, Math.sin(q * .43)); d.tail.rotation.z = Math.sin(q * (i === 1 ? 9 : 13)) * .38 * wag; d.tail.rotation.y = Math.sin(q * (i === 1 ? 9 : 13)) * .35 * wag
    const b = Math.sin(q * (i === 1 ? 1.9 : 2.7)); d.body.scale.set(1 + b * .006, 1 + b * .003, 1 + b * .008)
  })
}
