// Per-block countdown timer button
import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { fmtClock } from '../lib/plan'
import { cn } from '../lib/shadcn/utils'

export function BlockTimer({ secs, onEnd }: { secs: number; onEnd?: () => void }) {
  const [left, setLeft] = useState(secs)
  const [running, setRunning] = useState(false)
  const ended = useRef(false)

  useEffect(() => {
    if (!running) return
    const iv = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          clearInterval(iv)
          setRunning(false)
          if (!ended.current) {
            ended.current = true
            try {
              navigator.vibrate && navigator.vibrate(300)
            } catch {
              /* no vibrate support */
            }
            onEnd?.()
          }
          return 0
        }
        return l - 1
      })
    }, 1000)
    return () => clearInterval(iv)
  }, [running, onEnd])

  useEffect(() => {
    if (!running) {
      setLeft(secs)
      ended.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secs])

  return (
    <button
      type="button"
      onClick={() => {
        ended.current = false
        if (left <= 0) setLeft(secs)
        setRunning((r) => !r)
      }}
      className={cn(
        'inline-flex min-w-[92px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono tabular-nums transition-colors hover:border-primary',
        running ? 'border-primary text-primary' : 'text-muted-foreground',
      )}
      aria-label={running ? 'Pause timer' : 'Start timer'}
    >
      {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      {fmtClock(left)}
    </button>
  )
}
