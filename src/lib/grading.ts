// Automatisch nakijken van open antwoorden: hoofdletters, accenten, lidwoorden
// en kleine typfouten worden genegeerd. De quizmaster kan altijd overrulen.
const NUMS = 'nul een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien twintig'.split(' ')
const plain = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
export function norm(s: string): string {
  const n = NUMS.indexOf(plain(s).replace(/[^a-z]/g, ''))
  if (n >= 0 && !/\d/.test(s)) return String(n)   // "vier" telt als "4"
  return plain(s)
    .replace(/&/g, ' en ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(de|het|een|the|a|an|van|der|den)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
function lev(a: string, b: string): number {
  const m = a.length, n = b.length
  if (!m) return n; if (!n) return m
  let prev = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[n]
}
export function matches(given: string | undefined, accepted: string[] | undefined): boolean {
  const g = norm(given || '')
  if (!g || !accepted?.length) return false
  return accepted.some(a => {
    const t = norm(a)
    if (!t) return false
    if (g === t) return true
    if (t.length >= 5 && (g.includes(t) || (g.length >= 5 && t.includes(g) && g.length >= t.length * 0.6))) return true
    // kort antwoord in een zinnetje ("ik denk de koe"), maar niet als iemand meerdere getallen gokt
    const words = g.split(' ')
    if (t.length >= 2 && words.length <= 5 && !/^\d+$/.test(t) && ` ${g} `.includes(` ${t} `)) return true
    if (/^\d+$/.test(t) && words.filter(w => /^\d+$/.test(w)).length === 1 && words.includes(t)) return true
    if (/^\d+$/.test(t)) return false   // bij getallen en jaartallen geldt geen typfoutmarge
    const tol = t.length > 10 ? 2 : t.length > 4 ? 1 : 0
    return lev(g, t) <= tol
  })
}
