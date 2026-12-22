// Haalt video, stem en muziek vooraf binnen op de tv, zodat een hapering in het internet
// de presentator of een muziekfragment niet kan onderbreken.
const blobs = new Map<string, string>()

export async function preload(urls: string[]) {
  const todo = [...new Set(urls)].filter(u => !blobs.has(u))
  const work = async () => {
    for (let u = todo.shift(); u; u = todo.shift()) {
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(u)
          if (!r.ok) break
          blobs.set(u, `${URL.createObjectURL(await r.blob())}#${u.split('/').slice(-2).join('/')}`)
          break
        } catch { await new Promise(r => setTimeout(r, 2000)) }
      }
    }
  }
  await Promise.all([work(), work(), work()])
}
/** Het vooraf geladen bestand, of anders gewoon het adres zelf. */
export const cached = (url: string) => blobs.get(url) ?? url
