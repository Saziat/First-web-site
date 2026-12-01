import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { authFetch } from './session'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'

export default function ChangePassword({ onClose }: { onClose: () => void }) {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (next !== next2) return setMsg({ ok: false, text: 'The new passwords do not match.' })
    setBusy(true)
    setMsg(null)
    try {
      const res = await authFetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: cur, next }),
      })
      const j = await res.json()
      if (j.ok) {
        setMsg({ ok: true, text: 'Password changed.' })
        window.setTimeout(onClose, 1200)
      } else setMsg({ ok: false, text: j.error || 'Could not change password.' })
    } catch {
      setMsg({ ok: false, text: 'Cannot reach the server.' })
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/50 px-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-xl border bg-card p-5 text-card-foreground shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Change password</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp-cur">Current password</Label>
          <Input id="cp-cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp-new">New password (min 6 characters)</Label>
          <Input id="cp-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cp-new2">Repeat new password</Label>
          <Input id="cp-new2" type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} required />
        </div>
        {msg && <p role="status" className={msg.ok ? 'text-sm text-emerald-600' : 'text-sm text-red-600'}>{msg.text}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save new password
        </Button>
      </form>
    </div>,
    document.body,
  )
}
