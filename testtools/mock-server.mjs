// Lokale test-backend: PGlite (echte Postgres in WASM) + mini-PostgREST + statische site.
import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const HIER = path.dirname(fileURLToPath(import.meta.url))

const PORT = +(process.env.PORT || 5055)
const DIST = process.env.DIST || path.join(HIER, 'dist')
const db = new PGlite({ extensions: { pgcrypto } })
await db.exec(`create role anon; create role authenticated; create publication supabase_realtime;`)
await db.exec(fs.readFileSync(path.join(HIER, '../supabase/schema.sql'), 'utf8'))
const fnArgs = {}
for (const r of (await db.query(`select p.proname, pg_get_function_identity_arguments(p.oid) a, p.proretset, pg_get_function_result(p.oid) res from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'bg_%'`)).rows) {
  fnArgs[r.proname] = { args: Object.fromEntries(r.a.split(',').filter(Boolean).map(s => { const [n, ...t] = s.trim().split(' '); return [n, t.join(' ')] })), set: r.proretset, res: r.res }
}
await db.exec('set role anon')
let q = Promise.resolve()
const run = (fn) => (q = q.then(fn, fn))  // serialiseer queries

let haper = 0   // kans dat een verzoek mislukt (slechte wifi); aan te zetten via /haper/0.1

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body))
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' }

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  let body = ''
  for await (const c of req) body += c
  if (u.pathname.startsWith('/haper/')) { haper = +u.pathname.split('/').pop() || 0; return send(res, 200, haper) }
  const dubbel = haper > 0 && !req.headers['x-test'] && Math.random() < haper / 3   // browser stuurt zelf nog een keer
  if (u.pathname.startsWith('/rest/') && !req.headers['x-test'] && Math.random() < haper) {
    if (Math.random() < .5) return req.socket.destroy()       // komt nooit aan
    res.writeHead = res.end = () => req.socket.destroy()      // wordt wel verwerkt, maar het antwoord raakt kwijt
  }
  try {
    if (u.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = u.pathname.split('/').pop()
      const meta = fnArgs[fn]; if (!meta) return send(res, 404, { message: 'no fn ' + fn })
      const args = body ? JSON.parse(body) : {}
      const names = Object.keys(args).filter(k => meta.args[k])
      const vals = names.map(k => (args[k] !== null && typeof args[k] === 'object') ? JSON.stringify(args[k]) : args[k])
      const call = `${fn}(${names.map((k, i) => `${k} => $${i + 1}::${meta.args[k]}`).join(', ')})`
      const sql = meta.set ? `select * from ${call}` : `select ${call} as v`
      const r = await run(() => db.query(sql, vals))
      if (dubbel) await run(() => db.query(sql, vals)).catch(() => {})
      if (meta.set) return send(res, 200, r.rows)
      if (meta.res === 'void') return send(res, 200, null)
      return send(res, 200, r.rows[0].v)
    }
    if (u.pathname.startsWith('/rest/v1/')) {
      const table = u.pathname.split('/').pop()
      const where = [], vals = []; let order = '', limit = ''
      for (const [k, v] of u.searchParams) {
        if (k === 'select') continue
        if (k === 'order') { const [c, d] = v.split('.'); order = ` order by ${c} ${d === 'desc' ? 'desc' : 'asc'}`; continue }
        if (k === 'limit') { limit = ` limit ${+v}`; continue }
        const m = v.match(/^eq\.(.*)$/); if (!m) return send(res, 400, { message: 'testserver kent dit filter niet: ' + v })
        { vals.push(m[1]); where.push(`${k}::text = $${vals.length}`) }
      }
      const r = await run(() => db.query(`select * from ${table}${where.length ? ' where ' + where.join(' and ') : ''}${order}${limit}`, vals))
      if ((req.headers.accept || '').includes('vnd.pgrst.object')) return send(res, r.rows.length ? 200 : 406, r.rows[0] ?? { message: 'none' })
      return send(res, 200, r.rows)
    }
    if (u.pathname.startsWith('/realtime')) { res.writeHead(404); return res.end() }
    let f = path.join(DIST, decodeURIComponent(u.pathname))
    if (u.pathname === '/' || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html')
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res)
  } catch (e) {
    send(res, 400, { message: String(e.message || e), code: 'P0001' })
  }
}).listen(PORT, () => console.log('mock on', PORT))
