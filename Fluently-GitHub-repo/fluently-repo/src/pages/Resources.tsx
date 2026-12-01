// Unified free-resource library with tag filtering (merged from all files)
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { DAILY_APPS, RES, RESOURCE_TAGS } from '../data/sources'
import { Empty, SectionCard } from '../components/bits'
import { Input } from '../lib/shadcn/input'
import { cn } from '../lib/shadcn/utils'

export default function Resources() {
  const [q, setQ] = useState('')
  const [tag, setTag] = useState<string>('all')

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    return RES.filter((r) => (tag === 'all' || r.tags.includes(tag)) && (!query || (r.n + ' ' + r.d + ' ' + (r.descBn || '') + ' ' + r.tags.join(' ')).toLowerCase().includes(query)))
  }, [q, tag])

  return (
    <div className="space-y-4">
      <SectionCard>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search resource..." className="pl-8" aria-label="Search resources" />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {RESOURCE_TAGS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={tag === v}
              onClick={() => setTag(v)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                tag === v ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:border-primary hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </SectionCard>

      {list.length === 0 ? (
        <Empty>Nothing found.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => (
            <div key={r.n} className="flex flex-col rounded-xl border bg-card p-4 shadow-retool-sm">
              <a href={r.u} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-primary hover:underline">
                {r.n} ↗
              </a>
              <div className="mt-1 text-xs text-muted-foreground">{r.d}</div>
              {r.descBn ? <div className="mt-1.5 text-xs text-muted-foreground/90">{r.descBn}</div> : null}
              <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                <span className="rounded-full border bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">{r.type}</span>
                {r.tags.map((t) => (
                  <span key={t} className="rounded-full border bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <SectionCard>
        <h3 className="text-sm font-bold">Daily app suggestions</h3>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {DAILY_APPS.map((a) => (
            <span key={a} className="rounded-full border bg-secondary px-3 py-1 text-secondary-foreground">
              {a}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Links can change over time. If a link doesn't open, search the exact resource name on the site.</p>
      </SectionCard>
    </div>
  )
}
