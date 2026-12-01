// Roadmap: 5-month overview, daily time split, 20-week plan with checkpoints
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Clock } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { Pill, SectionCard } from '../components/bits'
import { Checkbox } from '../lib/shadcn/checkbox'
import { Button } from '../lib/shadcn/button'
import { MONTHS, PHN, TIME_SPLIT, WEEKS, FIVE_MONTH_OVERVIEW } from '../data/weeks'

export default function Roadmap() {
  const { s, toggleWeekCheck } = usePlanner()
  const nav = useNavigate()

  const weekPct = (w: number) => {
    const c = WEEKS[w - 1]!.ck
    return `${c.filter((_, i) => s.wk[`w${w}-${i}`]).length}/${c.length}`
  }

  return (
    <div className="space-y-4">
      <SectionCard tone="good">
        <h2 className="text-base font-bold">The 5-month picture</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Realistic target: with consistent hard work, Band 5.5–6.5 after 5 months is possible. Try to get feedback on Writing and Speaking from a real person.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
          {FIVE_MONTH_OVERVIEW.map((m, i) => (
            <div key={m.m} className="rounded-lg border bg-secondary p-3">
              <div className={'font-bold ' + ['text-blue-600 dark:text-blue-400', 'text-indigo-600 dark:text-indigo-400', 'text-emerald-600 dark:text-emerald-400', 'text-amber-600 dark:text-amber-400', 'text-rose-600 dark:text-rose-400'][i]}>{m.m}</div>
              <div className="mt-0.5 text-muted-foreground">{m.label}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Clock className="h-4 w-4 text-primary" /> Daily time: 2h 35m (recommended)
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
          {TIME_SPLIT.map((t) => (
            <div key={t.label} className="rounded-lg border bg-secondary p-3">
              <div className="text-lg font-bold">{t.min}m</div>
              <div className="text-xs text-muted-foreground">{t.label}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Short on time? At least do: Grammar 20m, Listening 20m, Vocabulary 15m, Reading 15m, Speaking 10m, Writing 10m — never skip a skill entirely. One day per week (Fri/Sat) is review + light practice only.</p>
      </SectionCard>

      <SectionCard>
        <h2 className="text-base font-bold">5-month plan</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Each week: 6 study days + 1 review day (week 17+ review day = full mock). Tick a week's checkpoints as you truly achieve them; "Go" jumps to that week's Day 1.</p>
      </SectionCard>

      {MONTHS.map((m) => (
        <details key={m.t} open={m.w[0] <= 2} className="overflow-hidden rounded-xl border bg-card shadow-retool-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-bold hover:bg-accent">
            <span>{m.t}</span>
            <Pill tone={m.ph}>{PHN[m.ph]}</Pill>
          </summary>
          <div className="space-y-3 border-t p-4">
            {Array.from({ length: m.w[1] - m.w[0] + 1 }, (_, x) => m.w[0] + x).map((w) => {
              const W = WEEKS[w - 1]!
              return (
                <div key={w} className="rounded-lg border p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-sm">Week {w}: {W.t}</b>
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Checkpoint {weekPct(w)}</span>
                      <Button size="sm" variant="outline" onClick={() => nav(`/?day=${(w - 1) * 7 + 1}`)}>
                        Go <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{W.g}</div>
                  <dl className="mt-2 grid grid-cols-[100px_1fr] gap-x-3 gap-y-1 text-xs sm:grid-cols-[110px_1fr]">
                    <dt className="text-muted-foreground">Grammar</dt>
                    <dd>{W.gr}</dd>
                    <dt className="text-muted-foreground">Vocab</dt>
                    <dd>{W.vo}</dd>
                    <dt className="text-muted-foreground">Speaking</dt>
                    <dd>{W.sp}</dd>
                    <dt className="text-muted-foreground">Writing</dt>
                    <dd>{W.wr}</dd>
                    {W.l ? (
                      <>
                        <dt className="text-muted-foreground">Listening</dt>
                        <dd>{W.l}</dd>
                      </>
                    ) : null}
                    {W.r ? (
                      <>
                        <dt className="text-muted-foreground">Reading</dt>
                        <dd>{W.r}</dd>
                      </>
                    ) : null}
                  </dl>
                  <div className="mt-2.5 space-y-1.5 border-t pt-2.5">
                    {W.ck.map((c, i) => (
                      <label key={i} className="flex cursor-pointer items-start gap-2 text-xs">
                        <Checkbox checked={!!s.wk[`w${w}-${i}`]} onCheckedChange={() => toggleWeekCheck(`w${w}-${i}`)} className="mt-0.5" />
                        <span className={s.wk[`w${w}-${i}`] ? 'text-muted-foreground line-through' : ''}>{c}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </details>
      ))}
    </div>
  )
}
