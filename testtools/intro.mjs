// Introductie: speelt de leader af en is de presentator te horen, ook bij opnieuw starten?
import { chromium } from 'playwright'
const B = `http://localhost:${process.env.PORT || 5055}/`, sleep = ms => new Promise(r => setTimeout(r, ms)), errs = []
const D3 = process.argv.includes('3d')
const br = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-sandbox', ...(D3 ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [])] })
const mk = async (w, h) => { const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => errs.push(e.message)); return p }
const h = await mk(1300, 900); await h.goto(B); await h.getByText('Testsessie').click(); await h.waitForSelector('.host-top .code')
const code = (await h.textContent('.host-top .code')).trim(), tv = await mk(960, 540)
await tv.addInitScript(d3 => { if (d3) localStorage.bg_3d = 'altijd'; window.__v = []; const P = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { const s = (this.src.split('#')[1] || this.src).split('/').pop(); const r = P.call(this); r.then(() => window.__v.push('speelt ' + s), e => window.__v.push('GEWEIGERD ' + s + ' ' + e.name)); return r } }, D3)
await tv.goto(B + '#/tv/' + code); await tv.getByText('Start tv-scherm').click(); await sleep(D3 ? 12000 : 15000)   // 3D laten laden, of zonder videokaart laten terugschakelen
const kijk = async naam => {
  const T = Date.now(); let v, ok = false
  await sleep(1500)
  while (!ok && Date.now() - T < (D3 ? 30000 : 8000)) {
    await sleep(400)
    v = await tv.evaluate(() => { const v = document.querySelector('video'); return v ? { t: v.currentTime, stil: v.paused, muted: v.muted } : { beeld: document.body.innerText.slice(0, 40) } })
    ok = !v.stil && v.t > 1 && v.t < 20
  }
  console.log(ok ? 'goed ' : 'FOUT ', naam, JSON.stringify(v), 'na', ((Date.now() - T) / 1000).toFixed(1), 's'); if (!ok) errs.push(naam)
}
const start = () => h.getByText('Start introductie').click()
await start(); await kijk('eerste keer')
await start(); await kijk('opnieuw tijdens de leader')
const naarStudio = async () => { await tv.evaluate(() => { const v = document.querySelector('video'); if (v && v.duration) v.currentTime = v.duration - .4 }); await tv.locator('video').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {}); await sleep(2500); if (await tv.locator('video').count()) errs.push('leader stopt niet'); }
await naarStudio(); await start(); await kijk('opnieuw tijdens het welkom')
await naarStudio(); await sleep(14000); await start(); await kijk('opnieuw tijdens de spelers')
await naarStudio(); await sleep(28000)
const log = await tv.evaluate(() => window.__v); console.log(log.join(' | '))
const n = log.filter(x => x.startsWith('speelt') && x.endsWith('.mp3')).length
if (n < 7) errs.push('presentator te weinig gehoord: ' + n)   // 3x welkom en minstens 4 spelers
console.log('INTROTEST FOUTEN', errs); await br.close(); process.exit(errs.length ? 1 : 0)
