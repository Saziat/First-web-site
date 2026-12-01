import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, BellRing, Loader2, Smartphone } from 'lucide-react'
import { authFetch } from '../auth/session'
import { cn } from '../lib/shadcn/utils'
import { disablePush, enablePush, pushState, syncPush, type PushState } from './push'

type Item = { id: string; title: string; body: string; createdAt: string; seen: boolean }

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`
  return new Date(iso).toLocaleDateString([], { dateStyle: 'medium' })
}

export default function NotificationBell() {
  const [items, setItems] = useState<Item[]>([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState<Set<string>>(new Set()) // unread when the panel was opened (stay highlighted)
  const [ps, setPs] = useState<PushState>('unsupported')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [mobileTop, setMobileTop] = useState<number | null>(null) // phones: panel spans the screen width

  const load = useCallback(async () => {
    try {
      const j = await (await authFetch('/api/notifications')).json()
      if (j?.ok) {
        setItems(j.items)
        setUnread(j.unread)
        return j as { items: Item[]; unread: number }
      }
    } catch {
      /* offline: keep what we have */
    }
    return null
  }, [])

  useEffect(() => {
    load()
    pushState().then(setPs)
    syncPush()
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 60000)
    const onVis = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('touchstart', close)
    }
  }, [open])

  const toggle = async () => {
    if (open) return setOpen(false)
    const r = box.current?.getBoundingClientRect()
    setMobileTop(window.innerWidth < 640 && r ? r.bottom + 8 : null)
    setOpen(true)
    const j = await load()
    const list = j ? j.items : items
    const unseen = list.filter((n) => !n.seen).map((n) => n.id)
    setFresh(new Set(unseen))
    if (unseen.length) {
      try {
        const r = await (await authFetch('/api/notifications/seen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: unseen }) })).json()
        if (r?.ok) {
          setItems(r.items)
          setUnread(r.unread)
        }
      } catch {
        /* will be marked next time */
      }
    }
  }

  const togglePush = async () => {
    setBusy(true)
    if (ps === 'on') {
      await disablePush()
      setPs(await pushState())
    } else {
      const r = await enablePush()
      setPs(r === 'error' ? await pushState() : r)
    }
    setBusy(false)
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={toggle}
        className="relative grid h-7 w-7 place-items-center rounded-full border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
        title="Notifications"
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
      >
        {unread ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          style={mobileTop !== null ? { top: mobileTop } : undefined}
          className={cn(
            'z-50 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xl',
            mobileTop !== null ? 'fixed left-2 right-2' : 'absolute right-0 top-full mt-2 w-[380px]',
          )}
        >
          <div className="border-b px-4 py-2.5 text-sm font-semibold">Notifications</div>
          <div className="max-h-[55vh] overflow-y-auto">
            {items.length === 0 && <div className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet.</div>}
            {items.map((n) => (
              <div key={n.id} className={cn('border-b px-4 py-3 last:border-b-0', fresh.has(n.id) && 'bg-primary/5')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold">{n.title}</div>
                  {fresh.has(n.id) && <span className="mt-0.5 shrink-0 rounded-full bg-red-600 px-1.5 py-px text-[9px] font-bold uppercase text-white">new</span>}
                </div>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.body}</p>
                <div className="mt-1 text-[11px] text-muted-foreground/80">{ago(n.createdAt)}</div>
              </div>
            ))}
          </div>
          {ps !== 'unsupported' && (
            <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Smartphone className="h-4 w-4 shrink-0" />
                {ps === 'on' && 'Phone alerts are on'}
                {ps === 'off' && 'Get alerts on your phone'}
                {ps === 'denied' && 'Alerts are blocked in browser settings'}
              </div>
              {ps !== 'denied' && (
                <button
                  type="button"
                  onClick={togglePush}
                  disabled={busy}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                  {ps === 'on' ? 'Turn off' : 'Turn on'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
