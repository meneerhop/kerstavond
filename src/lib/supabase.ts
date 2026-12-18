import { createClient, SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = !!(url && key && !url.includes('jouw-project'))

export const sb: SupabaseClient = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 20 } },
})

const MESSAGES: Record<string, string> = {
  NOT_HOST: 'Geen toegang als quizmaster (verkeerde herstelcode).',
  BAD_TOKEN: 'Je telefoon is niet meer gekoppeld. Kies je bondje opnieuw.',
  BOND_TAKEN: 'Dit bondje is al door een ander toestel geclaimd. Vraag de quizmaster om het vrij te geven.',
  NO_GAME: 'Deze spelcode bestaat niet.',
  ALREADY: 'Je hebt al een antwoord ingestuurd.',
  CLOSED: 'Deze vraag is gesloten.',
  NOT_ACTIVE: 'Deze vraag is niet meer actief.',
  TIME_UP: 'De tijd is om!',
  PAUSED: 'Het spel staat op pauze.',
  LOCKED_OUT: 'Je mag bij deze vraag niet meer drukken.',
  BAD_WAGER: 'Deze inzet is niet toegestaan.',
  SELF_GIFT: 'Je mag nooit een cadeautje voor jezelf pakken!',
  RECIPIENT_FULL: 'Deze persoon heeft (bijna) al zijn cadeautjes. Kies iemand anders.',
  GIFTS_INFEASIBLE: 'Dit kan niet: dan klopt de cadeauverdeling niet meer (te weinig cadeautjes over of iemand zou voor zichzelf moeten kiezen).',
  NO_GIFTS_LEFT: 'Er zijn geen cadeautjes meer om te verdelen.',
  TARGET_NO_RIGHTS: 'Deze speler heeft geen open cadeaurecht om te ruilen.',
  NEED_TARGET: 'Kies eerst een andere speler.',
  NOT_OPEN: 'Dit recht is al gebruikt.',
  USED: 'Deze kaart is al gebruikt.',
}
export function errText(e: any): string {
  const m = String(e?.message || e || 'Onbekende fout')
  for (const k of Object.keys(MESSAGES)) if (m.includes(k)) return MESSAGES[k]
  if (m.includes('Failed to fetch') || m.includes('NetworkError')) return 'Geen verbinding. Controleer het internet.'
  return m
}

export async function rpc<T = any>(fn: string, args: Record<string, any> = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
