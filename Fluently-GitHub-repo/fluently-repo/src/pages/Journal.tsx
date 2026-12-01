// Learning journal: dated notes on what you learned, mistakes and new sentences
import { useState } from 'react'
import { Eraser, NotebookPen, Save } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { Empty, SectionCard } from '../components/bits'
import { ymd } from '../lib/plan'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'
import { Textarea } from '../lib/shadcn/textarea'

export default function Journal() {
  const { s, saveNote } = usePlanner()
  const [date, setDate] = useState(ymd(new Date()))
  const [text, setText] = useState(s.notes[ymd(new Date())] || '')
  const [status, setStatus] = useState('')

  const loadDate = (d: string) => {
    setDate(d)
    setText(s.notes[d] || '')
    setStatus(s.notes[d] ? `Loaded saved note for ${d}` : 'No saved note for this date.')
  }

  const dates = Object.keys(s.notes).sort().reverse()

  return (
    <div className="space-y-4">
      <SectionCard>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <NotebookPen className="h-4 w-4 text-primary" /> My learning journal
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">What you learned today, which mistakes you made, which words you keep forgetting — write it down. Notes are saved in this browser.</p>

        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="journalDate">Date</Label>
            <Input id="journalDate" type="date" value={date} onChange={(e) => e.target.value && loadDate(e.target.value)} className="max-w-[220px]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="journalText">Notes / mistakes / new sentences</Label>
            <Textarea id="journalText" value={text} onChange={(e) => setText(e.target.value)} className="min-h-44" placeholder="Today I learned... / My mistakes..." />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                if (!date) return
                saveNote(date, text)
                setStatus(`Saved locally for ${date}`)
              }}
            >
              <Save className="h-4 w-4" /> Save note
            </Button>
            <Button variant="outline" onClick={() => loadDate(date)}>
              Load date
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setText('')
                setStatus('Editor cleared; saved note remains until overwritten.')
              }}
            >
              <Eraser className="h-4 w-4" /> Clear editor
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {status}
          </p>
        </div>
      </SectionCard>

      {dates.length === 0 ? (
        <Empty>No journal entries yet — save your first note above.</Empty>
      ) : (
        <SectionCard>
          <h3 className="text-sm font-bold">Saved entries ({dates.length})</h3>
          <div className="mt-2 space-y-2">
            {dates.map((d) => (
              <div key={d} className="rounded-lg border bg-secondary/40 p-3">
                <button type="button" className="text-xs font-bold text-primary hover:underline" onClick={() => loadDate(d)}>
                  {d}
                </button>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{s.notes[d]}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  )
}
