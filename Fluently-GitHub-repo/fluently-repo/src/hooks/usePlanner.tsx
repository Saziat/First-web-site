// Central planner state for the logged-in user: cached per-user in localStorage,
// saved to that user's own account storage (via the app server), shared across all pages
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLoadState, useSaveState, saveStateKeepalive } from './backend/bridge'
import { Loader2, RefreshCw, LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { authFetch } from '../auth/session'
import { ymd } from '../lib/plan'

export type VocabItem = { w: string; m: string; s: string; d: string }
export type MockScore = { d: string; L: number; R: number; W: number; S: number; o: number }

export type PlannerState = {
  start: string
  mult: number
  target: number
  exam: string
  days: Record<string, boolean>
  sess: Record<string, Record<string, boolean>>
  wk: Record<string, boolean>
  lessons: number[]
  checkpoints: number[]
  vocab: VocabItem[]
  mocks: MockScore[]
  notes: Record<string, string>
  streakDates: string[]
  checklist: Record<string, boolean>
}

const LEGACY_KEY = 'ielts_allinone_v1' // old single-user cache, adopted once by the first account
const keyFor = (username: string) => `ielts_planner_v2:${username}`

export type CloudStatus = {
  state: 'connecting' | 'ready' | 'saving' | 'saved' | 'error'
  message?: string
  lastSaved?: string
}

function freshState(): PlannerState {
  return {
    start: ymd(new Date()),
    mult: 1,
    target: 6,
    exam: '',
    days: {},
    sess: {},
    wk: {},
    lessons: [],
    checkpoints: [],
    vocab: [],
    mocks: [],
    notes: {},
    streakDates: [],
    checklist: {},
  }
}

function loadLocal(username: string): PlannerState | null {
  try {
    const raw = localStorage.getItem(keyFor(username))
    if (raw) return { ...freshState(), ...JSON.parse(raw) }
  } catch {
    /* storage unavailable */
  }
  return null
}

// Progress saved by the old (login-less) planner in this browser
function takeLegacy(): PlannerState | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const o = JSON.parse(raw)
    if (!o || typeof o !== 'object') return null
    localStorage.removeItem(LEGACY_KEY)
    return { ...freshState(), ...o }
  } catch {
    return null
  }
}

type Planner = {
  s: PlannerState
  toggleDay: (day: number) => void
  toggleSession: (day: number, i: number) => void
  toggleWeekCheck: (key: string) => void
  toggleLesson: (n: number) => void
  toggleCheckpoint: (i: number) => void
  toggleChecklist: (id: string) => void
  resetChecklist: () => void
  addVocab: (v: Omit<VocabItem, 'd'>) => void
  delVocab: (i: number) => void
  addMock: (m: Omit<MockScore, 'd' | 'o'>, overall: number) => void
  delMock: (i: number) => void
  saveNote: (date: string, text: string) => void
  update: (patch: Partial<PlannerState>) => void
  exportJson: () => void
  importJson: (raw: string) => boolean
  reset: () => void
  cloud: CloudStatus
  syncNow: () => void
  flush: () => Promise<void>
}

const Ctx = createContext<Planner | null>(null)

// JSON with sorted keys, so two equal states always compare equal
function stableJson(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.keys(val as object).sort().reduce((o: Record<string, unknown>, k) => ((o[k] = (val as Record<string, unknown>)[k]), o), {})
      : val,
  )
}

export function PlannerProvider({ children, username }: { children: ReactNode; username: string }) {
  const { logout } = useAuth()
  const [s, setS] = useState<PlannerState>(() => loadLocal(username) ?? freshState())
  const { trigger: cloudLoad } = useLoadState()
  const { trigger: cloudSave } = useSaveState()
  const [cloud, setCloud] = useState<CloudStatus>({ state: 'connecting' })
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const hydratedRef = useRef(false) // true once this user's sheet data has been loaded
  const skipSaveRef = useRef(true) // don't echo the freshly loaded state straight back
  const dirtyRef = useRef(false)
  const savingRef = useRef(false)
  const sRef = useRef(s)
  sRef.current = s

  useEffect(() => {
    try {
      localStorage.setItem(keyFor(username), JSON.stringify(s))
    } catch {
      /* storage unavailable */
    }
  }, [s, username])

  // Load this user's saved state from their stored data. The app waits for it, so stale
  // local data can never overwrite what is already in the sheet.
  useEffect(() => {
    let alive = true
    setLoadError(null)
    setCloud({ state: 'connecting' })
    cloudLoad()
      .then((res: unknown) => {
        if (!alive) return
        const r = res as { ok?: boolean; state?: PlannerState | null; error?: string }
        if (!r || !r.ok) throw new Error((r && r.error) || 'Could not load your data')
        hydratedRef.current = true
        if (r.state) {
          skipSaveRef.current = true
          setS({ ...freshState(), ...r.state })
          setCloud({ state: 'ready', message: 'Loaded' })
        } else {
          // first login of this account: keep (or adopt) local data and store it right away
          const first = (loadLocal(username) === null ? takeLegacy() : null) ?? sRef.current
          if (first !== sRef.current) {
            skipSaveRef.current = true
            setS(first)
          }
          setCloud({ state: 'saving' })
          cloudSave({ state: first })
            .then((x: unknown) => {
              const o = x as { ok?: boolean; savedAt?: string; error?: string }
              setCloud(o && o.ok ? { state: 'saved', lastSaved: o.savedAt } : { state: 'error', message: (o && o.error) || 'Save failed' })
            })
            .catch(() => setCloud({ state: 'error', message: 'Could not save. Check your connection.' }))
        }
        setReady(true)
      })
      .catch((e: unknown) => {
        if (!alive) return
        setLoadError(e instanceof Error ? e.message : 'Could not load your data')
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, username])

  const doSave = useCallback(
    (state: PlannerState) => {
      setCloud((c) => ({ ...c, state: 'saving' }))
      savingRef.current = true
      return cloudSave({ state })
        .then((res: unknown) => {
          savingRef.current = false
          const r = res as { ok?: boolean; savedAt?: string; error?: string }
          if (r && r.ok) {
            if (sRef.current === state) dirtyRef.current = false
            setCloud({ state: 'saved', lastSaved: r.savedAt || new Date().toISOString() })
          } else setCloud({ state: 'error', message: (r && r.error) || 'Save failed' })
        })
        .catch(() => {
          savingRef.current = false
          setCloud({ state: 'error', message: 'Could not save. Check your connection.' })
        })
    },
    [cloudSave],
  )

  // Auto-save (debounced) after every change
  useEffect(() => {
    if (skipSaveRef.current) {
      skipSaveRef.current = false
      return
    }
    if (!hydratedRef.current) return
    dirtyRef.current = true
    const t = setTimeout(() => {
      doSave(s)
    }, 2000)
    return () => clearTimeout(t)
  }, [s, doSave])

  const syncNow = useCallback(() => {
    if (!hydratedRef.current) return
    doSave(s)
  }, [s, doSave])

  // Save pending changes immediately (logout) or when the tab is hidden/closed
  const flush = useCallback(async () => {
    if (hydratedRef.current && dirtyRef.current) await doSave(sRef.current)
  }, [doSave])

  // Pick up changes made directly in the database (by the admin) while the app is open.
  // Only when this user has nothing unsaved, so their own work is never overwritten.
  useEffect(() => {
    if (!ready) return
    let busy = false
    const tick = async () => {
      if (busy || document.visibilityState !== 'visible') return
      if (dirtyRef.current || savingRef.current) return
      busy = true
      try {
        const res = await authFetch('/api/planner/state')
        const r = await res.json()
        if (!r || !r.ok || !r.state) return
        if (dirtyRef.current || savingRef.current) return
        const remote = { ...freshState(), ...r.state } as PlannerState
        if (stableJson(remote) !== stableJson(sRef.current)) {
          skipSaveRef.current = true
          setS(remote)
          setCloud({ state: 'ready', message: 'Updated' })
        }
      } catch {
        /* try again next time */
      } finally {
        busy = false
      }
    }
    const id = setInterval(tick, 45000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ready])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && hydratedRef.current && dirtyRef.current) {
        saveStateKeepalive(sRef.current).catch(() => undefined)
      }
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
    }
  }, [])

  const markToday = useCallback((prev: PlannerState): PlannerState => {
    const t = ymd(new Date())
    return prev.streakDates.includes(t) ? prev : { ...prev, streakDates: [...prev.streakDates, t] }
  }, [])

  const toggleDay = useCallback((day: number) => {
    setS((prev) => {
      const days: Record<string, boolean> = { ...prev.days }
      days[day] = !days[day]
      const next: PlannerState = { ...prev, days }
      if (days[day]) {
        // completing a day auto-ticks all its session blocks
        const full: Record<string, boolean> = {}
        for (let i = 0; i < 6; i++) full[i] = true
        const sess: Record<string, Record<string, boolean>> = { ...prev.sess }
        sess[day] = full
        next.sess = sess
        return markToday(next)
      }
      return next
    })
  }, [markToday])

  const toggleSession = useCallback((day: number, i: number) => {
    setS((prev) => {
      const cur: Record<string, boolean> = { ...(prev.sess[day] || {}) }
      cur[i] = !cur[i]
      const sess: Record<string, Record<string, boolean>> = { ...prev.sess }
      sess[day] = cur
      const allDone = Object.values(cur).filter(Boolean).length >= 6
      const next: PlannerState = { ...prev, sess, days: { ...prev.days } }
      next.days[day] = allDone
      if (allDone && !prev.days[day]) return markToday(next)
      return next
    })
  }, [markToday])

  const toggleWeekCheck = useCallback((key: string) => {
    setS((prev) => ({ ...prev, wk: { ...prev.wk, [key]: !prev.wk[key] } }))
  }, [])

  const toggleLesson = useCallback((n: number) => {
    setS((prev) => {
      const has = prev.lessons.includes(n)
      let next: PlannerState = { ...prev, lessons: has ? prev.lessons.filter((x) => x !== n) : [...prev.lessons, n] }
      if (!has) next = markToday(next)
      return next
    })
  }, [markToday])

  const toggleCheckpoint = useCallback((i: number) => {
    setS((prev) => ({
      ...prev,
      checkpoints: prev.checkpoints.includes(i) ? prev.checkpoints.filter((x) => x !== i) : [...prev.checkpoints, i],
    }))
  }, [])

  const toggleChecklist = useCallback((id: string) => {
    setS((prev) => ({ ...prev, checklist: { ...prev.checklist, [id]: !prev.checklist[id] } }))
  }, [])

  const resetChecklist = useCallback(() => {
    setS((prev) => ({ ...prev, checklist: {} }))
  }, [])

  const addVocab = useCallback((v: Omit<VocabItem, 'd'>) => {
    setS((prev) => ({ ...prev, vocab: [{ ...v, d: ymd(new Date()) }, ...prev.vocab] }))
  }, [])

  const delVocab = useCallback((i: number) => {
    setS((prev) => ({ ...prev, vocab: prev.vocab.filter((_, x) => x !== i) }))
  }, [])

  const addMock = useCallback((m: Omit<MockScore, 'd' | 'o'>, overall: number) => {
    setS((prev) => ({ ...prev, mocks: [...prev.mocks, { ...m, d: ymd(new Date()), o: overall }] }))
  }, [])

  const delMock = useCallback((i: number) => {
    setS((prev) => ({ ...prev, mocks: prev.mocks.filter((_, x) => x !== i) }))
  }, [])

  const saveNote = useCallback((date: string, text: string) => {
    setS((prev) => ({ ...prev, notes: { ...prev.notes, [date]: text } }))
  }, [])

  const update = useCallback((patch: Partial<PlannerState>) => {
    setS((prev) => ({ ...prev, ...patch }))
  }, [])

  const exportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'ielts-allinone-progress.json'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }, [s])

  const importJson = useCallback((raw: string): boolean => {
    try {
      const o = JSON.parse(raw)
      if (typeof o !== 'object' || !o) return false
      setS({ ...freshState(), ...o })
      return true
    } catch {
      return false
    }
  }, [])

  const reset = useCallback(() => setS(freshState()), [])

  const value = useMemo<Planner>(
    () => ({ s, toggleDay, toggleSession, toggleWeekCheck, toggleLesson, toggleCheckpoint, toggleChecklist, resetChecklist, addVocab, delVocab, addMock, delMock, saveNote, update, exportJson, importJson, reset, cloud, syncNow, flush }),
    [s, toggleDay, toggleSession, toggleWeekCheck, toggleLesson, toggleCheckpoint, toggleChecklist, resetChecklist, addVocab, delVocab, addMock, delMock, saveNote, update, exportJson, importJson, reset, cloud, syncNow, flush],
  )

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-background px-4 text-foreground">
        {loadError ? (
          <div className="max-w-sm text-center">
            <p className="text-sm font-semibold">Could not load your progress</p>
            <p className="mt-1 text-sm text-muted-foreground">{loadError}</p>
            <div className="mt-4 flex justify-center gap-2">
              <button onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
                <RefreshCw className="h-4 w-4" /> Retry
              </button>
              <button onClick={logout} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium">
                <LogOut className="h-4 w-4" /> Log out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your progress...
          </div>
        )}
      </div>
    )
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}


export function usePlanner(): Planner {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('usePlanner must be used inside PlannerProvider')
  return ctx
}
