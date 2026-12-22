export interface RoundMeta { no: number; name: string; tagline: string; explain: string[] }

export const ROUNDS: RoundMeta[] = [
  { no: 1, name: 'DE ALLESWETER', tagline: 'Algemene kennis',
    explain: ['Vijftien vragen uit alle hoeken.', 'Kies op je telefoon één van de vier antwoorden.', 'Eén antwoord per vraag – twijfel kost tijd!'] },
  { no: 2, name: 'HET GEHEUGEN', tagline: 'Kijk. Onthoud. Vergeet niets.',
    explain: ['Op tv verschijnt een bord vol voorwerpen.', 'Je hebt 30 seconden om alles te onthouden.', 'Daarna volgen de vragen op je telefoon.'] },
  { no: 3, name: 'DE SABOTEUR', tagline: 'Iedereen heeft een geheim',
    explain: ['Je krijgt een geheime opdracht op je telefoon.', 'Voer hem ongemerkt uit tijdens de volgende rondes.', 'Vlak voor de finale volgt de ontknoping!'] },
  { no: 4, name: 'RAAD DE HIT', tagline: 'De muziekquiz',
    explain: ['Luister naar het fragment.', 'Vul de artiest én de titel in.', 'Beide goed? Dan krijg je bonuspunten.'] },
  { no: 5, name: 'DE SNELSTE', tagline: 'Wie drukt het eerst?',
    explain: ['Druk zo snel mogelijk op de grote knop.', 'Wie het eerst drukt, mag antwoorden.', 'Fout? Dan gaat de beurt naar de volgende.'] },
  { no: 6, name: 'WIE BEN IK?', tagline: 'Hint na hint',
    explain: ['Er verschijnen steeds meer hints.', 'Hoe eerder je het juiste antwoord geeft,', 'hoe meer punten je verdient. Je hebt één poging!'] },
  { no: 7, name: 'ALLES OF NIETS', tagline: 'Durf jij in te zetten?',
    explain: ['Kies eerst je inzet: 1, 2, 3 of 5 punten.', 'Pas als iedereen gekozen heeft, volgt de vraag.', 'Goed = inzet gewonnen. Fout = inzet kwijt.'] },
  { no: 8, name: 'DE GROTE FINALE', tagline: 'Alles komt samen',
    explain: ['Moeilijke vragen, snelheid en een laatste inzet.', 'De laatste punten en cadeaurechten liggen klaar.', 'Wie wint De Bondgenoten – Kersteditie 2026?'] },
]
/** Ronde waarin de geheime opdrachten worden uitgedeeld. */
export const MISSION_ROUND = 3
export const roundMeta = (n?: number | null) => ROUNDS.find(r => r.no === n)

export const KIND_LABEL: Record<string, string> = {
  mc: 'Meerkeuze', open: 'Open vraag', music: 'Muziekfragment', buzzer: 'Snelheidsvraag (buzzer)',
  hints: 'Wie ben ik? (hints)', wager: 'Alles of niets (inzet)', board: 'Geheugenbord', mission: 'Geheime opdracht',
}

export const CARD_INFO: Record<string, { name: string; text: string; target: boolean; icon: string }> = {
  JOKER:          { name: 'JOKER',          icon: '🃏', target: false, text: 'Je krijgt één extra cadeautjesrecht.' },
  SABOTAGE:       { name: 'SABOTAGE',       icon: '💣', target: true,  text: 'Een andere speler krijgt bij zijn volgende punten maar de helft.' },
  DUBBELSPEL:     { name: 'DUBBELSPEL',     icon: '✖️2', target: false, text: 'Je volgende punten tellen dubbel.' },
  BONDGENOOT:     { name: 'BONDGENOOT',     icon: '🤝', target: true,  text: 'Wijs een bondgenoot aan: die krijgt jouw volgende punten óók.' },
  ALLES_OF_NIETS: { name: 'ALLES OF NIETS', icon: '🎲', target: false, text: 'Bij de volgende inzetvraag mag je 10 punten inzetten.' },
  WISSEL:         { name: 'WISSEL',         icon: '🔄', target: true,  text: 'Neem een open cadeautjesrecht over van een andere speler.' },
}
