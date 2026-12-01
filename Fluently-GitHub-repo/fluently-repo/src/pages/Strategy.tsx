// Strategy: study principles, decisions made in this plan, honest weaknesses
import { Compass, CheckCircle2, ShieldAlert, Target } from 'lucide-react'
import { SectionCard } from '../components/bits'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../lib/shadcn/table'

const DECISIONS: [string, string][] = [
  ['Realistic band', 'Beginner to 8+ in 5 months is unrealistic. Target 6, stretch 6.5. Re-check with the Month 3 diagnostic.'],
  ['Daily study time', 'Default 2.5 hours; switch to 2 or 3 in Settings. 4 hours every day is not sustainable.'],
  ['Writing/Speaking check', 'Automated feedback helps fix grammar and vocab, but it is not an official band score. In Months 4-5 get human feedback.'],
  ['Month split', 'Fixed 5 months: M1-2 foundation, M3 bridge (format in week 12), M4 modules, M5 mocks.'],
  ['When to start Cambridge', 'That may be too hard. Start with Listening Section 1-2 and Reading Passage 1, then full tests.'],
  ['Daily detail level', 'This app goes further: 150 daily blocks with timers and source links, plus 83 foundation lessons.'],
]

export default function Strategy() {
  return (
    <div className="space-y-4">
      <SectionCard>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Compass className="h-5 w-5 text-primary" /> Study strategy
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">The principles behind this plan, the choices it makes, and where it is honest about its limits.</p>
      </SectionCard>

      <SectionCard tone="good">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Core principles
        </h3>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
          <li>Basic English first (grammar, vocab, listening) — do not start IELTS directly.</li>
          <li>First 3 months foundation/bridge, last 2 months IELTS format + mocks.</li>
          <li>BBC, British Council, IELTS Liz, IELTS Advantage — official/free resources.</li>
          <li>2–3 hours daily; consistency matters more than intensity.</li>
          <li>Record your speaking, learn new words daily, take timed mock tests.</li>
        </ul>
      </SectionCard>

      <SectionCard>
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <Target className="h-4 w-4 text-primary" /> Key decisions in this plan
        </h3>
        <div className="mt-2 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Topic</TableHead>
                <TableHead>Decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DECISIONS.map(([topic, chosen]) => (
                <TableRow key={topic}>
                  <TableCell className="whitespace-nowrap font-semibold">{topic}</TableCell>
                  <TableCell className="text-xs">{chosen}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </SectionCard>

      <SectionCard tone="warn">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <ShieldAlert className="h-4 w-4 text-amber-500" /> This plan's honest weaknesses
        </h3>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
          <li><b className="text-foreground">Without Writing/Speaking feedback, your band will stall.</b> Free resources can't grade you; you need a teacher, friend, or paid tutor.</li>
          <li>5 months is tight for a beginner. If you miss a week, shift the schedule — don't rush.</li>
          <li>Watching videos feels like learning. Without writing and speaking practice, nothing sticks.</li>
          <li>Book your exam date at the start of Month 4, or urgency never arrives.</li>
          <li>Resource links can change. If one breaks, search the resource name directly.</li>
        </ul>
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">Best combination</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">What to follow</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-emerald-800/90 dark:text-emerald-200/80">
              <li>Start with Basic English (Grammar + Vocab + Listening)</li>
              <li>Don't jump into IELTS directly</li>
              <li>Daily 2.5–3 hours + consistency</li>
              <li>Free resources: BBC, British Council, IELTS Liz</li>
            </ul>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
            <p className="font-semibold text-amber-800 dark:text-amber-300">Best combination</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-amber-800/90 dark:text-amber-200/80">
              <li>Months 1–2: pure foundation</li>
              <li>Month 3: IELTS introduction + skill practice</li>
              <li>Daily: Grammar 40m + Listening 40m + Vocab 25m + Speaking/Writing 40m</li>
              <li>Realistic target (5 months): Band 5.5–6.5</li>
            </ul>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Day 90 goal is not a high IELTS score — it is understanding simple English, speaking and writing about yourself, and having a foundation to start all four IELTS modules.</p>
      </SectionCard>
    </div>
  )
}
