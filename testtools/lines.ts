import { allLines, voiceKey } from '../src/lib/speech'
import { DEFAULT_QUESTIONS } from '../src/content/questions'
import { TEST_QUESTIONS } from '../src/content/testquestions'
import fs from 'fs'
const l = allLines([...DEFAULT_QUESTIONS, ...TEST_QUESTIONS] as any, ['John','Diana','Dieuwertje','Mitchell'])
fs.writeFileSync('testtools/lines.json', JSON.stringify(l.map(t => ({ k: voiceKey(t), t }))))
console.log(l.length, new Set(l.map(voiceKey)).size, l.join('').length)
