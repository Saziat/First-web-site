// Small shared UI pieces used across pages
import type { ReactNode } from 'react'
import { cn } from '../lib/shadcn/utils'

export function Bar({ value, ok, className }: { value: number; ok?: boolean; className?: string }) {
  return (
    <div className={cn('h-2.5 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div
        className={cn('h-full rounded-full transition-all duration-500', ok ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-primary')}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Stat({ value, label, sub }: { value: ReactNode; label: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3.5 shadow-retool-sm">
      <div className="text-xl font-bold leading-tight">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
      {sub ? <div className="mt-0.5 text-[11px] text-muted-foreground/80">{sub}</div> : null}
    </div>
  )
}

const toneMap: Record<string, string> = {
  f: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200',
  b: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
  i: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  plain: 'border-border bg-secondary text-secondary-foreground',
}

export function Pill({ tone = 'plain', children }: { tone?: 'f' | 'b' | 'i' | 'plain'; children: ReactNode }) {
  return <span className={cn('inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', toneMap[tone])}>{children}</span>
}

export function SectionCard({ children, className, tone }: { children: ReactNode; className?: string; tone?: 'warn' | 'good' | 'bad' }) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-card p-4 shadow-retool-sm',
        tone === 'warn' && 'border-l-4 border-l-amber-500',
        tone === 'good' && 'border-l-4 border-l-emerald-500',
        tone === 'bad' && 'border-l-4 border-l-red-500',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</div>
}
