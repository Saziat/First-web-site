// Word lookup: type any Bangla or English word to see the English
// meaning + synonyms, plus a clickable daily-life word list.
import { useState } from 'react'
import { Languages, Loader2, Search } from 'lucide-react'
import { useLookupWord } from '../hooks/backend/bridge'
import { Empty, SectionCard } from '../components/bits'
import { DAILY_WORDS } from '../data/dailyWords'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'

type LookupResult = {
  ok: boolean
  word?: string
  english?: string
  bangla?: string
  error?: string
  dict?: {
    phonetic: string
    meanings: { partOfSpeech: string; definitions: string[]; synonyms: string[] }[]
    synonyms: string[]
  }
}

export function WordTools() {
  const { trigger, loading, error } = useLookupWord()
  const [word, setWord] = useState('')
  const [result, setResult] = useState<LookupResult | null>(null)

  const run = async (w: string) => {
    const q = w.trim()
    if (!q) return
    setWord(q)
    const res = (await trigger({ word: q })) as unknown as LookupResult
    setResult(res && res.ok ? res : res)
  }

  const synonyms = result?.dict
    ? [...new Set([...(result.dict.synonyms || []), ...result.dict.meanings.flatMap((m) => m.synonyms || [])])]
    : []

  return (
    <div className="space-y-4">
      <SectionCard>
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Languages className="h-4 w-4 text-primary" /> Word lookup
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Bangla ba English — jekono ekta word likhun. English meaning, phonetic ar synonyms dekhabe.</p>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(word)
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={word} onChange={(e) => setWord(e.target.value)} placeholder="যেমন: water / পানি / busy" className="pl-8" aria-label="Word to look up" />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Look up
          </Button>
        </form>

        {error ? <p className="mt-2 text-sm text-destructive">Lookup fail holo: {error}</p> : null}

        {result && result.ok ? (
          <div className="mt-4 rounded-xl border bg-secondary/40 p-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-2xl font-bold">{result.english}</span>
              {result.dict?.phonetic ? <span className="font-mono text-sm text-muted-foreground">{result.dict.phonetic}</span> : null}
              {result.bangla ? <span className="rounded-full border bg-card px-2.5 py-0.5 text-sm">{result.bangla}</span> : null}
            </div>

            {synonyms.length > 0 ? (
              <div className="mt-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Synonyms (English)</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {synonyms.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => run(s)}
                      className="rounded-full border bg-card px-2.5 py-0.5 text-xs text-foreground transition-colors hover:border-primary hover:text-primary"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">Ei word er kono synonym paoa jay nij — niche definition dekhun.</p>
            )}

            {result.dict?.meanings?.length ? (
              <div className="mt-3 space-y-2.5 border-t pt-3">
                {result.dict.meanings.map((m, i) => (
                  <div key={i}>
                    <div className="text-xs font-semibold italic text-muted-foreground">{m.partOfSpeech}</div>
                    <ul className="mt-0.5 list-inside list-disc space-y-0.5 text-sm text-muted-foreground">
                      {m.definitions.map((d, j) => (
                        <li key={j}>{d}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}

            <p className="mt-3 text-[11px] text-muted-foreground">Synonym chap-e abar lookup hoy.</p>
          </div>
        ) : result && !result.ok ? (
          <p className="mt-3 text-sm text-destructive">{result.error || 'Kichu paoa jay nij'}</p>
        ) : null}
      </SectionCard>

      <SectionCard>
        <h3 className="text-sm font-bold">Daily-life word list</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">Jibone proti-din je word gulo use hoy — jekono ekta te click korun, tar English synonyms dekhabe.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {DAILY_WORDS.map((d) => (
            <button
              key={d.w}
              type="button"
              onClick={() => run(d.w)}
              className={
                'rounded-full border px-3 py-1 text-xs transition-colors ' +
                (word === d.w ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:border-primary hover:text-foreground')
              }
            >
              {d.w} <span className="opacity-60">· {d.bn}</span>
            </button>
          ))}
        </div>
      </SectionCard>

      {!result && !loading ? <Empty>Uporer box e ekta word likhun ba list theke ekta word click korun.</Empty> : null}
    </div>
  )
}
