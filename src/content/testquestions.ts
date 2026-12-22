import type { BoardTile, Question } from '../lib/types'

// =====================================================================
//  TESTVRAGEN – alleen voor een TESTSESSIE.
//  Geen enkele vraag, opdracht of melodie hieruit komt voor in het echte spel,
//  dus je kunt alles uitproberen zonder iets te verklappen.
// =====================================================================
let n = 0
const q = (round_no: number, kind: Question['kind'], category: string, points: number, body: Question['body'], answer: Question['answer']): Question =>
  ({ round_no, sort: n++, kind, category, difficulty: 1, points, body, answer })
const mc = (r: number, c: string, text: string, options: string[], correct: number, points = 1) => q(r, 'mc', c, points, { text, options }, { correct, display: options[correct] })
const buzz = (r: number, c: string, text: string, accept: string[], points = 2) => q(r, 'buzzer', c, points, { text }, { accept, display: accept[0] })
const wager = (r: number, c: string, text: string, options: string[], correct: number) => q(r, 'wager', c, 0, { text, options, wagers: [1, 2, 3, 5] }, { correct, display: options[correct] })
const song = (file: string, artist: string[], title: string[]) => q(4, 'music', 'Testmelodie', 1, { text: 'Welke melodie hoor je?', audio: `media/test/${file}.mp3` }, { artist, title, display: `${artist[0]} – ${title[0]}` })
const who = (hints: string[], accept: string[]) => q(6, 'hints', 'Wie ben ik?', 1, { text: 'Wie ben ik?', hints }, { accept, display: accept[0] })
const mission = (text: string) => q(3, 'mission', 'Opdracht', 3, { text }, {})

const K = { rood: '#d62828', blauw: '#1f6fd1', groen: '#2a9d48', geel: '#f2c230', paars: '#7b3fb8', oranje: '#f07b1a', roze: '#e85d9e' }
const BOARD: BoardTile[] = [
  { emoji: '🍎', label: 'appel', color: K.groen }, { emoji: '🚀', label: 'raket', color: K.rood }, { emoji: '🐘', label: 'olifant', color: K.blauw },
  { emoji: '🎈', label: 'ballon', color: K.geel }, { emoji: '✂️', label: 'schaar', color: K.paars },
  { emoji: '🦁', label: 'leeuw', color: K.oranje }, { emoji: '🍩', label: 'donut', color: K.roze }, { emoji: '⏰', label: 'wekker', color: K.groen },
  { emoji: '🐧', label: 'pinguïn', color: K.rood }, { emoji: '🎺', label: 'trompet', color: K.blauw },
  { emoji: '🌵', label: 'cactus', color: K.geel }, { emoji: '🐢', label: 'schildpad', color: K.roze }, { emoji: '🔨', label: 'hamer', color: K.paars },
  { emoji: '🚜', label: 'tractor', color: K.oranje }, { emoji: '🍉', label: 'watermeloen', color: K.blauw },
]

export const TEST_QUESTIONS: Question[] = [
  mc(1, 'Test', 'Hoeveel wielen heeft een driewieler?', ['2', '3', '4', '5'], 1),
  mc(1, 'Test', 'Welk dier zegt "boe"?', ['Kip', 'Schaap', 'Koe', 'Geit'], 2),
  mc(1, 'Test', 'Welke kleur heeft een rijpe citroen?', ['Geel', 'Blauw', 'Paars', 'Zwart'], 0),
  mc(1, 'Test', 'Hoeveel dagen heeft een week?', ['5', '6', '8', '7'], 3),

  q(2, 'board', 'Geheugen', 0, { text: 'Onthoud zo veel mogelijk!', board: BOARD, seconds: 15 }, {}),
  mc(2, 'Geheugen', 'Welke kleur had de tegel met de olifant?', ['Rood', 'Blauw', 'Geel', 'Roze'], 1),
  mc(2, 'Geheugen', 'Hoeveel dieren waren er te zien?', ['2', '3', '4', '5'], 2),
  mc(2, 'Geheugen', 'Wat stond er direct onder de raket?', ['Donut', 'Leeuw', 'Wekker', 'Cactus'], 0),

  song('01', ['James Pierpont', 'Pierpont', 'Kerstliedje', 'Traditioneel'], ['Jingle Bells']),
  song('02', ['Beethoven', 'Ludwig van Beethoven'], ['Ode aan de vreugde', 'Ode an die Freude', 'Alle Menschen werden Brüder', 'Ode to Joy']),
  song('03', ['Franz Xaver Gruber', 'Gruber', 'Kerstliedje', 'Traditioneel'], ['Stille Nacht', 'Silent Night']),
  song('04', ['Beethoven', 'Ludwig van Beethoven'], ['Für Elise', 'Fur Elise']),

  buzz(5, 'Test', 'Welke dag komt er na maandag?', ['Dinsdag']),
  buzz(5, 'Test', 'Hoeveel is 2 + 2?', ['4', 'vier']),
  buzz(5, 'Test', 'Welk dier geeft melk en staat in de wei?', ['Koe', 'Een koe']),
  buzz(5, 'Test', 'Wat is het tegenovergestelde van warm?', ['Koud']),

  mission('TEST: laat iemand het woord "televisie" zeggen.'),
  mission('TEST: laat iemand jouw telefoon aanwijzen.'),
  mission('TEST: laat iemand tot drie tellen.'),
  mission('TEST: laat iemand zijn of haar duim opsteken.'),

  who(['Ik leef in een oceaan.', 'Ik ben geel.', 'Ik heb vierkante vormen.', 'Mijn huis is een ananas.', 'Mijn beste vriend is Patrick.'], ['SpongeBob', 'SpongeBob SquarePants', 'Sponge Bob']),
  who(['Ik ben klein en wit.', 'Mijn naam is kort.', 'Ik ben een konijntje.', 'Dick Bruna heeft mij getekend.', 'Mijn naam rijmt op "pijntje".'], ['Nijntje', 'Miffy']),

  wager(7, 'Dieren', 'Hoeveel poten heeft een hond?', ['2', '4', '6', '8'], 1),
  wager(7, 'Rekenen', 'Hoeveel is 10 × 10?', ['10', '20', '100', '1000'], 2),

  mc(8, 'Test', 'Waar slaap je meestal in?', ['Bad', 'Bed', 'Bus', 'Boom'], 1, 2),
  buzz(8, 'Test', 'Welke maand komt er na januari?', ['Februari'], 3),
  q(8, 'open', 'Test', 3, { text: 'In welk land liggen Amsterdam en Utrecht?' }, { accept: ['Nederland', 'Holland'], display: 'Nederland' }),
  wager(8, 'Laatste inzet', 'Welke vorm heeft een voetbal?', ['Vierkant', 'Driehoek', 'Bol', 'Kegel'], 2),
]
