import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const HIER=path.dirname(fileURLToPath(import.meta.url))
let s=fs.readFileSync(path.join(HIER,'hands.mjs'),'utf8')
s=s.slice(0,s.indexOf("let cur=0;")).replace('h.evaluate(async t=>','(h.isClosed()?h3:h).evaluate(async t=>')+`
const w=async(f,t=30000)=>{const e=Date.now()+t;while(Date.now()<e){const s=await state();if(f(s))return s;await sleep(100)}throw new Error('timeout')}
const creds=await h.evaluate(()=>localStorage.bg_host)
const h2=await h.context().newPage(); await h2.goto(B+'#/host'); await h2.getByText('al open in een ander tabblad').waitFor({timeout:9000})
const h3=await mk('host3',1200,900); await h3.addInitScript(c=>localStorage.bg_host=c,creds); await h3.goto(B+'#/host'); await h3.getByRole('button',{name:/Regie hier overnemen/}).waitFor({timeout:9000})
log('tweede tabblad en tweede apparaat kijken alleen mee')
const c=t=>h.getByRole('button',{name:t}).first().click()
await c('1. DE ALLESWETER'); await sleep(500); await c(/Start eerste onderdeel/); let s=await w(s=>s.item)
await sleep(300); await c(/Pauze/); {const p=await w(s=>s.paused); if(!p.item.reread)errs.push('test: pauze kwam pas na het voorlezen')} const seq=s.item.seq; await sleep(6000)
await c(/Hervatten/); s=await w(s=>!s.paused); if(!(new Date(s.item.open_at)>Date.now()+1000))errs.push('leest niet opnieuw voor'); if(s.item.seq!==seq)errs.push('andere vraag')
await sleep(700); for(const p of ph)if(await p.locator('.ph-btn .l').count())errs.push('opties te vroeg'); await tv.screenshot({path:'shots/lees-mc.png'}); await sleep(3500); for(const p of ph)if(await p.locator('.ph-btn .l').count()!==4)errs.push('opties ontbreken')
const v=(await tv.evaluate(()=>window.__v)).filter(x=>x[1].startsWith('stem')).length; log('stem gestart',v,'keer (intro, vraag, vraag opnieuw)')
await c(/Pauze/); const p1=await w(s=>s.paused); await sleep(4000); await c(/Hervatten/); s=await w(s=>!s.paused); const left=(new Date(s.item.ends_at)-Date.now())/1000; if(Math.abs(left-p1.item.remaining/1000)>1.5)errs.push('timer na pauze '+left)
for(let i=0;i<4;i++)await ph[i].locator('.ph-btn').filter({has:ph[i].locator('.l')}).nth(1).click(); s=await w(s=>s.item.revealed,9000); await w(s=>s.item.next_at,5000); await c(/Wacht even/); await sleep(10000); if((await state()).item.seq!==seq)errs.push('wacht werkt niet')
await c('5. DE SNELSTE'); await sleep(500); await c(/Start eerste onderdeel/); await w(s=>s.item&&s.item.kind==='buzzer'); await sleep(1500); await tv.screenshot({path:'shots/lees-buzz.png'})
await ph[1].getByRole('button',{name:'DRUK!'}).click(); await w(s=>s.item.answering); await sleep(1800); await tv.screenshot({path:'shots/buzz-klok.png'}); await ph[1].screenshot({path:'shots/tel-typ.png'}); await ph[0].screenshot({path:'shots/tel-sneller.png'})
const t=Date.now(); s=await w(s=>s.item.out?.length===1,20000); log('niets getypt: beurt voorbij na',((Date.now()-t)/1000+1.8).toFixed(0),'s'); await ph[0].getByRole('button',{name:'DRUK!'}).click(); await ph[0].locator('.ph-input').fill('dinsdag'); /* niet op Insturen gedrukt: gaat vanzelf */ s=await w(s=>s.item.revealed,20000); log('getypt maar niet ingestuurd: telt mee'); if(Object.values(s.item.results).filter(r=>r.ok).length!==1)errs.push('goed antwoord niet herkend')
{const L=await q('bg_score_log'),n={};for(const l of L){const k=l.player_id+l.reason;if(n[k])errs.push('dubbel '+l.reason);n[k]=1}}
await h.close(); await h2.getByText('al open in een ander tabblad').waitFor({state:'detached',timeout:9000}); s=await state(); await w(x=>x.item?.seq>s.item.seq,20000); log('eerste dashboard dicht: tweede tabblad neemt over')
await h3.getByRole('button',{name:/Regie hier overnemen/}).click(); await sleep(2500); if(await h3.getByRole('button',{name:/Regie hier overnemen/}).count())errs.push('overnemen werkt niet'); await h2.getByRole('button',{name:/Regie hier overnemen/}).waitFor({timeout:9000}); log('ander apparaat neemt regie over')
log('PAUZETEST FOUTEN',errs); await br.close()`
fs.writeFileSync(path.join(HIER,'pauze-run.mjs'),s)
await import('./pauze-run.mjs')
