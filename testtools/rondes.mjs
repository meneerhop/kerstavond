// Wordt de uitleg van elke ronde helemaal voorgelezen, en komt de vraag pas daarna?
import { chromium } from 'playwright'
import fs from 'fs'
const B = `http://localhost:${process.env.PORT || 5055}/`, sleep = ms => new Promise(r => setTimeout(r, ms)), errs = []
const D = JSON.parse(fs.readFileSync('src/content/voice.json', 'utf8'))
const br = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-sandbox'] })
const mk = async (w, h) => { const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => errs.push(e.message)); return p }
const h = await mk(1300, 900); await h.goto(B); await h.getByText('Testsessie').click(); await h.waitForSelector('.host-top .code')
const code = (await h.textContent('.host-top .code')).trim(), tv = await mk(1280, 720)
await tv.addInitScript(() => { window.__v = []; localStorage.bg_3d = 'uit' })
await tv.goto(B + '#/tv/' + code); await tv.getByText('Start tv-scherm').click(); await sleep(18000)
const nu = () => h.evaluate(() => [...document.querySelectorAll('.pill')].map(x => x.textContent).find(x => x.startsWith('Nu:')) || '')
const rest = async (n, vanaf) => {
  let T = Date.now(); while (!(await nu()).includes('Ronde-introductie') && Date.now() - T < 100000) await sleep(100)
  T = Date.now(); while (!(await nu()).includes('Spelvraag') && Date.now() - T < 40000) await sleep(100)
  const vraag = Date.now(); await sleep(300)
  const log = (await tv.evaluate(() => window.__v)).filter(x => x[0] >= vanaf && x[0] <= vraag && x[1].includes('stem/'))
  const beste = log.filter(x => !x[1].startsWith('KLAAR')).map(s => { const k = s[1].slice(5, -4), e = log.find(x => x[1] === 'KLAAR ' + s[1] && x[0] > s[0]); return { k, d: D[k], gehoord: e ? (e[0] - s[0]) / 1000 : 0, over: e ? (vraag - e[0]) / 1000 : 0 } }).filter(x => x.d > 7 && x.k !== 'b07cf1a703273395').pop()
  const ok = beste && beste.gehoord > beste.d - .3 && beste.over > .5
  console.log(ok ? 'goed ' : 'FOUT ', n, beste ? `uitleg ${beste.d} s, gehoord ${beste.gehoord.toFixed(1)} s, vraag ${beste.over.toFixed(1)} s later` : 'geen uitleg gehoord'); if (!ok) errs.push(n)
}
let t0 = Date.now(); await h.getByText('Start introductie').click(); await rest('ronde 1 na de introductie', t0)
for (let n = 2; n <= 8; n++) { t0 = Date.now(); await h.locator('button.btn', { hasText: new RegExp(`^${n}\\. `) }).first().click(); await rest('ronde ' + n, t0) }
t0 = Date.now(); await h.locator('button.btn', { hasText: /^1\. / }).first().click(); await rest('ronde 1 los gestart', t0)
console.log('RONDETEST FOUTEN', errs); await br.close(); process.exit(errs.length ? 1 : 0)
