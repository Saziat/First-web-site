// Today's plan: daily blocks with timers, day navigation, weekly checkpoints
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, CheckCircle2, Flame, Target } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { Bar, Empty, Pill, SectionCard, Stat } from '../components/bits'
import { BlockTimer } from '../components/BlockTimer'
import { SRC } from '../data/sources'
import { WEEKS, PHN } from '../data/weeks'
import { blocksFor, clampDay, dayDate, examDaysLeft, fmtDate, phaseOf, planStreak, scaled, todayNum, TOTAL, weekOf } from '../lib/plan'
import { Checkbox } from '../lib/shadcn/checkbox'
import { Button } from '../lib/shadcn/button'

export default function Dashboard() {
  const { s, toggleSession, toggleDay, toggleWeekCheck } = usePlanner()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const todayN = todayNum(s.start)
  const [view, setView] = useState(clampDay(Number(params.get('day')) || todayN))

  const w = weekOf(view)
  const W = WEEKS[w - 1]!
  const p = phaseOf(w)
  const blocks = useMemo(() => blocksFor(view), [view])
  const sess = s.sess[view] || {}
  const nDone = blocks.filter((_, i) => sess[i]).length
  const totalMin = blocks.reduce((a, b) => a + scaled(b.min, b.fix, s.mult), 0)
  const review = (view - 1) % 7 === 6
  const doneCount = Object.keys(s.days).filter((k) => s.days[k]).length
  const streak = planStreak(s.days, todayN)
  const left = examDaysLeft(s.exam)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat value={todayN < 1 ? 'Not started' : todayN > TOTAL ? 'Finished' : `Day ${todayN}`} label={todayN >= 1 && todayN <= TOTAL ? `Week ${w} · ${PHN[p]}` : `Start: ${fmtDate(new Date(s.start + 'T12:00:00'))}`} />
        <Stat value={streak} label="Day streak" sub="Consecutive completed days" />
        <Stat value={`${doneCount}/${TOTAL}`} label="Days complete" sub={`${Math.round((doneCount / TOTAL) * 100)}%`} />
        <Stat value={s.target} label="Target band" />
        <Stat value={left === null ? '—' : left >= 0 ? left : 'Done'} label="Days until exam" sub={s.exam || 'Set exam date in Progress'} />
      </div>

      {todayN < 1 ? <SectionCard tone="warn" className="text-sm">Your start date is in the future ({s.start}). Change it on the Progress page.</SectionCard> : null}
      {todayN > TOTAL ? <SectionCard tone="good" className="text-sm">150 days are done. Now full mocks + revision until the exam. Use day navigation to review past days.</SectionCard> : null}

      <SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={p}>{PHN[p]}</Pill>
            <Pill>Week {w}</Pill>
            <span className="text-xs text-muted-foreground">{fmtDate(dayDate(s.start, view))}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={view <= 1} onClick={() => setView(clampDay(view - 1))} aria-label="Previous day">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setView(clampDay(todayN))}>Today</Button>
            <Button variant="outline" size="sm" disabled={view >= TOTAL} onClick={() => setView(clampDay(view + 1))} aria-label="Next day">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <h2 className="mt-3 flex items-center gap-2 text-lg font-bold">
          <CalendarDays className="h-5 w-5 text-primary" />
          Day {view}
          {review ? <span className="text-sm font-medium text-muted-foreground">— Review / {w >= 17 ? 'Mock' : 'Light'} day</span> : null}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Week focus: <b className="text-foreground">{W.t}</b> — {W.g}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {nDone}/{blocks.length} blocks · ~{(totalMin / 60).toFixed(1)} hours
          </span>
          <Button size="sm" variant={s.days[view] ? 'outline' : 'default'} onClick={() => toggleDay(view)}>
            <CheckCircle2 className="h-4 w-4" />
            {s.days[view] ? 'Completed (undo)' : 'Mark day complete'}
          </Button>
        </div>
        <Bar className="mt-2" value={(nDone / blocks.length) * 100} ok={nDone === blocks.length} />
      </SectionCard>

      <SectionCard className="space-y-1">
        {blocks.map((b, i) => {
          const m = scaled(b.min, b.fix, s.mult)
          return (
            <div key={i} className={'flex items-start gap-3 border-b py-3 last:border-b-0 ' + (sess[i] ? 'opacity-60' : '')}>
              <Checkbox
                checked={!!sess[i]}
                onCheckedChange={() => toggleSession(view, i)}
                aria-label={`${b.k} complete`}
                className="mt-1"
              />
              <div className="min-w-0 flex-1">
                <div className={'text-sm font-semibold ' + (sess[i] ? 'line-through text-muted-foreground' : '')}>
                  {b.k} <span className="font-normal text-muted-foreground">({m} min)</span>
                </div>
                <div className="mt-0.5 text-sm text-muted-foreground">{b.task}</div>
                {b.src.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {b.src.map((k) => (
                      <a
                        key={k}
                        href={SRC[k]?.u}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                      >
                        {SRC[k]?.t}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="shrink-0 pt-0.5">
                <BlockTimer secs={m * 60} onEnd={() => !sess[i] && toggleSession(view, i)} />
              </div>
            </div>
          )
        })}
      </SectionCard>

      <SectionCard>
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Target className="h-4 w-4 text-primary" /> This week's checkpoint
        </h3>
        <div className="mt-2 space-y-2">
          {W.ck.map((c, i) => (
            <label key={i} className="flex cursor-pointer items-start gap-2.5 text-sm">
              <Checkbox checked={!!s.wk[`w${w}-${i}`]} onCheckedChange={() => toggleWeekCheck(`w${w}-${i}`)} className="mt-0.5" />
              <span className={s.wk[`w${w}-${i}`] ? 'text-muted-foreground line-through' : ''}>{c}</span>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <span>
          Tip: if you miss a day, don't double up tomorrow — just get back to routine. Improving English without recording your speaking is very hard. Track foundation lessons on the <button className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => nav('/lessons')}>Lessons page</button>.
        </span>
      </SectionCard>

      {doneCount === 0 && Object.keys(s.sess).length === 0 ? <Empty>No study logged yet — tick your first block above to start your streak.</Empty> : null}
    </div>
  )
}
