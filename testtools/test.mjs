// Bouwt de site voor de testserver, start die, draait een test en ruimt weer op.
//   node testtools/test.mjs pauze | uitpakken | intro | rondes | punten | avond | cadeaus | haper | echt | 3d
import { spawn, spawnSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
const HIER = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HIER, '..')
const soort = process.argv[2] || 'pauze'
if (!['pauze', 'uitpakken', 'intro', 'rondes', 'punten', 'avond', 'cadeaus', 'haper', 'echt', '3d'].includes(soort)) { console.log('Kies: pauze, uitpakken, intro, rondes, punten, avond, cadeaus, haper, echt of 3d'); process.exit(1) }
const PORT = process.env.PORT || '5055', URL_ = 'http://localhost:' + PORT, DIST = path.join(HIER, PORT === '5055' ? 'dist' : 'dist-' + PORT)
const node = (a, env = {}) => spawnSync(process.execPath, a, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } }).status
if (node(['node_modules/vite/bin/vite.js', 'build', '--outDir', DIST, '--emptyOutDir'], { VITE_SUPABASE_URL: URL_, VITE_SUPABASE_ANON_KEY: 'testkey' })) process.exit(1)
const server = spawn(process.execPath, [path.join(HIER, 'mock-server.mjs')], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PORT, DIST } })
await new Promise((ok, fout) => { server.stdout.on('data', d => String(d).includes('mock on') && ok()); server.on('exit', () => fout(new Error('Testserver start niet'))) })
server.removeAllListeners('exit')
let code
if (soort === 'punten') {
  const uit = path.join(HIER, 'punten.cjs')
  const { build } = await import('esbuild')
  await build({ entryPoints: [path.join(HIER, 'punten.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: uit, logLevel: 'error', define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: URL_, VITE_SUPABASE_ANON_KEY: 'k' }) } })
  code = node([uit], { PORT })
} else code = node(['pauze', 'uitpakken', 'intro', 'rondes'].includes(soort) ? [`testtools/${soort}.mjs`, ...process.argv.slice(3)] : ['testtools/hands.mjs', ...process.argv.slice(2)], { PORT })
server.kill(); process.exit(code ?? 1)
