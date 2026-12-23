import { chromium } from 'playwright'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
process.chdir(path.dirname(fileURLToPath(import.meta.url))); fs.mkdirSync('shots',{recursive:true})
const REAL=process.argv.includes('echt'), HAPER=process.argv.includes('haper'), VEEL=process.argv.includes('cadeaus'), DRIED=process.argv.includes('3d'), tag=DRIED?'3d':REAL?'echt':VEEL?'cadeaus':HAPER?'haper':'test'
const B=`http://localhost:${process.env.PORT||5055}/`, sleep=ms=>new Promise(r=>setTimeout(r,ms)), errs=[], T0=Date.now(), log=(...a)=>console.log(((Date.now()-T0)/1000).toFixed(0)+'s',...a)
const br=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'}),args:['--no-sandbox','--autoplay-policy=no-user-gesture-required',...(DRIED?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']:[])]})
const mk=async(n,w,h)=>{const p=await (await br.newContext({viewport:{width:w,height:h}})).newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>errs.push(n+': '+e.message));p.on('response',r=>{if(r.status()===400)r.text().then(t=>console.log('GEWEIGERD',n,t.slice(0,90),r.request().postData()?.slice(0,160))).catch(()=>{});if(r.status()>=400&&!(HAPER&&r.status()===400)&&!r.url().includes('realtime'))errs.push(n+' '+r.status()+' '+r.url().split('/').pop())});return p}
const h=await mk('host',1440,1000); await h.goto(B); await h.getByText(REAL?'Nieuwe spelsessie starten':'Testsessie').click(); await h.waitForSelector('.host-top .code')
const code=(await h.textContent('.host-top .code')).trim(); const tv=await mk('tv',...(DRIED?[960,540]:[1920,1080]))
await tv.addInitScript(()=>{window.__v=[];const P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const s=this.src.replace(/^blob:.*#/,'media/');window.__v.push([Date.now(),s.split('/').slice(-2).join('/')]);this.addEventListener('ended',()=>window.__v.push([Date.now(),'KLAAR '+s.split('/').slice(-2).join('/')]));return P.call(this)};if(window.speechSynthesis){const o=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=u=>{window.__v.push([Date.now(),'BROWSERSTEM']);o(u)}}})
if(DRIED)await tv.addInitScript(()=>localStorage.bg_3d='altijd')
await tv.goto(B+'#/tv/'+code); await tv.getByText('Start tv-scherm').click()
const ph=[]; for(const n of ['JOHN','DIANA','DIEUWERTJE','MITCHELL']){const p=await mk(n,390,844);await p.goto(B+'#/play/'+code);await p.getByRole('button',{name:new RegExp(n)}).click();await p.waitForSelector('.ph-head');ph.push(p)}
await h.evaluate(async VEEL=>{const x=JSON.parse(localStorage.bg_host);const ps=await (await fetch('/rest/v1/bg_players?game_id=eq.'+x.id)).json();const n=VEEL?{John:18,Diana:16,Dieuwertje:17,Mitchell:13}:{John:5,Diana:4,Dieuwertje:5,Mitchell:4};for(const p of ps)await fetch('/rest/v1/rpc/bg_host_set_gift_total',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_game:x.id,p_secret:x.secret,p_player:p.id,p_total:n[p.name]})})},VEEL)
const q=(t)=>h.evaluate(async t=>{const x=JSON.parse(localStorage.bg_host);return (await (await fetch('/rest/v1/'+t+(t==='bg_games'?'?id=eq.':'?game_id=eq.')+x.id,{headers:{'x-test':'1'}})).json())},t)
const state=async()=>(await q('bg_games'))[0].state
let stop=false, silent=new Set(), wrong=new Set()
const good={'maandag':'dinsdag','2 + 2':'4','melk':'koe','warm':'kout','januari':'februari'}
if(DRIED){fs.rmSync('film',{recursive:true,force:true});fs.mkdirSync('film');(async()=>{for(let i=0;!stop;i++){try{const s=await state(),t=((Date.now()-T0)/1000).toFixed(1).padStart(6,'0');await tv.screenshot({path:`film/${t}-${s.screen}-${s.round||0}-${s.screen==='item'?s.item.kind+(s.item.num||'')+s.item.phase+(s.item.revealed?'R':''):s.endStep??''}.jpg`,type:'jpeg',quality:70})}catch{}await sleep(500)}})()}
const opened={}
const bot=async(p,i)=>{ while(!stop){ try{
  const r=await p.evaluate(({i,good,seqSilent})=>{
    const vis=e=>e&&e.offsetParent&&!e.disabled, B=[...document.querySelectorAll('.phone button')].filter(vis), txt=document.querySelector('.phone').innerText, has=s=>B.find(b=>b.innerText.toUpperCase().includes(s))
    const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))}
    const inp=[...document.querySelectorAll('.ph-input')].filter(vis), q=(document.querySelector('.ph-q')||{}).innerText||''
    if(has('ALLES UITGEPAKT')){has('ALLES UITGEPAKT').click();return ['uitgepakt']}
    if(/TIK HIER/i.test(txt)&&has('TIK HIER')){has('TIK HIER').click();return ['cadeautab']}
    if(document.querySelector('.ph-tabs .on')?.innerText.toUpperCase().startsWith('CADEAUS')){const g=[...document.querySelectorAll('.ph-card .ph-btn')].filter(vis).filter(b=>!/VERDER/i.test(b.innerText));if(g.length){g[(Math.random()*g.length)|0].click();return ['kiest']} }
    if(has('JA, GELUKT')){(i===2?has('NEE'):has('JA, GELUKT')).click();return ['meldt']}
    if(has('DRUK!')){ if(seqSilent)return null; has('DRUK!').click();return ['buzz',q]}
    if(inp.length){const k=Object.keys(good).find(k=>q.toLowerCase().includes(k));if(inp[0].value===''){inp.forEach(x=>set(x,k&&i!==0?good[k]:'test'));return ['typt',q]} const b=has('INSTUREN');if(b){b.click();return ['stuurt',q]}}
    const o=B.filter(b=>/^[ABCD]\s*\n?/.test(b.innerText)&&b.querySelector('.l'));if(o.length===4){const e=document.querySelector('.phone');o[(i+(Math.random()*2|0))%4].click();return ['antwoord',q]}
    const w=B.filter(b=>/^(1|2|3|5|10)$/.test(b.innerText.trim()));if(w.length>=4){w[i%4].click();return ['inzet']}
    return null},{i,good,seqSilent:silent.has('nu')})
  if(r&&['antwoord','typt','buzz'].includes(r[0])){(opened[cur]??=[]).push([i,Date.now()])}
 }catch(e){ if(!stop)errs.push('bot '+i+' '+String(e.message).slice(0,120)) } await sleep(120+Math.random()*80) } }
let cur=0; await h.getByRole('button',{name:/Start introductie/}).click(); log('introductie gestart; vanaf hier geen kliks meer'); if(HAPER)await fetch(B+'haper/0.12')
const shown={}   // punten zoals op tv getoond, per vraag
const bots=ph.map(bot); let last='', lastChange=Date.now(), shots=new Set(), early=0, buzzN=0, kinds={}, opens=[]
const shot=async(n,p=tv)=>{if(!shots.has(n)){shots.add(n);await p.screenshot({path:`shots/${tag}-${n}.png`})}}
while(Date.now()-T0<(REAL?4200:1800)*1000){
  const s=await state(); const it=s.item, k=`${s.screen}|${s.round||''}|${it&&s.screen==='item'?it.index+it.kind+it.phase+(it.revealed?'!':'')+(it.answering||'').slice(0,3)+(it.hints_shown||''):''}|${s.endStep??''}${s.screen==='gifts'?s.gift?.mid?' tussendoor':' na de ronde':''}`
  if(k!==last){ if(!REAL||!/hints/.test(k))log(k.replace(/\|+$/,'')); last=k; lastChange=Date.now() }
  if(it&&s.screen==='item'&&cur!==it.seq){cur=it.seq; if(it.kind==='buzzer'){buzzN++; buzzN===3?silent.add('nu'):silent.delete('nu')} kinds[it.kind]=(kinds[it.kind]||0)+1}
  if(it&&s.screen==='item'&&it.open_at&&!it.revealed){ const left=new Date(it.open_at)-Date.now(); opens.push([it.seq,+new Date(it.open_at)])
    if(left>900){ await shot('lezen-'+it.kind); if(it.kind==='mc'){await shot('tel-lezen',ph[0])} for(const p of ph) if(await p.evaluate(()=>[...document.querySelectorAll('.ph-btn .l, .buzzer, .ph-input')].length)&&new Date(it.open_at)-Date.now()>300)early++ } }
  if(it?.revealed&&it.results&&s.screen==='item')shown[it.seq]=it.results
  if(it?.answering&&!it.revealed) await shot('buzz-antwoord')
  if(it?.revealed&&it.gifts?.length&&s.screen==='item'){await sleep(2500);await shot('cadeau-'+it.kind)}
  if(s.screen==='round_results')await shot('uitslag'); if(s.screen==='gifts')await shot('cadeaus')
  if(s.screen==='end'&&s.endStep>=2)break
  if(Date.now()-lastChange>400000){errs.push('spel staat stil op '+k);break}
  await sleep(250)
}
await sleep(9000); await shot('winnaar'); stop=true
if(HAPER)await fetch(B+'haper/0')
const R=await q('bg_gift_rights'), L=await q('bg_score_log'), v=await tv.evaluate(()=>window.__v)
const n=await tv.locator('.toast').count(); if(n)errs.push('balk blijft staan')
// klopt het puntenlogboek met wat er op tv stond?
const want={},got={}; for(const r of Object.values(shown))for(const [id,x] of Object.entries(r))want[id]=(want[id]||0)+x.pts
for(const l of L)got[l.player_id]=(got[l.player_id]||0)+l.delta
for(const p of await q('bg_players')){ if((want[p.id]||0)!==(got[p.id]||0)||p.score!==(got[p.id]||0))errs.push(`punten ${p.name}: tv ${want[p.id]||0}, logboek ${got[p.id]||0}, stand ${p.score}`) }
const dup={};for(const l of L){const k=l.player_id+l.reason;if(!HAPER&&dup[k]&&!/BONDG/.test(l.reason))errs.push('dubbele punten '+l.reason);dup[k]=1}
if(early)errs.push('te vroeg open: '+early)
// verschil tussen telefoons in openen, en stem klaar vóór open
const sp=Object.values(opened).filter(a=>a.length>=4).map(a=>{const t=a.slice(0,4).map(x=>x[1]);return Math.max(...t)-Math.min(...t)})
const O=[...new Map(opens).values()]; const ends=v.filter(x=>x[1].startsWith('KLAAR stem')).map(x=>x[0]); const cut=O.filter(o=>!ends.some(e=>e<=o+400&&e>o-6000)).length
{ // hoeveel cadeaus per moment? (rechten die binnen 1 moment gekozen zijn liggen dicht bij elkaar)
const t=R.filter(r=>r.chosen_at).map(r=>+new Date(r.chosen_at)).sort((a,b)=>a-b),m=[];let v=0;for(const x of t){if(x-v>15000)m.push(0);m[m.length-1]++;v=x}
log('cadeaumomenten',m.length,'cadeaus per moment',m.join(' '),'| totaal',t.length) }
log('soorten',JSON.stringify(kinds)); log('rechten',R.length,'gebruikt',R.filter(r=>r.status==='used').length,'voor zichzelf',R.filter(r=>r.earner_id===r.recipient_id).length)
log('stemfragmenten',v.filter(x=>x[1].startsWith('stem')).length,'browserstem',v.filter(x=>x[1]==='BROWSERSTEM').length,'vragen waarbij stem niet op tijd klaar was',cut,'van',O.length)
log('verschil openen telefoons (ms, incl. bot-vertraging) max',Math.max(...sp))
log('FOUTEN',[...new Set(errs)]); await br.close()
