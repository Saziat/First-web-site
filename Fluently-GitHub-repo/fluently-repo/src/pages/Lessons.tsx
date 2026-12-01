// Foundation lessons: searchable 90-day lesson grid (from the 90-day planner)
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { Bar, Empty, SectionCard, Stat } from '../components/bits'
import { TOPICS } from '../data/lessons'
import { calendarStreak, dayDate, fmtDate } from '../lib/plan'
import { Checkbox } from '../lib/shadcn/checkbox'
import { Input } from '../lib/shadcn/input'
import { NativeSelect } from '../lib/shadcn/native-select'

export default function Lessons() {
  const { s, toggleLesson } = usePlanner()
  const [q, setQ] = useState('')
  const [month, setMonth] = useState('all')
  const [status, setStatus] = useState('all')

  const monthFor = (i: number) => (i < 30 ? 1 : i < 60 ? 2 : 3)

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase()
    return TOPICS.map((t, i) => ({ t, n: i + 1, month: monthFor(i), done: s.lessons.includes(i + 1) })).filter(({ t, n, month: m, done }) => {
      const hay = [...t, `day ${n}`, `month ${m}`, dayDate(s.start, n).toDateString()].join(' ').toLowerCase()
      if (month !== 'all' && String(m) !== month) return false
      if (status === 'done' && !done) return false
      if (status === 'todo' && done) return false
      if (query && !hay.includes(query)) return false
      return true
    })
  }, [q, month, status, s.lessons, s.start])

  const doneCount = s.lessons.length
  const shownDone = filtered.filter((x) => x.done).length
  const streak = calendarStreak(s.streakDates)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={`${doneCount} / ${TOPICS.length}`} label="Lessons completed" />
        <Stat value={streak} label="Current streak" sub="days, tracked in this browser" />
        <Stat value={doneCount >= TOPICS.length ? 'Ready' : `Month ${monthFor(doneCount)}`} label="Current phase" sub={doneCount >= 60 ? 'Pre-IELTS foundation' : doneCount >= 30 ? 'Communication & paragraphs' : 'Basic sentence building'} />
        <Stat value="3 hours" label="Target daily study" sub="Short on time? Do at least 90 min" />
      </div>

      <SectionCard>
        <h2 className="text-base font-bold">Foundation lesson plan</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Each day has 1 main topic + listening/reading + an active output task. If you don't understand a topic, practise it again before moving on. Only watching videos is not enough — write and speak.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: tense, family, listening..." className="pl-8" aria-label="Search lessons" />
          </div>
          <NativeSelect value={month} onChange={(e) => setMonth(e.target.value)} className="w-[190px]" aria-label="Filter by month">
            <option value="all">All days</option>
            <option value="1">Month 1 • Basic</option>
            <option value="2">Month 2 • Communication</option>
            <option value="3">Month 3 • Pre-IELTS</option>
          </NativeSelect>
          <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} className="w-[150px]" aria-label="Filter by completion">
            <option value="all">All status</option>
            <option value="todo">Not completed</option>
            <option value="done">Completed</option>
          </NativeSelect>
        </div>
        <Bar className="mt-3" value={filtered.length ? (shownDone / filtered.length) * 100 : 0} ok={filtered.length > 0 && shownDone === filtered.length} />
        <p className="mt-1 text-xs text-muted-foreground">Showing {filtered.length} of {TOPICS.length} lessons</p>

        {filtered.length === 0 ? (
          <Empty>No lessons match this filter. Try another search.</Empty>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {filtered.map(({ t, n, month: m, done }) => (
              <article key={n} className={'rounded-xl border p-4 transition-colors ' + (done ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/40' : 'bg-card hover:border-primary/50')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Day {String(n).padStart(2, '0')} • {fmtDate(dayDate(s.start, n))}</span>
                  <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">Month {m}</span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold">{t[0]}</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  <b className="text-foreground">Focus:</b> {t[1]}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <li>• {t[2]}</li>
                  <li>• {t[3]}</li>
                  <li>• {t[4]}</li>
                </ul>
                <label className="mt-3 flex cursor-pointer items-center gap-2 border-t pt-2.5 text-xs font-medium">
                  <Checkbox checked={done} onCheckedChange={() => toggleLesson(n)} />
                  <span className={done ? 'text-emerald-700 dark:text-emerald-300' : ''}>{done ? 'Completed — good work!' : 'Mark this day complete'}</span>
                </label>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
