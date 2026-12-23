// Introductie: speelt de leader af en is de presentator te horen, ook bij opnieuw starten?
import { chromium } from 'playwright'
const B = `http://localhost:${process.env.PORT || 5055}/`, sleep = ms => new Promise(r => setTimeout(r, ms)), errs = []
const D3 = process.argv.includes('3d')
const br = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-sandbox', ...(D3 ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [])] })
const mk = async (w, h) => { const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => errs.push(e.message)); return p }
const h = await mk(1300, 900); await h.goto(B); await h.getByText('Testsessie').click(); await h.waitForSelector('.host-top .code')
const code = (await h.textContent('.host-top .code')).trim(), tv = await mk(900, 520)
await tv.addInitScript(d3 => { window.__v = []; if (d3) localStorage.bg_3d = 'altijd'
  // meeluisteren met wat er echt uit de luidspreker komt
  const C = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode) { const c = this.context; if (!c.__oor) { c.__oor = c.createAnalyser(); c.__oor.fftSize = 8192; window.__oor = c.__oor } C.call(this, c.__oor) } return C.call(this, d, ...a) }
  window.__hard = () => { const o = window.__oor; if (!o) return 0; const b = new Float32Array(8192); o.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((x, y) => x + y * y, 0) / 8192) } }, D3)
await tv.goto(B + '#/tv/' + code); if (D3) await tv.getByText('De studio staat klaar').waitFor({ timeout: 60000 })
await tv.evaluate(() => { window.__oud = 0; setInterval(() => { if (document.querySelector('.stage') && document.querySelector('.stage .layer') && !document.querySelector('.stage.in3d') && !document.querySelector('.tv-start')) window.__oud++ }, 30) })
await tv.getByText('Start tv-scherm').click(); await tv.setViewportSize({ width: 1920, height: 1080 })   // zoals volledig scherm
await sleep(1500); if (D3) { const o = await tv.evaluate(() => [window.__oud, document.querySelector('.stage > canvas').width]); console.log('oude scherm gezien:', o[0], 'keer; 3D-breedte', o[1]); if (o[0]) errs.push('oude scherm flitst'); if (o[1] < 1900) errs.push('3D onscherp ' + o[1]) }
 await sleep(D3 ? 12000 : 15000)   // 3D laten laden, of zonder videokaart laten terugschakelen
const kijk = async naam => {
  const T = Date.now(); let v, ok = false
  await sleep(1500)
  while (!ok && Date.now() - T < (D3 ? 30000 : 8000)) {
    await sleep(400)
    v = await tv.evaluate(() => { const v = document.querySelector('video'); return v ? { t: v.currentTime, stil: v.paused, muted: v.muted } : { beeld: document.body.innerText.slice(0, 40) } })
    ok = !v.stil && v.t > 1 && v.t < 20
  }
  let hard = 0; for (let i = 0; i < 10; i++) { hard = Math.max(hard, await tv.evaluate(() => window.__hard())); await sleep(150) }
  if (hard < .005) { ok = false; errs.push('stil: ' + naam) }
  v = { ...v, geluid: +hard.toFixed(3) }
  console.log(ok ? 'goed ' : 'FOUT ', naam, JSON.stringify(v), 'na', ((Date.now() - T) / 1000).toFixed(1), 's'); if (!ok) errs.push(naam)
}
const start = () => h.getByText('Start introductie').click()
await start(); await kijk('eerste keer')
await start(); await kijk('opnieuw tijdens de leader')
const naarStudio = async () => { await tv.evaluate(() => { const v = document.querySelector('video'); if (v && v.duration) v.currentTime = v.duration - .4 }); await tv.locator('video').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {}); await sleep(2500); if (await tv.locator('video').count()) errs.push('leader stopt niet'); }
await naarStudio(); await start(); await kijk('opnieuw tijdens het welkom')
await naarStudio(); await sleep(14000); await start(); await kijk('opnieuw tijdens de spelers')
await naarStudio(); await sleep(28000)
const log = await tv.evaluate(() => window.__v.map(x => x[1]).filter(x => !x.startsWith('KLAAR')).map(x => x.split('/').pop())); console.log(log.join(' | ')); if (log.filter(x => x === 'leader.mp3').length < 4) errs.push('leader zonder geluid')
const n = log.filter(x => x !== 'leader.mp3').length
if (n < 7) errs.push('presentator te weinig gehoord: ' + n)   // 3x welkom en minstens 4 spelers
console.log('INTROTEST FOUTEN', errs); await br.close(); process.exit(errs.length ? 1 : 0)
