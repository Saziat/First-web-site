// Plan-generation and date helpers (ported from ielts-roadmap.html)
import { WEEKS, type Phase } from '../data/weeks'

export const TOTAL = 150
export const PHASE_RANGE: Record<Phase, [number, number]> = { f: [1, 56], b: [57, 84], i: [85, 150] }

export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

export const weekOf = (day: number) => Math.min(20, Math.max(1, Math.ceil(day / 7)))
export const phaseOf = (w: number): Phase => (w <= 8 ? 'f' : w <= 12 ? 'b' : 'i')
export const clampDay = (d: number) => Math.max(1, Math.min(TOTAL, d))

export function todayNum(start: string): number {
  const s = new Date(start + 'T00:00:00')
  const t = new Date()
  t.setHours(0, 0, 0, 0)
  return Math.round((t.getTime() - s.getTime()) / 864e5) + 1
}

export function dayDate(start: string, day: number): Date {
  const d = new Date(start + 'T12:00:00')
  d.setDate(d.getDate() + day - 1)
  return d
}

export function fmtDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function examDaysLeft(exam: string): number | null {
  if (!exam) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.ceil((new Date(exam + 'T00:00:00').getTime() - today.getTime()) / 864e5)
}

export type Block = { k: string; min: number; task: string; src: string[]; fix?: number }

export function blocksFor(day: number): Block[] {
  const w = weekOf(day)
  const W = WEEKS[w - 1]!
  const p = phaseOf(w)
  const dow = ((day - 1) % 7) + 1
  if (dow === 7) {
    if (w >= 17) {
      return [
        { k: 'Full mock test', min: 160, fix: 1, task: 'Listening 30 + Reading 60 + Writing 60 - real exam-er moto, ek bosha-y, shomoy dhore', src: ['bci', 'ielts'] },
        { k: 'Speaking mock', min: 15, fix: 1, task: 'Part 1-3 phone-e record koro, pore shuno', src: ['ytadv', 'liz'] },
        { k: 'Error analysis', min: 45, fix: 1, task: 'Prottek bhul-er karon likho. Score "Mock" section-e log koro (Progress page)', src: [] },
      ]
    }
    return [
      { k: 'Weekly revision', min: 45, task: "Ei shoptah-er grammar, vocab ar bhul notebook theke revise. Anki/Quizlet review.", src: ['anki', 'quiz'] },
      { k: 'Speaking compare', min: 20, task: 'Ei shoptah-er ekta record shuno, ager shoptah-er shathe compare koro.', src: [] },
      { k: 'Writing rewrite', min: 30, task: 'Ei shoptah-er sob cheye kharap likha ta bhul theke shuddho kore abar lekho. Sombhob hole kauke dekhao.', src: ['ht'] },
      { k: 'Light listening / reading', min: 30, task: W.l || 'Moja-r kichu shuno ba poro - 6 Minute English, news.', src: ['bbc', 'voa'] },
      { k: 'Next week plan', min: 10, task: 'Ager din-e dekhe nao porer shoptah-er topic. Weekly checkpoint (Roadmap page) tick koro.', src: [] },
    ]
  }
  if (p === 'f') {
    return [
      { k: 'Grammar', min: 40, task: W.gr + '. Learn -> 10 ta nijer sentence banao.', src: ['bc', 'bbc', 'engvid', 'ytg'] },
      { k: 'Vocabulary', min: 25, task: '10 ta notun word (' + W.vo + '): meaning + uccharon + nijer sentence. Ager din-er word revise.', src: ['anki', 'quiz'] },
      { k: 'Listening', min: 30, task: w <= 4 ? 'Dhire bola English shuno (VOA / BBC beginner). Subtitle/transcript shoho -> subtitle chara.' : 'BBC 6 Minute English, transcript dekhe shuno -> abar shuno.', src: w <= 4 ? ['voa', 'bbc'] : ['yt6', 'bbc'] },
      { k: 'Reading', min: 15, task: 'Ekta chhoto text poro. Notun word underline kore note koro. (News in Levels: Level ' + (w <= 4 ? '1' : w <= 6 ? '2' : '3') + ')', src: ['nil', 'bc'] },
      { k: 'Speaking', min: 20, task: W.sp + '. Phone-e record koro -> shuno -> bhul dhoro.', src: ['ht'] },
      { k: 'Writing', min: 20, task: W.wr + '. Poroer din bhul sudhrao.', src: [] },
    ]
  }
  if (p === 'b') {
    return [
      { k: 'Grammar', min: 30, task: W.gr, src: ['bc', 'buddy', 'engvid'] },
      { k: 'Vocabulary', min: 20, task: '10-12 ta word (' + W.vo + '). Collocation soho nijer sentence.', src: ['anki'] },
      { k: 'Listening', min: 35, task: W.l || '', src: ['yt6', 'bci'] },
      { k: 'Reading', min: 25, task: W.r || '', src: ['nil', 'liz', 'bci'] },
      { k: 'Writing', min: 25, task: W.wr, src: ['liz', 'adv'] },
      { k: 'Speaking', min: 15, task: W.sp + '. Record koro.', src: ['ytliz'] },
    ]
  }
  return [
    { k: 'Listening', min: 35, task: W.l || '', src: ['bci', 'liz', 'yte2'] },
    { k: 'Reading', min: 35, task: W.r || '', src: ['bci', 'liz', 'yte2'] },
    { k: 'Writing', min: 40, task: W.wr, src: ['liz', 'adv', 'sim'] },
    { k: 'Speaking', min: 25, task: W.sp, src: ['liz', 'ytadv', 'ht'] },
    { k: 'Vocab + Error log', min: 15, task: 'Topic word: ' + W.vo + '. Nijer bhul-er list update. ' + W.gr, src: ['anki'] },
  ]
}

export const scaled = (min: number, fix: number | undefined, mult: number) => (fix ? min : Math.max(5, Math.round((min * mult) / 5) * 5))

// Calendar-based streak (from the 90-day planner): count back-to-back study dates ending today/yesterday
export function calendarStreak(dates: string[]): number {
  const unique = [...new Set(dates)].sort()
  let streak = 0
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  let cursor = new Date(today)
  if (!unique.includes(ymd(cursor))) cursor.setDate(cursor.getDate() - 1)
  for (const d of [...unique].reverse()) {
    if (d === ymd(cursor)) {
      streak++
      cursor.setDate(cursor.getDate() - 1)
    } else if (new Date(d + 'T12:00:00') < cursor) {
      break
    }
  }
  return streak
}

// Day-plan streak: consecutive completed days counting back from the current day
export function planStreak(days: Record<number, boolean>, todayN: number): number {
  let d = Math.min(TOTAL, Math.max(1, todayN))
  if (!days[d]) d--
  let n = 0
  while (d >= 1 && days[d]) {
    n++
    d--
  }
  return n
}

export function bandRound(a: number): number {
  const f = Math.floor(a)
  const r = a - f
  return f + (r < 0.25 ? 0 : r < 0.75 ? 0.5 : 1)
}

export const fmtClock = (s: number) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
