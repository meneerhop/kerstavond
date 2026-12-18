// Automatisch nakijken van open antwoorden: hoofdletters, accenten, lidwoorden
// en kleine typfouten worden genegeerd. De quizmaster kan altijd overrulen.
export function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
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
    const tol = t.length > 10 ? 2 : t.length > 4 ? 1 : 0
    return lev(g, t) <= tol
  })
}
