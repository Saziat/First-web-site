import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Clock, Copy, Check, Loader2, XCircle, TriangleAlert } from 'lucide-react'
import { authFetch } from '../auth/session'
import { useAuth } from '../auth/AuthProvider'
import { ContactLinks } from '../brand/Contact'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'
import { cn } from '../lib/shadcn/utils'
import { dateText, money, useBilling } from './BillingProvider'

type Pay = { id: string; planName: string; amount: number; method: string; trxId: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; decidedNote: string; grantedUntil: string }

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          const t = document.createElement('textarea')
          t.value = text
          document.body.appendChild(t)
          t.select()
          document.execCommand('copy')
          t.remove()
        }
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
      className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold hover:bg-accent"
      aria-label={`Copy ${text}`}
    >
      {done ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

const statusBadge = (s: Pay['status']) =>
  s === 'approved' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><CheckCircle2 className="h-3 w-3" />Approved</span>
  ) : s === 'rejected' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-300"><XCircle className="h-3 w-3" />Rejected</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300"><Clock className="h-3 w-3" />Waiting for approval</span>
  )

/** Plans, payment details, payment form and history. Used on the paywall and on the Subscription page. */
export default function Subscribe() {
  const { username } = useAuth()
  const { status: b, refresh } = useBilling()
  const [planId, setPlanId] = useState('')
  const [method, setMethod] = useState('')
  const [trxId, setTrxId] = useState('')
  const [sender, setSender] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pays, setPays] = useState<Pay[]>([])

  const loadPays = useCallback(async () => {
    try {
      const j = await (await authFetch('/api/billing/payments')).json()
      if (j?.ok) setPays(j.payments)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    loadPays()
    const id = setInterval(() => document.visibilityState === 'visible' && loadPays(), 20000)
    return () => clearInterval(id)
  }, [loadPays])

  useEffect(() => {
    if (b && !planId && b.plans[0]) setPlanId(b.plans[0].id)
    if (b && !method && b.methods[0]) setMethod(b.methods[0].id)
  }, [b, planId, method])

  if (!b) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />

  const cur = b.currency
  const plan = b.plans.find((p) => p.id === planId)
  const m = b.methods.find((x) => x.id === method)
  const pending = pays.filter((p) => p.status === 'pending').length

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const res = await authFetch('/api/billing/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, method, trxId, senderNumber: sender, note }),
      })
      const j = await res.json()
      if (j.ok) {
        setMsg({ ok: true, text: 'Payment sent for checking. You will get a notification as soon as the admin approves it.' })
        setTrxId('')
        setSender('')
        setNote('')
        loadPays()
        refresh()
      } else setMsg({ ok: false, text: j.error || 'Could not send your payment details.' })
    } catch {
      setMsg({ ok: false, text: 'Cannot reach the server. Check your connection.' })
    } finally {
      setBusy(false)
    }
  }

  const header =
    b.status === 'locked' ? (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/30">
        <div className="flex items-center gap-2 text-base font-bold text-red-700 dark:text-red-300"><TriangleAlert className="h-5 w-5" />{b.endsAt && pays.some((p) => p.status === 'approved') ? 'Your subscription has ended' : 'Your free trial has ended'}</div>
        <p className="mt-1 text-sm text-red-700/90 dark:text-red-300/90">Buy a subscription to keep using the planner and Dania. Your progress is saved and will be here when you come back.</p>
      </div>
    ) : b.status === 'trial' ? (
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/30">
        <div className="text-base font-bold text-blue-800 dark:text-blue-200">Free trial: {b.daysLeft} day{b.daysLeft === 1 ? '' : 's'} left</div>
        <p className="mt-1 text-sm text-blue-800/90 dark:text-blue-200/90">Ends on {dateText(b.endsAt)}. You can subscribe any time; the days you buy are added on top.</p>
      </div>
    ) : b.status === 'subscribed' ? (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
        <div className="text-base font-bold text-emerald-800 dark:text-emerald-200">Subscribed until {dateText(b.endsAt)}</div>
        <p className="mt-1 text-sm text-emerald-800/90 dark:text-emerald-200/90">{b.daysLeft} day{b.daysLeft === 1 ? '' : 's'} left. Renew early and the days are added to the end.</p>
      </div>
    ) : (
      <div className="rounded-xl border bg-card p-4 text-sm">No payment is needed for your account.</div>
    )

  const needsPay = b.status === 'locked' || b.status === 'trial' || b.status === 'subscribed'

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {header}

      {needsPay && b.plans.length > 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold">1. Choose a plan</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {b.plans.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlanId(p.id)}
                className={cn('rounded-lg border p-3 text-left transition-colors', planId === p.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-accent')}
              >
                <div className="text-sm font-semibold">{p.name}</div>
                <div className="text-xl font-bold">{money(p.price, cur)}</div>
                <div className="text-xs text-muted-foreground">{p.days} days of full access</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {needsPay && b.methods.length === 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-1 text-sm font-bold">How to pay</h2>
          <p className="mb-3 text-sm text-muted-foreground">Payment details are not set up yet. Please contact the admin to subscribe.</p>
          <ContactLinks username={username} />
        </section>
      )}

      {needsPay && b.methods.length > 0 && (
        <>
          <section className="rounded-xl border bg-card p-4">
            <h2 className="mb-1 text-sm font-bold">2. Send {plan ? <span className="text-primary">{money(plan.price, cur)}</span> : 'the amount'} to us</h2>
            <p className="mb-3 text-xs text-muted-foreground">{b.instructions}</p>
            <div className="space-y-3">
              {b.methods.map((x) => (
                <div key={x.id} className={cn('rounded-lg border p-3', method === x.id && 'border-primary/60')}>
                  <div className="mb-2 text-sm font-semibold">{x.label}</div>
                  <div className="space-y-1.5">
                    {x.fields.map((f) => (
                      <div key={f.label} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">{f.label}</span>
                        <span className="flex items-center gap-2"><span className="font-mono font-semibold">{f.value}</span><CopyButton text={f.value} /></span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <form onSubmit={submit} className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-bold">3. Tell us about your payment</h2>
            <div>
              <Label>I paid with</Label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {b.methods.map((x) => (
                  <button key={x.id} type="button" onClick={() => setMethod(x.id)} className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', method === x.id ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trx">Transaction ID (TrxID)</Label>
              <Input id="trx" value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder={m?.id === 'bank' ? 'Bank reference / transaction number' : 'e.g. 9H7K2LM3QP'} autoComplete="off" spellCheck={false} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="snd">{m?.id === 'bank' ? 'Your account number or name (optional)' : `The ${m?.label || 'mobile'} number you paid from`}</Label>
              <Input id="snd" value={sender} onChange={(e) => setSender(e.target.value)} inputMode={m?.id === 'bank' ? 'text' : 'tel'} placeholder={m?.id === 'bank' ? '' : '01712345678'} required={m?.id !== 'bank'} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nt">Note (optional)</Label>
              <Input id="nt" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
            </div>
            {msg && <p role="status" className={cn('text-sm', msg.ok ? 'text-emerald-600' : 'text-red-600')}>{msg.text}</p>}
            <Button type="submit" className="w-full" disabled={busy || !plan || !m || pending >= 3}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Submit payment {plan ? `(${money(plan.price, cur)})` : ''}
            </Button>
            {pending >= 3 && <p className="text-xs text-muted-foreground">You already have 3 payments waiting. Please wait for the admin to check them.</p>}
          </form>
        </>
      )}

      {pays.length > 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 text-sm font-bold">Your payments</h2>
          <ul className="divide-y">
            {pays.map((p) => (
              <li key={p.id} className="space-y-1 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold">{p.planName} · {money(p.amount, cur)}</div>
                  {statusBadge(p.status)}
                </div>
                <div className="text-xs text-muted-foreground">{p.method} · {p.trxId} · {dateText(p.createdAt)}</div>
                {p.status === 'approved' && p.grantedUntil && <div className="text-xs text-emerald-600">Active until {dateText(p.grantedUntil)}</div>}
                {p.status === 'rejected' && p.decidedNote && <div className="text-xs text-red-600">Reason: {p.decidedNote}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {needsPay && b.methods.length > 0 && (
        <section className="rounded-xl border bg-card p-4 text-center">
          <p className="mb-2 text-sm text-muted-foreground">Problem with your payment?</p>
          <ContactLinks username={username} className="justify-center" />
        </section>
      )}
    </div>
  )
}
