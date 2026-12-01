// Progress: phase bars, 150-day grid, mock scores, checkpoints, settings, backup
import { useRef, useState } from 'react'
import { Download, RotateCcw, RefreshCw, Upload } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { Bar, Empty, SectionCard } from '../components/bits'
import { WEEKS, PHN, type Phase } from '../data/weeks'
import { TOPICS } from '../data/lessons'
import { PHASE_RANGE, bandRound, calendarStreak, examDaysLeft, planStreak, todayNum, TOTAL, weekOf, phaseOf } from '../lib/plan'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'
import { NativeSelect } from '../lib/shadcn/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../lib/shadcn/table'

export default function Progress() {
  const { s, update, toggleDay, addMock, delMock, exportJson, importJson, reset, cloud, syncNow } = usePlanner()
  const [mock, setMock] = useState({ L: '', R: '', W: '', S: '' })
  const fileRef = useRef<HTMLInputElement>(null)
  const todayN = todayNum(s.start)

  const phaseCount = (ph: Phase) => {
    const [a, b] = PHASE_RANGE[ph]
    let c = 0
    for (let d = a; d <= b; d++) if (s.days[d]) c++
    return [c, b - a + 1] as const
  }
  const doneCount = Object.keys(s.days).filter((k) => s.days[k]).length
  const allCk = WEEKS.reduce((a, W) => a + W.ck.length, 0)
  const doneCk = Object.values(s.wk).filter(Boolean).length
  const last = s.mocks[s.mocks.length - 1]
  const left = examDaysLeft(s.exam)

  const logMock = (e: React.FormEvent) => {
    e.preventDefault()
    const v = ['L', 'R', 'W', 'S'].map((k) => parseFloat(mock[k as 'L']))
    if (v.some((x) => isNaN(x) || x < 0 || x > 9)) return
    addMock({ L: v[0]!, R: v[1]!, W: v[2]!, S: v[3]! }, bandRound(v.reduce((a, b) => a + b, 0) / 4))
    setMock({ L: '', R: '', W: '', S: '' })
  }

  const onImport = (f: File | undefined) => {
    if (!f) return
    const r = new FileReader()
    r.onload = () => importJson(String(r.result))
    r.readAsText(f)
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat2 value={`${doneCount}/${TOTAL}`} label="150-day plan complete" pct={(doneCount / TOTAL) * 100} />
        <Stat2 value={`${s.lessons.length}/${TOPICS.length}`} label="Foundation lessons" pct={(s.lessons.length / TOPICS.length) * 100} />
        <Stat2 value={`${doneCk}/${allCk}`} label="Weekly checkpoints" pct={(doneCk / allCk) * 100} />
        <Stat2 value={`${Math.max(planStreak(s.days, todayN), calendarStreak(s.streakDates))} days`} label="Best current streak" pct={0} />
      </div>

      <SectionCard>
        <h2 className="text-base font-bold">Phase progress</h2>
        <div className="mt-3 space-y-3">
          {(['f', 'b', 'i'] as Phase[]).map((k) => {
            const [c, t] = phaseCount(k)
            return (
              <div key={k}>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{PHN[k]}</span>
                    <span className="text-muted-foreground">Day {PHASE_RANGE[k][0]}–{PHASE_RANGE[k][1]}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {c}/{t}
                  </span>
                </div>
                <Bar value={(c / t) * 100} ok={c === t} />
              </div>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">150-day grid</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">Click a day to tick/untick. Blue = Foundation, amber = Bridge, green = IELTS.</p>
        <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(34px,1fr))] gap-1.5">
          {Array.from({ length: TOTAL }, (_, i) => i + 1).map((d) => {
            const ph = phaseOf(weekOf(d))
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                aria-label={`Day ${d}${s.days[d] ? ' complete' : ''}`}
                className={
                  'aspect-square rounded-md border text-[10px] transition-colors ' +
                  (s.days[d]
                    ? 'border-emerald-500 bg-emerald-500 font-bold text-white'
                    : ph === 'f'
                      ? 'border-border bg-blue-100 text-blue-900 hover:border-primary dark:bg-blue-950 dark:text-blue-200'
                      : ph === 'b'
                        ? 'border-border bg-amber-100 text-amber-900 hover:border-primary dark:bg-amber-950 dark:text-amber-200'
                        : 'border-border bg-emerald-100 text-emerald-900 hover:border-primary dark:bg-emerald-950 dark:text-emerald-200') +
                  (d === todayN ? ' ring-2 ring-primary ring-offset-1 ring-offset-background' : '')
                }
              >
                {d}
              </button>
            )
          })}
        </div>
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">Mock test scores</h3>
        <form onSubmit={logMock} className="mt-3 grid gap-3 sm:grid-cols-4">
          {(['L', 'R', 'W', 'S'] as const).map((k) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`m${k}`}>{ { L: 'Listening', R: 'Reading', W: 'Writing', S: 'Speaking' }[k] }</Label>
              <Input id={`m${k}`} type="number" min={0} max={9} step={0.5} value={mock[k]} onChange={(e) => setMock((m) => ({ ...m, [k]: e.target.value }))} required />
            </div>
          ))}
          <div className="sm:col-span-4">
            <Button type="submit">Log score</Button>
            <span className="ml-3 text-xs text-muted-foreground">Writing/Speaking can be self-estimated, but a real person's feedback score is more reliable.</span>
          </div>
        </form>
        {s.mocks.length === 0 ? (
          <Empty>No mocks logged yet. Start full mocks from Month 5 (week 17+).</Empty>
        ) : (
          <>
            <div className="mt-3 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>L</TableHead>
                    <TableHead>R</TableHead>
                    <TableHead>W</TableHead>
                    <TableHead>S</TableHead>
                    <TableHead>Overall</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {s.mocks.map((m, i) => (
                    <TableRow key={i}>
                      <TableCell>{m.d}</TableCell>
                      <TableCell>{m.L}</TableCell>
                      <TableCell>{m.R}</TableCell>
                      <TableCell>{m.W}</TableCell>
                      <TableCell>{m.S}</TableCell>
                      <TableCell>
                        <b>{m.o}</b>
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" aria-label="Delete mock" onClick={() => delMock(i)}>
                          ×
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {last && last.o >= s.target
                ? `Latest overall ${last.o} — target (${s.target}) reached. Keep the consistency.`
                : `Latest overall ${last?.o}, target ${s.target}: gap ${(s.target - (last?.o || 0)).toFixed(1)} band. Spend more time on your weakest module.`}
            </p>
          </>
        )}
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">Cloud sync</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {cloud.state === 'connecting' && 'Connect hocche...'}
          {cloud.state === 'ready' && (cloud.message || 'Connected')}
          {cloud.state === 'saving' && 'Save hocche...'}
          {cloud.state === 'saved' &&
            `Saved${cloud.lastSaved ? ' · ' + new Date(cloud.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}`}
          {cloud.state === 'error' && (cloud.message || 'Save hoy nai')}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">Protita change auto-save hoy (2 second delay). Internet na thakle local browser e thake, pore auto-sync hobe na — Sync now chapun.</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={syncNow} disabled={cloud.state === 'connecting' || cloud.state === 'saving'}>
          <RefreshCw className={'h-4 w-4' + (cloud.state === 'saving' ? ' animate-spin' : '')} /> Sync now
        </Button>
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">Settings</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sStart">Start date (Day 1)</Label>
            <Input id="sStart" type="date" value={s.start} onChange={(e) => e.target.value && update({ start: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sMult">Daily study time</Label>
            <NativeSelect id="sMult" value={String(s.mult)} onChange={(e) => update({ mult: parseFloat(e.target.value) })}>
              <option value="0.8">~2 hours</option>
              <option value="1">~2.5 hours (recommended)</option>
              <option value="1.2">~3 hours</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sTarget">Target band</Label>
            <NativeSelect id="sTarget" value={String(s.target)} onChange={(e) => update({ target: parseFloat(e.target.value) })}>
              {[5.5, 6, 6.5, 7].map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sExam">Exam date (optional)</Label>
            <Input id="sExam" type="date" value={s.exam} onChange={(e) => update({ exam: e.target.value })} />
            {left !== null ? <p className="text-xs text-muted-foreground">{left >= 0 ? `${left} days left` : 'Exam date passed'}</p> : null}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportJson}>
            <Download className="h-4 w-4" /> Export (backup)
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> Import
          </Button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => onImport(e.target.files?.[0])} />
          <Button
            variant="destructive"
            onClick={() => {
              if (confirm('All progress will be erased. Are you sure? Export a backup first.')) reset()
            }}
          >
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Progress is saved only in this browser. Export before switching phone/laptop or clearing browser data.</p>
      </SectionCard>
    </div>
  )
}

function Stat2({ value, label, pct }: { value: string; label: string; pct: number }) {
  return (
    <div className="rounded-xl border bg-card p-3.5 shadow-retool-sm">
      <div className="text-lg font-bold leading-tight">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <Bar className="mt-2" value={pct} ok={pct >= 100} />
    </div>
  )
}
