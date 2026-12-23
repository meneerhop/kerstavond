// Cadeaumoment: wacht het spel tot de ontvanger 'Alles uitgepakt' meldt? Werkt 'Toch verder'?
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const HIER = path.dirname(fileURLToPath(import.meta.url))
let s = fs.readFileSync(path.join(HIER, 'hands.mjs'), 'utf8')
s = s.slice(0, s.indexOf('let cur=0;')) + `
const w=async(f,t=30000)=>{const e=Date.now()+t;while(Date.now()<e){const s=await state();if(f(s))return s;await sleep(100)}throw new Error('timeout '+f)}
const c=t=>h.getByRole('button',{name:t}).first().click()
const set=n=>h.evaluate(async n=>{const x=JSON.parse(localStorage.bg_host);const g=(await (await fetch('/rest/v1/bg_games?id=eq.'+x.id)).json())[0];await fetch('/rest/v1/rpc/bg_host_set_state',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_game:x.id,p_secret:x.secret,p_state:null,p_settings:{...g.settings,giftBreak:n,giftEvery:2}})})},n)
const geef=n=>h.evaluate(async n=>{const x=JSON.parse(localStorage.bg_host);const p=(await (await fetch('/rest/v1/bg_players?game_id=eq.'+x.id)).json()).find(p=>p.name===n);await fetch('/rest/v1/rpc/bg_host_grant_rights',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_game:x.id,p_secret:x.secret,p_player:p.id,p_count:1})})},n)
const speel=async()=>{const s=await w(s=>s.screen==='item'&&s.item.options&&Date.now()>+new Date(s.item.open_at));for(const p of ph)await p.locator('.ph-btn').filter({has:p.locator('.l')}).nth(0).click();await w(x=>x.item.revealed);return s.item}
await set(90); await c('1. DE ALLESWETER'); await sleep(500); await c(/Start eerste onderdeel/)
await speel(); await w(s=>s.item.index===1&&!s.item.revealed); await geef('John'); const q2=await speel()
let s1=await w(s=>s.screen==='gifts'); if(!s1.gift.mid)errs.push('niet tussendoor'); log('cadeaumoment na vraag',q2.num,'van',q2.count)
// iedereen met een recht kiest Diana, Diana kiest John
const opSpel=async(p,w)=>{const t=await p.locator('.ph-tabs .on').innerText();if(!/spel/i.test(t))errs.push('telefoon blijft op '+t+' '+w)}
await sleep(1500);if(!/cadeaus/i.test(await ph[0].locator('.ph-tabs .on').innerText()))errs.push('John niet naar Cadeaus')
const kies=async()=>{for(let k=0;k<8;k++)for(const [i,p] of ph.entries()){const b=p.locator('.ph-card .ph-btn:not([disabled])').filter({hasText:i===1?/JOHN/:/DIANA/});if(await b.count())await b.first().click().catch(()=>{});await sleep(150)}}
await kies(); await sleep(1500); await ph[1].screenshot({path:'shots/uitpak-telefoon.png'})
if(!await ph[1].getByRole('button',{name:/Alles uitgepakt/}).count())errs.push('Diana ziet geen knop'); if(await ph[1].getByText('Toch verder').count())errs.push('toch verder te vroeg')
await sleep(26000); await tv.screenshot({path:'shots/uitpak-tv.png'}); if((await state()).screen!=='gifts')errs.push('gaat te vroeg verder'); else log('spel wacht netjes tijdens het uitpakken')
for(const p of ph){const b=p.getByRole('button',{name:/Alles uitgepakt/});if(await b.count()){await b.click();await sleep(400);await opSpel(p,'na uitgepakt')}}
s1=await w(s=>s.screen==='item',8000); if(s1.item.index!==2)errs.push('verkeerde vraag '+s1.item.index); log('na de melding door met vraag',s1.item.num); await sleep(1500); for(const p of ph)await opSpel(p,'bij volgende vraag')
// laatste twee vragen; daarna het moment na de ronde, en iemand vergeet te melden
await set(8); await speel(); await w(s=>s.item.index===3&&!s.item.revealed); await geef('John'); await speel(); await w(s=>s.screen==='round_results',20000); await w(s=>s.screen==='gifts',20000); await kies(); await sleep(6000)
await ph[2].getByRole('button',{name:/Toch verder/}).click(); s1=await w(s=>s.screen==='round_intro',8000); if(s1.round!==2)errs.push('ronde '+s1.round); log('Toch verder werkt: ronde',s1.round); await sleep(1500); for(const p of ph)await opSpel(p,'bij nieuwe ronde')
const R=await q('bg_gift_rights'); if(R.some(r=>r.status==='chosen'))errs.push('niet afgevinkt')
log('UITPAKTEST FOUTEN',errs); await br.close()`
fs.writeFileSync(path.join(HIER, 'pauze-run.mjs'), s)
await import('./pauze-run.mjs')
