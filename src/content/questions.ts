import type { BoardTile, Question } from '../lib/types'

// =====================================================================
//  STANDAARD VRAGENBANK
//  Deze vragen worden bij iedere nieuwe spelsessie in de database gezet.
//  Tijdens het spel kun je ze aanpassen in het dashboard (tab Vragenbank).
//  Wil je ze blijvend wijzigen voor een volgende editie? Pas dit bestand aan,
//  of gebruik Exporteren/Importeren in de Vragenbank.
// =====================================================================

let sortN = 0
const mc = (round_no: number, category: string, text: string, options: string[], correct: number, points = 1, difficulty = 2): Question =>
  ({ round_no, sort: sortN++, kind: 'mc', category, difficulty, points, body: { text, options }, answer: { correct, display: options[correct] } })
const buzz = (round_no: number, category: string, text: string, accept: string[], points = 2): Question =>
  ({ round_no, sort: sortN++, kind: 'buzzer', category, difficulty: 2, points, body: { text }, answer: { accept, display: accept[0] } })
const open = (round_no: number, category: string, text: string, accept: string[], points = 2): Question =>
  ({ round_no, sort: sortN++, kind: 'open', category, difficulty: 3, points, body: { text }, answer: { accept, display: accept[0] } })
const wager = (round_no: number, category: string, text: string, options: string[], correct: number, wagers = [1, 2, 3, 5]): Question =>
  ({ round_no, sort: sortN++, kind: 'wager', category, difficulty: 3, points: 0, body: { text, options, wagers }, answer: { correct, display: options[correct] } })

// ---------------- RONDE 1 – DE ALLESWETER ----------------
const r1: Question[] = [
  mc(1, 'Algemene kennis', 'Hoeveel minuten zitten er in één etmaal?', ['1.200', '1.440', '1.600', '2.400'], 1),
  mc(1, 'Sport', 'In welk jaar werd Nederland Europees kampioen voetbal?', ['1974', '1988', '1992', '2000'], 1),
  mc(1, 'Televisie', 'Welk programma won de Gouden Televizier-Ring 2026?', ['Wie is de Mol?', 'Boer zoekt Vrouw', 'De Bondgenoten', 'Heel Holland Bakt'], 2),
  mc(1, 'Films', 'Welke film won de Oscar voor beste film in 1998?', ['Titanic', 'Good Will Hunting', 'L.A. Confidential', 'As Good as It Gets'], 0),
  mc(1, 'Muziek', 'Uit welk land komt de band ABBA?', ['Noorwegen', 'Denemarken', 'Zweden', 'Finland'], 2),
  mc(1, 'Geschiedenis', 'In welk jaar viel de Berlijnse Muur?', ['1987', '1989', '1991', '1993'], 1),
  mc(1, 'Aardrijkskunde', 'Wat is de hoofdstad van Australië?', ['Sydney', 'Melbourne', 'Canberra', 'Perth'], 2),
  mc(1, 'Wetenschap', 'Wat is het scheikundige symbool van goud?', ['Go', 'Gd', 'Ag', 'Au'], 3),
  mc(1, 'Nederland', 'Hoeveel provincies heeft Nederland?', ['10', '11', '12', '13'], 2),
  mc(1, 'Entertainment', 'Hoe heet de sneeuwpop in de film Frozen?', ['Sven', 'Olaf', 'Kristoff', 'Hans'], 1),
  mc(1, 'Kerst', 'Uit welk land komt de traditie van de kerstboom in huis oorspronkelijk?', ['Duitsland', 'Engeland', 'Zweden', 'Verenigde Staten'], 0),
  mc(1, 'Algemene kennis', 'Hoeveel rendieren trekken traditioneel de slee van de Kerstman (zonder Rudolf)?', ['6', '7', '8', '9'], 2),
  mc(1, 'Aardrijkskunde', 'Wat is de langste rivier van Europa?', ['Donau', 'Rijn', 'Wolga', 'Dnjepr'], 2),
  mc(1, 'Wetenschap', 'Welke planeet staat het dichtst bij de zon?', ['Venus', 'Mercurius', 'Mars', 'Aarde'], 1),
  mc(1, 'Nederland', 'Wat is het hoogste punt van Europees Nederland?', ['Vaalserberg', 'Amerongse Berg', 'Posbank', 'Sint-Pietersberg'], 0),
]

// ---------------- RONDE 2 – HET GEHEUGEN ----------------
// 5 kolommen x 4 rijen, van links naar rechts gelezen.
const C = { rood: '#d62828', blauw: '#1f6fd1', groen: '#2a9d48', geel: '#f2c230', paars: '#7b3fb8', oranje: '#f07b1a', roze: '#e85d9e' }
export const MEMORY_BOARD: BoardTile[] = [
  { emoji: '🚗', label: 'auto', color: C.rood },      { emoji: '🕰️', label: 'klok', color: C.blauw },
  { emoji: '🎄', label: 'kerstboom', color: C.geel }, { emoji: '🐶', label: 'hond', color: C.groen },
  { emoji: '☕', label: 'koffiekop', color: C.paars },
  { emoji: '🎁', label: 'cadeau', color: C.oranje },   { emoji: '⚽', label: 'voetbal', color: C.roze },
  { emoji: '🐈', label: 'kat', color: C.blauw },       { emoji: '🎸', label: 'gitaar', color: C.groen },
  { emoji: '🍕', label: 'pizza', color: C.rood },
  { emoji: '🚲', label: 'fiets', color: C.geel },      { emoji: '🦊', label: 'vos', color: C.paars },
  { emoji: '⛄', label: 'sneeuwpop', color: C.rood },  { emoji: '📱', label: 'telefoon', color: C.oranje },
  { emoji: '🐟', label: 'vis', color: C.geel },
  { emoji: '🍌', label: 'banaan', color: C.blauw },    { emoji: '🔑', label: 'sleutel', color: C.groen },
  { emoji: '🐴', label: 'paard', color: C.roze },      { emoji: '🎅', label: 'kerstman', color: C.paars },
  { emoji: '☂️', label: 'paraplu', color: C.oranje },
]
const r2: Question[] = [
  { round_no: 2, sort: sortN++, kind: 'board', category: 'Geheugen', difficulty: 2, points: 0,
    body: { text: 'Onthoud zo veel mogelijk!', board: MEMORY_BOARD, seconds: 30 }, answer: {} },
  mc(2, 'Geheugen', 'Welke kleur had de tegel met de auto?', ['Rood', 'Blauw', 'Groen', 'Geel'], 0),
  mc(2, 'Geheugen', 'Welk voorwerp stond direct rechts naast de klok?', ['Auto', 'Kerstboom', 'Hond', 'Cadeau'], 1),
  mc(2, 'Geheugen', 'Hoeveel dieren waren er te zien?', ['3', '4', '5', '6'], 2),
  mc(2, 'Geheugen', 'Welke kleur had de tegel met de kerstman?', ['Rood', 'Groen', 'Paars', 'Oranje'], 2),
  mc(2, 'Geheugen', 'Wat stond er in de hoek rechtsonder?', ['Kerstman', 'Paraplu', 'Sleutel', 'Paard'], 1),
  mc(2, 'Geheugen', 'Hoeveel gele tegels waren er?', ['2', '3', '4', '5'], 1),
  mc(2, 'Geheugen', 'Wat stond er direct onder de koffiekop?', ['Gitaar', 'Vis', 'Pizza', 'Telefoon'], 2),
  mc(2, 'Geheugen', 'Welke kleur had de tegel met de sneeuwpop?', ['Blauw', 'Rood', 'Geel', 'Roze'], 1),
]

// ---------------- RONDE 3 – RAAD DE HIT ----------------
// Zet je eigen fragmenten (mp3, ±15 sec) in public/media/muziek/ met deze bestandsnamen,
// of pas het pad aan in de Vragenbank. Zonder bestand kun je het nummer ook zelf afspelen.
const song = (n: number, artist: string[], title: string[]): Question => ({
  round_no: 3, sort: sortN++, kind: 'music', category: 'Muziek', difficulty: 2, points: 1,
  body: { text: 'Welke hit hoor je?', audio: `media/muziek/${String(n).padStart(2, '0')}.mp3` },
  answer: { artist, title, display: `${artist[0]} – ${title[0]}` },
})
const r3: Question[] = [
  song(1, ['Mariah Carey'], ['All I Want for Christmas Is You', 'All I Want for Christmas']),
  song(2, ['Wham!', 'Wham', 'George Michael'], ['Last Christmas']),
  song(3, ['André Hazes', 'Andre Hazes', 'Hazes'], ['Zij gelooft in mij']),
  song(4, ['Queen', 'Freddie Mercury'], ['Bohemian Rhapsody']),
  song(5, ['Doe Maar'], ['Is dit alles']),
  song(6, ['Snollebollekes'], ['Links rechts', 'Links rechts ik ga naar links']),
  song(7, ['Michael Bublé', 'Michael Buble', 'Bublé'], ["It's Beginning to Look a Lot Like Christmas", 'Beginning to look a lot like christmas']),
  song(8, ['Marco Borsato', 'Borsato'], ['Rood']),
  song(9, ['Ed Sheeran'], ['Shape of You']),
  song(10, ['Guus Meeuwis', 'Guus Meeuwis & Vagant'], ['Het is een nacht', "Het is een nacht (levensecht)"]),
]

// ---------------- RONDE 4 – DE SNELSTE ----------------
const r4: Question[] = [
  buzz(4, 'Aardrijkskunde', 'Wat is de hoofdstad van Italië?', ['Rome']),
  buzz(4, 'Natuur', 'Hoeveel poten heeft een spin?', ['8', 'acht']),
  buzz(4, 'Rekenen', 'Hoeveel is 7 × 8?', ['56']),
  buzz(4, 'Algemene kennis', 'Welke kleur krijg je als je blauw en geel mengt?', ['Groen']),
  buzz(4, 'Aardrijkskunde', 'Wat is het grootste land ter wereld?', ['Rusland']),
  buzz(4, 'Aardrijkskunde', 'In welke stad staat de Eiffeltoren?', ['Parijs']),
  buzz(4, 'Algemene kennis', 'Hoeveel dagen heeft een schrikkeljaar?', ['366']),
  buzz(4, 'Kerst', 'Hoe heet het rendier met de rode neus?', ['Rudolf', 'Rudolph']),
  buzz(4, 'Sport', 'Welke voetbalclub speelt haar thuiswedstrijden in de Johan Cruijff ArenA?', ['Ajax']),
  buzz(4, 'Rekenen', 'Wat is het kleinste getal dat deelbaar is door 2, 3 én 4?', ['12', 'twaalf']),
  buzz(4, 'Wetenschap', 'Welke planeet wordt de rode planeet genoemd?', ['Mars']),
  buzz(4, 'Rekenen', 'Hoeveel seconden zitten er in een uur?', ['3600', '3.600']),
]

// ---------------- RONDE 5 – DE SABOTEUR ----------------
const mission = (text: string, points = 3): Question =>
  ({ round_no: 5, sort: sortN++, kind: 'mission', category: 'Opdracht', difficulty: 2, points, body: { text }, answer: {} })
const r5: Question[] = [
  mission('Zorg dat iemand anders het woord "kerstboom" uitspreekt.'),
  mission('Laat iemand een (stukje van een) liedje zingen.'),
  mission('Laat iemand hardop lachen.'),
  mission('Zorg dat iemand de kleur "paars" noemt.'),
  mission('Laat iemand jou vragen hoe laat het is.'),
  mission('Zorg dat iemand anders opstaat van zijn of haar stoel.'),
  mission('Laat iemand het woord "cadeautje" zeggen.'),
  mission('Krijg iemand zover dat hij of zij een high five met je doet.'),
  mission('Laat iemand een kerstfilm noemen.'),
  mission('Zorg dat iemand jouw naam zegt in een vraag aan jou.'),
]

// ---------------- RONDE 6 – WIE BEN IK? ----------------
const who = (hints: string[], accept: string[], points = 1): Question =>
  ({ round_no: 6, sort: sortN++, kind: 'hints', category: 'Wie ben ik?', difficulty: 2, points, body: { text: 'Wie ben ik?', hints }, answer: { accept, display: accept[0] } })
const r6: Question[] = [
  who(['Ik ben een Nederlandse televisiepersoonlijkheid.', 'Ik ben in 1964 geboren in Hilversum.', 'Mijn broer bouwde een groot televisie-imperium op.', 'Er is een tijdschrift naar mijn voornaam vernoemd.', 'Ik presenteerde jarenlang Miljoenenjacht en Ik hou van Holland.'],
    ['Linda de Mol', 'Linda']),
  who(['Ik ben een sporter.', 'Ik ben in 1997 in België geboren.', 'Mijn vader deed dezelfde sport op het hoogste niveau.', 'Mijn eerste wereldtitel won ik in 2021 in Abu Dhabi.', 'Ik rijd in de Formule 1.'],
    ['Max Verstappen', 'Verstappen']),
  who(['Ik ben een fictief figuur.', 'Ik werk maar één nacht per jaar.', 'Volgens de verhalen woon ik op de Noordpool.', 'Ik draag een rood pak en heb een witte baard.', 'Mijn slee wordt getrokken door rendieren.'],
    ['De Kerstman', 'Kerstman', 'Santa Claus', 'Santa']),
  who(['Ik ben een sportlegende.', 'Ik ben in 1947 in Amsterdam geboren.', 'Ik speelde met rugnummer 14.', 'Er is een beroemde draai naar mij vernoemd.', 'Het stadion van Ajax draagt mijn naam.'],
    ['Johan Cruijff', 'Cruijff', 'Johan Cruyff', 'Cruyff']),
  who(['Ik ben een kunstenaar.', 'Ik ben in 1853 in Zundert geboren.', 'Tijdens mijn leven verkocht ik bijna niets.', 'Ik schilderde zonnebloemen en een sterrennacht.', 'In Amsterdam staat een museum met mijn naam.'],
    ['Vincent van Gogh', 'Van Gogh', 'Vincent']),
]

// ---------------- RONDE 7 – ALLES OF NIETS ----------------
const r7: Question[] = [
  wager(7, 'Wetenschap', 'Hoeveel botten heeft een volwassen mens?', ['186', '206', '226', '256'], 1),
  wager(7, 'Geschiedenis', 'In welk jaar konden Nederlanders voor het eerst met euromunten en -biljetten betalen?', ['1999', '2000', '2001', '2002'], 3),
  wager(7, 'Aardrijkskunde', 'Wat is de grootste oceaan ter wereld?', ['Atlantische Oceaan', 'Indische Oceaan', 'Stille Oceaan', 'Noordelijke IJszee'], 2),
  wager(7, 'Aardrijkskunde', 'Aan hoeveel landen grenst Duitsland?', ['7', '8', '9', '10'], 2),
]

// ---------------- RONDE 8 – DE GROTE FINALE ----------------
const r8: Question[] = [
  mc(8, 'Wetenschap', 'Welk element heeft atoomnummer 1?', ['Helium', 'Waterstof', 'Zuurstof', 'Koolstof'], 1, 2, 3),
  buzz(8, 'Televisie', 'Wie presenteert De Bondgenoten?', ['Jan Versteegh', 'Versteegh'], 3),
  mc(8, 'Aardrijkskunde', 'Wat is de hoofdstad van Canada?', ['Toronto', 'Vancouver', 'Montreal', 'Ottawa'], 3, 2, 3),
  buzz(8, 'Rekenen', 'Wat is de wortel van 144?', ['12', 'twaalf'], 3),
  open(8, 'Kunst', 'Welke Nederlandse schilder maakte De Nachtwacht?', ['Rembrandt', 'Rembrandt van Rijn'], 3),
  mc(8, 'Muziek', 'Hoeveel symfonieën voltooide Beethoven?', ['7', '9', '11', '12'], 1, 2, 3),
  buzz(8, 'Kerst', 'In welke maand begint de astronomische winter?', ['December'], 3),
  wager(8, 'Laatste inzet', 'Hoeveel tekens mocht een tweet oorspronkelijk maximaal bevatten?', ['100', '140', '160', '280'], 1, [1, 2, 3, 5]),
]

export const DEFAULT_QUESTIONS: Question[] = [...r1, ...r2, ...r3, ...r4, ...r5, ...r6, ...r7, ...r8]
