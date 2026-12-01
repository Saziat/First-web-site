// Vocabulary notebook + flashcard quiz (from ielts-roadmap.html)
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { usePlanner } from '../hooks/usePlanner'
import { WordTools } from '../components/WordTools'
import { Bar, Empty, SectionCard } from '../components/bits'
import { ymd } from '../lib/plan'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../lib/shadcn/table'

export default function Vocab() {
  const { s, addVocab, delVocab } = usePlanner()
  const [word, setWord] = useState('')
  const [meaning, setMeaning] = useState('')
  const [sentence, setSentence] = useState('')
  const [quizIdx, setQuizIdx] = useState(-1)
  const [show, setShow] = useState(false)

  const today = ymd(new Date())
  const nToday = s.vocab.filter((v) => v.d === today).length

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!word.trim() || !meaning.trim()) return
    addVocab({ w: word.trim(), m: meaning.trim(), s: sentence.trim() })
    setWord('')
    setMeaning('')
    setSentence('')
  }

  const startQuiz = () => {
    if (!s.vocab.length) return
    setQuizIdx(Math.floor(Math.random() * s.vocab.length))
    setShow(false)
  }

  const nextQuiz = () => {
    if (s.vocab.length > 1) {
      let n = quizIdx
      while (n === quizIdx) n = Math.floor(Math.random() * s.vocab.length)
      setQuizIdx(n)
    }
    setShow(false)
  }

  const current = quizIdx >= 0 ? s.vocab[quizIdx] : undefined

  return (
    <div className="space-y-4">
      <WordTools />

      <SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">Vocabulary notebook</h2>
          <span className="rounded-full border bg-secondary px-2.5 py-0.5 text-xs font-semibold">Today: {nToday}/10</span>
        </div>
        <Bar className="mt-2" value={nToday * 10} ok={nToday >= 10} />
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="vw">English word</Label>
              <Input id="vw" value={word} onChange={(e) => setWord(e.target.value)} required autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vm">Bangla / English meaning</Label>
              <Input id="vm" value={meaning} onChange={(e) => setMeaning(e.target.value)} required autoComplete="off" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="vs">Your own sentence</Label>
            <Input id="vs" value={sentence} onChange={(e) => setSentence(e.target.value)} autoComplete="off" />
          </div>
          <div className="flex gap-2">
            <Button type="submit">
              <Plus className="h-4 w-4" /> Add
            </Button>
            <Button type="button" variant="outline" onClick={startQuiz}>
              Quick quiz
            </Button>
          </div>
        </form>
      </SectionCard>

      {current ? (
        <SectionCard>
          <div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-secondary/50 p-5 text-center">
            <div className="text-xs text-muted-foreground">Meaning মনে করো</div>
            <div className="text-2xl font-bold">{current.w}</div>
            {show ? (
              <>
                <div>{current.m}</div>
                {current.s ? <div className="text-xs text-muted-foreground">{current.s}</div> : null}
              </>
            ) : null}
          </div>
          <div className="mt-3 flex justify-center gap-2">
            <Button variant="outline" onClick={() => setShow(true)}>
              Show answer
            </Button>
            <Button onClick={nextQuiz}>Next word</Button>
            <Button variant="ghost" onClick={() => setQuizIdx(-1)}>
              Close
            </Button>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard>
        <h3 className="text-sm font-bold">All words ({s.vocab.length})</h3>
        {s.vocab.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No words yet. 10 words a day — that is the most reliable habit.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Word</TableHead>
                  <TableHead>Meaning</TableHead>
                  <TableHead>Sentence</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.vocab.map((v, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-semibold">{v.w}</TableCell>
                    <TableCell>{v.m}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{v.s}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${v.w}`} onClick={() => delVocab(i)}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>

      {s.vocab.length === 0 ? <Empty>Add your first word above to start the notebook.</Empty> : null}
    </div>
  )
}
