import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Users, KeyRound, Table2, Settings, ShieldCheck, TriangleAlert, Loader2, Trash2, Plus, RefreshCw, CheckCircle2, XCircle, Database, Palette, Upload, Bell, Phone, Send, ChevronDown, Wallet, CreditCard, X, MessageSquare, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { authFetch, getToken } from '../auth/session'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Label } from '../lib/shadcn/label'
import { cn } from '../lib/shadcn/utils'
import { BrandLogo, refreshBrand } from '../brand/brand'
import { ContactLinks } from '../brand/Contact'

type KeyInfo = { id: string; label: string; masked: string; enabled: boolean; addedAt: string; lastError: string; lastErrorAt: string }
type Cfg = {
  storage: 'sheet' | 'local' | 'none'
  sheetUrl: string
  sheetSecretSet: boolean
  allowSignup: boolean
  maxDevices: number
  brandName: string
  hasLogo: boolean
  hasAssetLinks: boolean
  sheetFromEnv?: boolean
  settingsBackup?: { mode: 'off' | 'ok' | 'error' | 'broken'; detail: string }
  billing?: { currency: string }
  contact: { whatsapp: string; facebook: string }
  pushDevices: number
  logoV: number
  adminUsername: string
  adminDefaultPassword: boolean
  keys: KeyInfo[]
}
type Access = { status: 'admin' | 'free' | 'trial' | 'subscribed' | 'locked'; hasAccess: boolean; endsAt: string; daysLeft: number }
type UserRow = {
  username: string
  role: 'user' | 'admin'
  status: 'active' | 'disabled'
  createdAt: string
  lastLogin: string
  lastSaved: string
  resetPending: boolean
  plan: string
  totalPaid: number
  access: Access
  devices: { device: string; since: string }[]
  summary: Record<string, string>
}
type Stats = { total: number; active: number; disabled: number; avgProgress: number; trial: number; subscribed: number; expired: number; revenue: number; pendingPayments: number }

async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await authFetch('/api/admin' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const j = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }))
  if (!j.ok) throw new Error(j.error || 'Request failed')
  return j as T
}

const when = (s: string) => {
  if (!s) return '—'
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

type Tab = 'users' | 'payments' | 'billing' | 'notify' | 'contact' | 'keys' | 'sheet' | 'brand' | 'settings'
const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'users', label: 'Users', icon: Users },
  { id: 'payments', label: 'Payments', icon: Wallet },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'notify', label: 'Notifications', icon: Bell },
  { id: 'contact', label: 'Contact', icon: Phone },
  { id: 'keys', label: 'Gemini API keys', icon: KeyRound },
  { id: 'sheet', label: 'Google Sheet', icon: Table2 },
  { id: 'brand', label: 'Branding', icon: Palette },
  { id: 'settings', label: 'Settings', icon: Settings },
]

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border bg-card p-4 shadow-retool-md', className)}>{children}</div>
}

function Badge({ tone, children }: { tone: 'green' | 'red' | 'blue' | 'gray' | 'amber'; children: ReactNode }) {
  const t = {
    green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    blue: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    gray: 'bg-muted text-muted-foreground',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  }[tone]
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', t)}>{children}</span>
}

export default function Admin() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState<Tab>(() => (TABS.find((t) => '#' + t.id === window.location.hash)?.id ?? 'users'))
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [notifyTo, setNotifyTo] = useState<string[]>([])
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)

  const say = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text })
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 6000)
  }, [])

  const loadCfg = useCallback(async () => {
    try {
      setCfg(await api<Cfg>('/config'))
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Could not load settings')
    }
  }, [say])

  // keep the open tab in step with the address (back / forward buttons, links like /admin#payments)
  useEffect(() => {
    const onHash = () => {
      const t = TABS.find((x) => '#' + x.id === window.location.hash)
      if (t) setTab(t.id)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const loadStats = useCallback(async (force = false) => {
    try {
      setStats((await api<{ stats: Stats }>(`/stats${force ? '?refresh=1' : ''}`)).stats)
    } catch {
      /* not connected yet: the banner explains it */
    }
  }, [])

  useEffect(() => {
    if (isAdmin) {
      loadCfg()
      loadStats()
    }
  }, [isAdmin, loadCfg, loadStats])

  if (!isAdmin) return <Navigate to="/" replace />

  const go = (t: Tab) => {
    setTab(t)
    window.history.replaceState(null, '', '#' + t)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <h1 className="text-lg font-bold">Admin panel</h1>
      </div>

      {cfg?.storage === 'none' && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          <span className="flex-1">The app is not connected to a Google Sheet yet, so users cannot sign up or log in. Only you (admin) can.</span>
          <Button size="sm" onClick={() => go('sheet')}>Connect Google Sheet</Button>
        </div>
      )}
      {cfg?.adminDefaultPassword && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          <span className="flex-1">You are still using the default admin password. Anyone who knows it can control this app. Change it now.</span>
          <Button size="sm" variant="outline" onClick={() => go('settings')}>Change password</Button>
        </div>
      )}

      {toast && (
        <div role="status" className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', toast.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200' : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200')}>
          {toast.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => go(t.id)}
            className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors', tab === t.id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
            {t.id === 'payments' && !!stats?.pendingPayments && <span className="rounded-full bg-red-600 px-1.5 text-[10px] font-bold leading-4 text-white">{stats.pendingPayments}</span>}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <UsersTab
          say={say}
          stats={stats}
          reloadStats={() => loadStats(true)}
          connected={cfg ? cfg.storage !== 'none' : true}
          onMessage={(u) => {
            setNotifyTo([u])
            go('notify')
          }}
        />
      )}
      {tab === 'payments' && <PaymentsTab say={say} currency={cfg?.billing?.currency || 'BDT'} onChanged={() => loadStats(true)} />}
      {tab === 'billing' && <BillingTab say={say} />}
      {tab === 'notify' && <NotifyTab say={say} prefill={notifyTo} />}
      {tab === 'contact' && cfg && <ContactTab cfg={cfg} setCfg={setCfg} say={say} />}
      {tab === 'keys' && cfg && <KeysTab cfg={cfg} setCfg={setCfg} say={say} />}
      {tab === 'sheet' && cfg && <SheetTab cfg={cfg} setCfg={setCfg} say={say} />}
      {tab === 'brand' && cfg && <BrandTab cfg={cfg} setCfg={setCfg} say={say} />}
      {tab === 'settings' && cfg && <SettingsTab cfg={cfg} setCfg={setCfg} say={say} />}
      {!cfg && tab !== 'users' && tab !== 'notify' && tab !== 'payments' && tab !== 'billing' && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
    </div>
  )
}

type Say = (ok: boolean, text: string) => void

/* ------------------------------ Users ------------------------------ */

const PAGE = 25

function AccessBadge({ a }: { a: Access }) {
  if (a.status === 'admin') return <Badge tone="blue">admin</Badge>
  if (a.status === 'free') return <Badge tone="gray">free</Badge>
  if (a.status === 'subscribed') return <Badge tone="green">subscribed · {a.daysLeft}d</Badge>
  if (a.status === 'trial') return <Badge tone="amber">trial · {a.daysLeft}d</Badge>
  return <Badge tone="red">expired</Badge>
}

function UsersTab({ say, connected, stats, reloadStats, onMessage }: { say: Say; connected: boolean; stats: Stats | null; reloadStats: () => void; onMessage: (u: string) => void }) {
  const [users, setUsers] = useState<UserRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [applied, setApplied] = useState('')

  const load = useCallback(async () => {
    if (!connected) {
      setUsers([])
      return
    }
    setBusy(true)
    try {
      const r = await api<{ users: UserRow[]; total: number }>(`/users?limit=${PAGE}&offset=${page * PAGE}&q=${encodeURIComponent(applied)}`)
      setUsers(r.users)
      setTotal(r.total)
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Could not load users')
      setUsers([])
    } finally {
      setBusy(false)
    }
  }, [say, connected, page, applied])

  useEffect(() => {
    load()
  }, [load])

  const act = async (fn: () => Promise<unknown>, okText: string) => {
    try {
      await fn()
      say(true, okText)
      await load()
      reloadStats()
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE))
  const cards: [string, string | number][] = [
    ['Total users', stats?.total ?? '—'],
    ['On free trial', stats?.trial ?? '—'],
    ['Subscribed', stats?.subscribed ?? '—'],
    ['Expired', stats?.expired ?? '—'],
    ['Income (approved)', stats ? stats.revenue : '—'],
    ['Avg. progress', stats ? stats.avgProgress + '%' : '—'],
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {cards.map(([l, v]) => (
          <Card key={l}>
            <div className="text-2xl font-bold">{v}</div>
            <div className="text-xs text-muted-foreground">{l}</div>
          </Card>
        ))}
      </div>

      <Card className="p-0">
        <form
          className="flex flex-wrap items-center gap-2 border-b p-3"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(0)
            setApplied(q.trim().toLowerCase())
          }}
        >
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username..." className="max-w-xs" />
          <Button type="submit" variant="outline" size="sm">Search</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => { load(); reloadStats() }} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh
          </Button>
          <span className="text-xs text-muted-foreground">Newest first · {total} user{total === 1 ? '' : 's'}. Sheet edits show up here after a refresh.</span>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                {['User', 'Status', 'Access', 'Progress', 'Days', 'Vocab', 'Mocks', 'Paid', 'Devices', 'Last login', 'Actions'].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users === null && (
                <tr><td colSpan={11} className="px-3 py-6 text-center text-muted-foreground"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>
              )}
              {users !== null && users.length === 0 && (
                <tr><td colSpan={11} className="px-3 py-6 text-center text-muted-foreground">{connected ? 'No users found.' : 'Connect the Google Sheet to see users.'}</td></tr>
              )}
              {(users || []).map((u) => {
                const pct = Math.min(100, Number(u.summary.progressPct) || 0)
                return (
                  <tr key={u.username} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-semibold">{u.username}</div>
                      <div className="flex gap-1">
                        {u.role === 'admin' && <Badge tone="blue">admin</Badge>}
                        {u.resetPending && <Badge tone="amber">reset pending</Badge>}
                      </div>
                    </td>
                    <td className="px-3 py-2"><Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status}</Badge></td>
                    <td className="px-3 py-2"><AccessBadge a={u.access} /></td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: pct + '%' }} /></div>
                        <span className="text-xs tabular-nums">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{u.summary.daysCompleted || 0}/150</td>
                    <td className="px-3 py-2 tabular-nums">{u.summary.vocabWords || 0}</td>
                    <td className="px-3 py-2 tabular-nums">{u.summary.mockTests || 0}</td>
                    <td className="px-3 py-2 tabular-nums">{u.totalPaid || 0}</td>
                    <td className="px-3 py-2 text-xs" title={u.devices.map((d) => `${d.device} (since ${when(d.since)})`).join('\n')}>
                      {u.devices.length === 0 ? <span className="text-muted-foreground">offline</span> : <span className="font-semibold">{u.devices.length} signed in</span>}
                    </td>
                    <td className="px-3 py-2 text-xs">{when(u.lastLogin)}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" onClick={() => { const d = window.prompt(`Give ${u.username} how many extra days of access?`, '30'); if (d) act(() => api(`/users/${u.username}/subscription`, 'POST', { action: 'extend', days: Number(d) }), `Added ${d} days for ${u.username}.`) }}>+ Days</Button>
                        {u.devices.length > 0 && (
                          <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Sign ${u.username} out of every device?`)) act(() => api(`/users/${u.username}/sessions`, 'DELETE'), `${u.username} was signed out of all devices.`) }}>Sign out</Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => onMessage(u.username)}><MessageSquare className="h-3.5 w-3.5" /> Message</Button>
                        <Button size="sm" variant="outline" onClick={() => act(() => api(`/users/${u.username}`, 'PATCH', { status: u.status === 'active' ? 'disabled' : 'active' }), `${u.username} is now ${u.status === 'active' ? 'disabled' : 'active'}.`)}>
                          {u.status === 'active' ? 'Disable' : 'Enable'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => act(() => api(`/users/${u.username}`, 'PATCH', { role: u.role === 'admin' ? 'user' : 'admin' }), `${u.username} is now ${u.role === 'admin' ? 'a normal user' : 'an admin'}.`)}>
                          {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`End access for ${u.username} now (they will see the subscribe screen)?`)) act(() => api(`/users/${u.username}/subscription`, 'POST', { action: 'revoke' }), `${u.username} now needs to subscribe.`) }}>End access</Button>
                        <Button size="sm" variant="outline" onClick={() => { const pw = window.prompt(`New password for ${u.username} (min 6 characters):`); if (pw) act(() => api(`/users/${u.username}/password`, 'POST', { password: pw }), `Password for ${u.username} changed.`) }}>Reset password</Button>
                        <Button size="sm" variant="outline" className="text-red-600" onClick={() => { if (window.confirm(`Delete ${u.username} and ALL their saved data? This cannot be undone.`)) act(() => api(`/users/${u.username}`, 'DELETE'), `${u.username} deleted.`) }}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t p-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0 || busy} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /> Newer</Button>
          <span className="text-xs text-muted-foreground">Page {page + 1} of {pages}</span>
          <Button size="sm" variant="outline" disabled={page + 1 >= pages || busy} onClick={() => setPage((p) => p + 1)}>Older <ChevronRight className="h-4 w-4" /></Button>
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------ Gemini keys ------------------------------ */

function KeysTab({ cfg, setCfg, say }: { cfg: Cfg; setCfg: (c: Cfg) => void; say: Say }) {
  const [label, setLabel] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState('')

  const run = async (id: string, fn: () => Promise<any>, after?: (r: any) => void) => {
    setBusy(id)
    try {
      const r = await fn()
      setCfg(r as Cfg)
      after?.(r)
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  const active = cfg.keys.filter((k) => k.enabled).length

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm">
          Dania uses these Gemini keys. Add as many as you like: when one hits its quota or stops working, the app moves to the next one automatically.
          Normal users can never see or change keys.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{active} of {cfg.keys.length} key(s) enabled.</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">Add a key</h2>
        <div className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" />
          <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste Gemini API key (AIza...)" type="password" autoComplete="off" />
          <Button
            disabled={!key.trim() || busy === 'add'}
            onClick={() =>
              run('add', () => api('/keys', 'POST', { label, key }), (r) => {
                say(r.test?.ok, r.test?.ok ? 'Key added and verified.' : `Key added, but Google rejected it: ${r.test?.error || 'unknown error'}`)
                setKey('')
                setLabel('')
              })
            }
          >
            {busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
          </Button>
        </div>
      </Card>

      <Card className="p-0">
        {cfg.keys.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">No keys yet. Dania will not work until you add one.</div>}
        {cfg.keys.map((k, i) => (
          <div key={k.id} className={cn('flex flex-wrap items-center gap-3 p-3', i > 0 && 'border-t')}>
            <div className="min-w-[140px] flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {k.label}
                <Badge tone={k.enabled ? 'green' : 'gray'}>{k.enabled ? 'enabled' : 'disabled'}</Badge>
              </div>
              <div className="font-mono text-xs text-muted-foreground">{k.masked} · added {when(k.addedAt)}</div>
              {k.lastError && <div className="mt-1 text-xs text-red-600">Last error ({when(k.lastErrorAt)}): {k.lastError}</div>}
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" disabled={busy === k.id} onClick={() => run(k.id, () => api(`/keys/${k.id}/test`, 'POST'), (r) => say(r.test?.ok, r.test?.ok ? `${k.label}: works.` : `${k.label}: ${r.test?.error || 'failed'}`))}>
                {busy === k.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => run(k.id, () => api(`/keys/${k.id}`, 'PATCH', { enabled: !k.enabled }))}>
                {k.enabled ? 'Disable' : 'Enable'}
              </Button>
              <Button size="sm" variant="outline" className="text-red-600" onClick={() => window.confirm(`Delete key "${k.label}"?`) && run(k.id, () => api(`/keys/${k.id}`, 'DELETE'))}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  )
}

/* ------------------------------ Google Sheet ------------------------------ */

function SheetTab({ cfg, setCfg, say }: { cfg: Cfg; setCfg: (c: Cfg) => void; say: Say }) {
  const [url, setUrl] = useState(cfg.sheetUrl)
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState<'' | 'test' | 'save'>('')

  const submit = async (testOnly: boolean) => {
    setBusy(testOnly ? 'test' : 'save')
    try {
      const r = await api<Cfg & { message: string }>('/sheet', 'PUT', { url, secret, testOnly })
      if (!testOnly) {
        setCfg(r)
        setSecret('')
      }
      say(true, r.message)
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex items-center gap-3">
        <Database className="h-5 w-5 text-primary" />
        <div className="text-sm">
          Status:{' '}
          {cfg.storage === 'sheet' && <Badge tone="green">connected to Google Sheet</Badge>}
          {cfg.storage === 'local' && <Badge tone="amber">local file (development)</Badge>}
          {cfg.storage === 'none' && <Badge tone="red">not connected</Badge>}
        </div>
      </Card>

      {cfg.sheetFromEnv && (
        <Card className="space-y-1 text-sm">
          <div className="font-semibold">The link to the sheet is set by your hosting dashboard</div>
          <p className="text-muted-foreground">
            It comes from the environment variables <code>APPS_SCRIPT_URL</code> and <code>SHEET_SECRET</code>. To change it, edit those two variables in your host's dashboard and restart the app.
          </p>
        </Card>
      )}
      {cfg.settingsBackup && cfg.settingsBackup.mode !== 'off' && (
        <Card className="flex items-start gap-2 text-sm">
          {cfg.settingsBackup.mode === 'ok' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
          <span>{cfg.settingsBackup.detail}</span>
        </Card>
      )}
      {!cfg.sheetFromEnv && <Card className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="sheet-url">Apps Script Web App URL</Label>
          <Input id="sheet-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/.../exec" spellCheck={false} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sheet-secret">API secret (API_SECRET from Code.gs)</Label>
          <Input id="sheet-secret" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={cfg.sheetSecretSet ? '•••••••• saved (leave empty to keep)' : 'Paste the secret'} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!!busy || !url.trim()} onClick={() => submit(true)}>
            {busy === 'test' && <Loader2 className="h-4 w-4 animate-spin" />} Test connection
          </Button>
          <Button disabled={!!busy} onClick={() => submit(false)}>
            {busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />} {url.trim() ? 'Save & connect' : 'Disconnect'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          The link is tested before it is saved. Only you can change it. If you switch to a different sheet, accounts that exist only in the old sheet will not log in anymore.
        </p>
      </Card>}

      <Card className="text-sm">
        <h2 className="mb-2 font-semibold">How to get the URL</h2>
        <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Open a Google Sheet, then Extensions → Apps Script and paste the contents of <code>apps-script/Code.gs</code>.</li>
          <li>Change <code>API_SECRET</code> at the top to a long random string.</li>
          <li>Deploy → New deployment → Web app → Execute as <b>Me</b>, access <b>Anyone</b>. Copy the URL.</li>
          <li>Paste the URL and the same secret above, then press Test connection.</li>
        </ol>
      </Card>
    </div>
  )
}

/* ------------------------------ Settings ------------------------------ */

function SettingsTab({ cfg, setCfg, say }: { cfg: Cfg; setCfg: (c: Cfg) => void; say: Say }) {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const [busy, setBusy] = useState(false)

  const toggleSignup = async () => {
    try {
      setCfg(await api<Cfg>('/settings', 'PUT', { allowSignup: !cfg.allowSignup }))
      say(true, cfg.allowSignup ? 'Sign-up closed. Only existing users can log in.' : 'Sign-up opened.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    }
  }

  const changePw = async () => {
    if (next !== next2) return say(false, 'The new passwords do not match.')
    setBusy(true)
    try {
      setCfg(await api<Cfg>('/password', 'POST', { current: cur, next }))
      setCur('')
      setNext('')
      setNext2('')
      say(true, 'Admin password changed.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">New user sign-up</div>
          <div className="text-xs text-muted-foreground">When closed, nobody can create an account on the login page.</div>
        </div>
        <Button variant={cfg.allowSignup ? 'outline' : 'default'} onClick={toggleSignup}>
          {cfg.allowSignup ? 'Open — click to close' : 'Closed — click to open'}
        </Button>
      </Card>

      <Card className="space-y-3">
        <div className="text-sm font-semibold">Admin password ({cfg.adminUsername})</div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={(e) => setCur(e.target.value)} />
          <Input type="password" autoComplete="new-password" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} />
          <Input type="password" autoComplete="new-password" placeholder="Repeat new password" value={next2} onChange={(e) => setNext2(e.target.value)} />
        </div>
        <Button disabled={busy || !cur || !next} onClick={changePw}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Change password
        </Button>
      </Card>

      <Card className="space-y-3">
        <div className="text-sm font-semibold">Devices per account</div>
        <p className="text-xs text-muted-foreground">
          How many phones/computers one account can be logged in on at the same time. When someone logs in on one more, their oldest device is signed out automatically (so one paid account
          cannot be shared by many people). You (admin) are not limited.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={async () => {
                try {
                  setCfg(await api<Cfg>('/settings', 'PUT', { maxDevices: n }))
                  say(true, `One account can now be used on ${n} device${n === 1 ? '' : 's'} at a time.`)
                } catch (e) {
                  say(false, e instanceof Error ? e.message : 'Failed')
                }
              }}
              className={cn('h-9 w-9 rounded-full border text-sm font-semibold', cfg.maxDevices === n ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}
            >
              {n}
            </button>
          ))}
        </div>
      </Card>

      <SystemCheck />
    </div>
  )
}

type CheckRow = { id: string; label: string; ok: boolean; detail: string }

/** One click to see whether this host is set up properly (HTTPS, WebSocket, writable folder, database, key ...). */
function SystemCheck() {
  const [rows, setRows] = useState<CheckRow[] | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    const out: CheckRow[] = []
    try {
      const r = await api<{ checks: CheckRow[]; node: string; pid: number; uptimeMin: number }>('/system')
      out.push(...r.checks)
    } catch (e) {
      out.push({ id: 'server', label: 'Server', ok: false, detail: e instanceof Error ? e.message : 'Could not reach the server' })
    }
    const secure = window.location.protocol === 'https:' || window.location.hostname === 'localhost'
    out.push({ id: 'https', label: 'HTTPS (needed for microphone and phone notifications)', ok: secure, detail: secure ? window.location.protocol + '//' + window.location.host : 'This site is opened over http. Turn on HTTPS / SSL in your hosting panel.' })
    const mic = !!navigator.mediaDevices?.getUserMedia
    out.push({ id: 'mic', label: 'Microphone available in this browser', ok: mic, detail: mic ? 'Live Voice can ask for the microphone.' : 'Needs HTTPS (or localhost).' })
    out.push({ id: 'pwa', label: 'Installable app / phone notifications supported here', ok: 'serviceWorker' in navigator && 'PushManager' in window, detail: 'Service worker + push support in this browser.' })
    // real WebSocket handshake to the server (Live Voice needs it)
    const ws = await new Promise<{ ok: boolean; detail: string }>((resolve) => {
      let done = false
      const finish = (ok: boolean, detail: string) => {
        if (!done) {
          done = true
          resolve({ ok, detail })
        }
      }
      try {
        const sock = new WebSocket(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws-check?token=${encodeURIComponent(getToken())}`)
        sock.onmessage = (m) => {
          if (m.data === 'ok') finish(true, 'WebSocket connection works.')
        }
        sock.onerror = () => finish(false, 'The host blocked the WebSocket. Ask your host to enable WebSocket / "websockets" for this Node app (Live Voice needs it).')
        sock.onclose = () => finish(false, 'The WebSocket was closed before it answered. Ask your host to allow WebSockets.')
        setTimeout(() => finish(false, 'No answer in 6 seconds. WebSocket may be blocked by the host.'), 6000)
      } catch {
        finish(false, 'This browser could not open a WebSocket.')
      }
    })
    out.push({ id: 'ws', label: 'WebSocket (Live Voice)', ...ws })
    setRows(out)
    setBusy(false)
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">System check</div>
          <div className="text-xs text-muted-foreground">Run this after you host the app. Anything red tells you what to ask your hosting provider.</div>
        </div>
        <Button variant="outline" onClick={run} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Run check</Button>
      </div>
      {rows && (
        <ul className="divide-y rounded-lg border">
          {rows.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5 px-3 py-2.5 text-sm">
              {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
              <div>
                <div className="font-medium">{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/* ------------------------------ Branding ------------------------------ */

function BrandTab({ cfg, setCfg, say }: { cfg: Cfg; setCfg: (c: Cfg) => void; say: Say }) {
  const [name, setName] = useState(cfg.brandName)
  const [busy, setBusy] = useState('')
  const [al, setAl] = useState('')

  const saveAl = async (remove: boolean) => {
    setBusy('al')
    try {
      setCfg(remove ? await api<Cfg>('/assetlinks', 'DELETE') : await api<Cfg>('/assetlinks', 'PUT', { json: al }))
      if (!remove) setAl('')
      say(true, remove ? 'Android link file removed.' : 'Android link file saved.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  const saveName = async () => {
    setBusy('name')
    try {
      setCfg(await api<Cfg>('/brand', 'PUT', { name }))
      await refreshBrand()
      say(true, 'Name saved.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  const upload = (file: File | undefined) => {
    if (!file) return
    if (file.type !== 'image/png') return say(false, 'Please choose a PNG file (square, ideally 512x512).')
    setBusy('logo')
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        setCfg(await api<Cfg>('/logo', 'POST', { dataUrl: reader.result }))
        await refreshBrand()
        say(true, 'Logo updated everywhere (header, login page and app icon).')
      } catch (e) {
        say(false, e instanceof Error ? e.message : 'Failed')
      } finally {
        setBusy('')
      }
    }
    reader.onerror = () => {
      setBusy('')
      say(false, 'Could not read that file.')
    }
    reader.readAsDataURL(file)
  }

  const removeLogo = async () => {
    setBusy('logo')
    try {
      setCfg(await api<Cfg>('/logo', 'DELETE'))
      await refreshBrand()
      say(true, 'Back to the default logo.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-4">
        <BrandLogo className="h-20 w-20 rounded-2xl shadow" />
        <div className="min-w-[200px] flex-1 space-y-2">
          <div className="text-sm font-semibold">App logo {cfg.hasLogo ? <Badge tone="green">custom</Badge> : <Badge tone="gray">default</Badge>}</div>
          <p className="text-xs text-muted-foreground">
            Upload a <b>square PNG</b> (512x512 is best). It is used in the app header, on the login page, as the browser icon and as the Android app icon.
          </p>
          <div className="flex flex-wrap gap-2">
            <label className={cn('inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground', busy === 'logo' && 'pointer-events-none opacity-50')}>
              {busy === 'logo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload logo
              <input type="file" accept="image/png" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {cfg.hasLogo && (
              <Button variant="outline" disabled={busy === 'logo'} onClick={removeLogo}>Use default logo</Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="brand-name">App name (shown in the header and on the home-screen icon)</Label>
          <Input id="brand-name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button disabled={busy === 'name' || !name.trim() || name.trim() === cfg.brandName} onClick={saveName}>
          {busy === 'name' && <Loader2 className="h-4 w-4 animate-spin" />} Save name
        </Button>
        <p className="text-xs text-muted-foreground">An installed Android app keeps its old name/icon until it is reinstalled or rebuilt.</p>
      </Card>

      <Card className="space-y-3">
        <div className="text-sm font-semibold">Android app link file {cfg.hasAssetLinks ? <Badge tone="green">saved</Badge> : <Badge tone="gray">not set</Badge>}</div>
        <p className="text-xs text-muted-foreground">
          Only needed after you turn this site into an Android app. Paste the <code>assetlinks.json</code> content your APK builder gives you; it is then served at
          <code> /.well-known/assetlinks.json</code> so the app opens full-screen without a browser bar.
        </p>
        <textarea
          value={al}
          onChange={(e) => setAl(e.target.value)}
          rows={5}
          spellCheck={false}
          placeholder='[{"relation":["delegate_permission/common.handle_all_urls"],"target":{...}}]'
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs"
        />
        <div className="flex gap-2">
          <Button disabled={busy === 'al' || !al.trim()} onClick={() => saveAl(false)}>
            {busy === 'al' && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </Button>
          {cfg.hasAssetLinks && <Button variant="outline" disabled={busy === 'al'} onClick={() => saveAl(true)}>Remove</Button>}
        </div>
      </Card>
    </div>
  )
}

/* ------------------------------ Notifications ------------------------------ */

type NoticeStat = { id: string; title: string; body: string; createdAt: string; to?: string[]; total: number; seen: { username: string; at: string }[]; unseen: string[]; unseenCount: number; listComplete: boolean }

function NotifyTab({ say, prefill }: { say: Say; prefill: string[] }) {
  const [to, setTo] = useState<string[]>(prefill)
  const [who, setWho] = useState('')
  const [sugg, setSugg] = useState<string[]>([])
  const [items, setItems] = useState<NoticeStat[] | null>(null)
  const [devices, setDevices] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [push, setPush] = useState(true)
  const [sending, setSending] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: NoticeStat[]; pushDevices: number }>('/notifications')
      setItems(r.items)
      setDevices(r.pushDevices)
    } catch (e) {
      setItems([])
      say(false, e instanceof Error ? e.message : 'Could not load notifications')
    }
  }, [say])

  useEffect(() => {
    load()
  }, [load])

  // username suggestions while typing
  useEffect(() => {
    const t = who.trim().toLowerCase()
    if (t.length < 1) return setSugg([])
    const id = setTimeout(async () => {
      try {
        const r = await api<{ users: { username: string }[] }>(`/users?limit=6&q=${encodeURIComponent(t)}`)
        setSugg(r.users.map((u) => u.username).filter((u) => !to.includes(u)))
      } catch {
        setSugg([])
      }
    }, 250)
    return () => clearTimeout(id)
  }, [who, to])

  const add = (u: string) => {
    if (u && !to.includes(u) && to.length < 50) setTo([...to, u])
    setWho('')
    setSugg([])
  }

  const send = async () => {
    setSending(true)
    try {
      const r = await api<{ push: { sent: number; failed: number } }>('/notifications', 'POST', { title, body, push, to: to.length ? to : undefined })
      setTitle('')
      setBody('')
      const target = to.length ? (to.length === 1 ? to[0] : `${to.length} people`) : 'everyone'
      setTo([])
      say(true, push ? `Sent to ${target}. Phone alerts: ${r.push.sent} delivered${r.push.failed ? `, ${r.push.failed} failed` : ''}.` : `Sent to ${target}.`)
      await load()
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">Send a message</h2>
        <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">To:</span>
            <button type="button" onClick={() => setTo([])} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', to.length === 0 ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>Everyone</button>
            {to.map((u) => (
              <span key={u} className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2.5 py-1 text-xs font-semibold">
                {u}
                <button type="button" onClick={() => setTo(to.filter((x) => x !== u))} aria-label={`Remove ${u}`}><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
          <div className="relative">
            <Input value={who} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(sugg[0] || who.trim().toLowerCase()) } }} placeholder="Add a specific user (type a name)..." autoComplete="off" />
            {sugg.length > 0 && (
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border bg-card shadow-lg">
                {sugg.map((u) => (
                  <button key={u} type="button" onClick={() => add(u)} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent">{u}</button>
                ))}
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{to.length ? 'Only the people above will get this message. Nobody else sees it.' : 'Nobody picked: the message goes to everyone.'}</p>
        </div>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Title (e.g. New lesson added)" />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1000}
          rows={4}
          placeholder="Message..."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} className="h-4 w-4" />
            Also send as a phone notification
            <span className="text-xs text-muted-foreground">({devices} phone{devices === 1 ? '' : 's'} registered)</span>
          </label>
          <Button disabled={sending || !title.trim() || !body.trim()} onClick={send}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {to.length ? 'Send' : 'Send to everyone'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Everyone sees it under the bell icon with a red badge. Phone notifications reach users who turned on "phone alerts" in the bell menu. People who sign up later do not see older messages.
        </p>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Sent messages</h2>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button>
      </div>

      {items === null && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
      {items !== null && items.length === 0 && <Card className="text-center text-sm text-muted-foreground">Nothing sent yet.</Card>}
      {items?.map((n) => {
        const pct = n.total ? Math.round((n.seen.length / n.total) * 100) : 0
        const isOpen = open === n.id
        return (
          <Card key={n.id} className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold">{n.title}</div>
                <div className="text-xs text-muted-foreground">{when(n.createdAt)} · To: <b>{n.to ? n.to.join(', ') : 'everyone'}</b></div>
              </div>
              <Button size="sm" variant="outline" className="text-red-600" onClick={async () => {
                if (!window.confirm('Delete this message for everyone?')) return
                try { await api(`/notifications/${n.id}`, 'DELETE'); await load() } catch (e) { say(false, e instanceof Error ? e.message : 'Failed') }
              }}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.body}</p>
            <button type="button" onClick={() => setOpen(isOpen ? null : n.id)} className="flex w-full items-center gap-3 rounded-lg bg-muted/50 px-3 py-2 text-left">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-emerald-500" style={{ width: pct + '%' }} /></div>
              <span className="text-xs font-semibold tabular-nums">{n.seen.length}/{n.total} seen{!n.listComplete ? ` · ${n.unseenCount} not yet` : ''}</span>
              <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
            </button>
            {isOpen && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs font-semibold text-emerald-600">Seen ({n.seen.length})</div>
                  <ul className="max-h-48 space-y-0.5 overflow-y-auto text-sm">
                    {n.seen.length === 0 && <li className="text-muted-foreground">Nobody yet.</li>}
                    {n.seen.map((u) => (
                      <li key={u.username} className="flex justify-between gap-2"><span>{u.username}</span><span className="text-xs text-muted-foreground">{when(u.at)}</span></li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="mb-1 text-xs font-semibold text-red-600">Not seen yet ({n.unseenCount})</div>
                  <ul className="max-h-48 space-y-0.5 overflow-y-auto text-sm">
                    {!n.listComplete && <li className="text-muted-foreground">Too many users to list names; {n.unseenCount} have not opened it yet.</li>}
                    {n.listComplete && n.unseen.length === 0 && <li className="text-muted-foreground">{n.to ? 'They have seen it.' : 'Everyone has seen it.'}</li>}
                    {n.unseen.map((u) => <li key={u}>{u}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

/* ------------------------------ Contact ------------------------------ */

function ContactTab({ cfg, setCfg, say }: { cfg: Cfg; setCfg: (c: Cfg) => void; say: Say }) {
  const [wa, setWa] = useState(cfg.contact.whatsapp)
  const [fb, setFb] = useState(cfg.contact.facebook)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      const r = await api<Cfg>('/contact', 'PUT', { whatsapp: wa, facebook: fb })
      setCfg(r)
      setWa(r.contact.whatsapp)
      setFb(r.contact.facebook)
      await refreshBrand()
      say(true, 'Contact details saved. Empty fields are hidden from users.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="c-wa">WhatsApp number (with country code)</Label>
          <Input id="c-wa" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} placeholder="e.g. 8801712345678" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-fb">Facebook (profile link, username or ID)</Label>
          <Input id="c-fb" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="e.g. https://facebook.com/yourname" spellCheck={false} />
        </div>
        <Button disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save</Button>
        <p className="text-xs text-muted-foreground">
          Leave a field empty to hide that button. Users see these on the login page ("Forgot your password?") and under the help icon in the app header.
        </p>
      </Card>
      <Card className="space-y-2">
        <div className="text-sm font-semibold">What users see right now</div>
        {cfg.contact.whatsapp || cfg.contact.facebook ? <ContactLinks username="user" /> : <p className="text-sm text-muted-foreground">Nothing: no contact button is shown.</p>}
      </Card>
    </div>
  )
}

/* ------------------------------ Payments ------------------------------ */

type PayRow = { id: string; username: string; planName: string; amount: number; days: number; method: string; trxId: string; senderNumber: string; note: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; decidedAt: string; decidedNote: string; grantedUntil: string }

function PaymentsTab({ say, currency, onChanged }: { say: Say; currency: string; onChanged: () => void }) {
  const [rows, setRows] = useState<PayRow[] | null>(null)
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [busy, setBusy] = useState('')
  const sym = (n: number) => (currency === 'BDT' ? `৳${n}` : `${n} ${currency}`)

  const load = useCallback(async () => {
    try {
      setRows((await api<{ payments: PayRow[] }>(`/payments${filter === 'pending' ? '?status=pending' : ''}`)).payments)
    } catch (e) {
      setRows([])
      say(false, e instanceof Error ? e.message : 'Could not load payments')
    }
  }, [filter, say])

  useEffect(() => {
    load()
  }, [load])

  const decide = async (p: PayRow, approve: boolean) => {
    let body: Record<string, unknown> = {}
    if (approve) {
      const d = window.prompt(`Approve ${sym(p.amount)} from ${p.username}?\nDays of access to give:`, String(p.days))
      if (d === null) return
      body = { days: Number(d) }
    } else {
      const r = window.prompt(`Reject this payment from ${p.username}? Reason (shown to the user):`, '')
      if (r === null) return
      body = { reason: r }
    }
    setBusy(p.id)
    try {
      await api(`/payments/${p.id}/${approve ? 'approve' : 'reject'}`, 'POST', body)
      say(true, approve ? `Approved. ${p.username} now has access.` : 'Rejected. The user was told.')
      await load()
      onChanged()
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {(['pending', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', filter === f ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>
            {f === 'pending' ? 'Waiting for approval' : 'All payments'}
          </button>
        ))}
        <Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button>
        <span className="text-xs text-muted-foreground">Check the TrxID in your bKash / Nagad / bank app before approving.</span>
      </div>
      {rows === null && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
      {rows !== null && rows.length === 0 && <Card className="text-center text-sm text-muted-foreground">{filter === 'pending' ? 'No payments are waiting.' : 'No payments yet.'}</Card>}
      {rows?.map((p) => (
        <Card key={p.id} className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">{p.username} <span className="font-normal text-muted-foreground">· {p.planName}</span></div>
              <div className="text-xs text-muted-foreground">{when(p.createdAt)}</div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold">{sym(p.amount)}</div>
              <Badge tone={p.status === 'approved' ? 'green' : p.status === 'rejected' ? 'red' : 'amber'}>{p.status}</Badge>
            </div>
          </div>
          <div className="grid gap-1 rounded-lg bg-muted/40 p-2.5 text-sm sm:grid-cols-2">
            <div><span className="text-muted-foreground">Method: </span><b className="uppercase">{p.method}</b></div>
            <div><span className="text-muted-foreground">TrxID: </span><b className="font-mono">{p.trxId}</b></div>
            <div><span className="text-muted-foreground">Paid from: </span><b>{p.senderNumber || '—'}</b></div>
            <div><span className="text-muted-foreground">Days: </span><b>{p.days}</b></div>
            {p.note && <div className="sm:col-span-2"><span className="text-muted-foreground">Note: </span>{p.note}</div>}
          </div>
          {p.status === 'pending' ? (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy === p.id} onClick={() => decide(p, true)}>{busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Approve</Button>
              <Button size="sm" variant="outline" className="text-red-600" disabled={busy === p.id} onClick={() => decide(p, false)}><XCircle className="h-4 w-4" /> Reject</Button>
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">
              {p.status === 'approved' ? `Approved ${when(p.decidedAt)} · active until ${when(p.grantedUntil)}` : `Rejected ${when(p.decidedAt)}${p.decidedNote ? ' · ' + p.decidedNote : ''}`}
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}

/* ------------------------------ Billing settings ------------------------------ */

type PlanForm = { id?: string; name: string; days: string; price: string }
type BillingForm = {
  enabled: boolean
  trialDays: string
  plans: PlanForm[]
  bkash: string
  nagad: string
  bank: { bankName: string; accountName: string; accountNumber: string; routingNumber: string; branch: string }
  instructions: string
}

function BillingTab({ say }: { say: Say }) {
  const [f, setF] = useState<BillingForm | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<{ billing: any }>('/billing')
      .then(({ billing: b }) =>
        setF({
          enabled: b.enabled,
          trialDays: String(b.trialDays),
          plans: b.plans.map((p: any) => ({ id: p.id, name: p.name, days: String(p.days), price: String(p.price) })),
          bkash: b.bkash.number,
          nagad: b.nagad.number,
          bank: b.bank,
          instructions: b.instructions,
        }),
      )
      .catch((e) => say(false, e instanceof Error ? e.message : 'Could not load billing settings'))
  }, [say])

  if (!f) return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
  const set = (patch: Partial<BillingForm>) => setF({ ...f, ...patch })
  const setPlan = (i: number, patch: Partial<PlanForm>) => set({ plans: f.plans.map((p, j) => (j === i ? { ...p, ...patch } : p)) })

  const save = async () => {
    setBusy(true)
    try {
      await api('/billing', 'PUT', {
        enabled: f.enabled,
        trialDays: Number(f.trialDays),
        plans: f.plans.map((p) => ({ id: p.id, name: p.name, days: Number(p.days), price: Number(p.price) })),
        bkash: { number: f.bkash },
        nagad: { number: f.nagad },
        bank: f.bank,
        instructions: f.instructions,
      })
      say(true, 'Billing settings saved. Users see the new prices and payment details at once.')
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Paid subscription</div>
            <div className="text-xs text-muted-foreground">When off, everybody can use the app for free (no trial, no payment).</div>
          </div>
          <Button variant={f.enabled ? 'outline' : 'default'} onClick={() => set({ enabled: !f.enabled })}>{f.enabled ? 'On — click to turn off' : 'Off — click to turn on'}</Button>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trial-days">Free trial for new users (days)</Label>
          <Input id="trial-days" type="number" min={0} max={365} value={f.trialDays} onChange={(e) => set({ trialDays: e.target.value })} className="max-w-[160px]" />
          <p className="text-xs text-muted-foreground">Starts when the user signs up. 0 = no trial. Existing users keep the trial they already have.</p>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="text-sm font-semibold">Plans and prices (BDT ৳)</div>
        {f.plans.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_100px_auto] items-end gap-2">
            <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={p.name} maxLength={30} onChange={(e) => setPlan(i, { name: e.target.value })} /></div>
            <div className="space-y-1"><Label className="text-xs">Days</Label><Input type="number" min={1} value={p.days} onChange={(e) => setPlan(i, { days: e.target.value })} /></div>
            <div className="space-y-1"><Label className="text-xs">Price ৳</Label><Input type="number" min={0} value={p.price} onChange={(e) => setPlan(i, { price: e.target.value })} /></div>
            <Button variant="outline" size="sm" className="text-red-600" disabled={f.plans.length <= 1} onClick={() => set({ plans: f.plans.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        ))}
        <Button variant="outline" size="sm" disabled={f.plans.length >= 6} onClick={() => set({ plans: [...f.plans, { name: '', days: '30', price: '0' }] })}><Plus className="h-4 w-4" /> Add plan</Button>
      </Card>

      <Card className="space-y-3">
        <div className="text-sm font-semibold">Where users send the money</div>
        <p className="text-xs text-muted-foreground">Fill only what you accept. Empty methods are hidden from users.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="bk">bKash number</Label><Input id="bk" inputMode="tel" value={f.bkash} onChange={(e) => set({ bkash: e.target.value })} placeholder="01XXXXXXXXX" /></div>
          <div className="space-y-1.5"><Label htmlFor="ng">Nagad number</Label><Input id="ng" inputMode="tel" value={f.nagad} onChange={(e) => set({ nagad: e.target.value })} placeholder="01XXXXXXXXX" /></div>
        </div>
        <div className="rounded-lg border p-3">
          <div className="mb-2 text-sm font-medium">Bank account</div>
          <div className="grid gap-3 sm:grid-cols-2">
            {([['bankName', 'Bank name'], ['accountName', 'Account name'], ['accountNumber', 'Account number'], ['routingNumber', 'Routing number'], ['branch', 'Branch']] as const).map(([k, label]) => (
              <div key={k} className="space-y-1.5"><Label>{label}</Label><Input value={f.bank[k]} onChange={(e) => set({ bank: { ...f.bank, [k]: e.target.value } })} /></div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">The bank option appears once an account number is entered.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ins">Instructions shown to users</Label>
          <textarea id="ins" rows={3} maxLength={600} value={f.instructions} onChange={(e) => set({ instructions: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        </div>
      </Card>

      <Button disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save billing settings</Button>
    </div>
  )
}
