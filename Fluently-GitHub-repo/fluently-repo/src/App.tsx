import { Suspense, lazy, useState } from 'react'
import { PlannerProvider } from './hooks/usePlanner'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import Roadmap from './pages/Roadmap'
import Lessons from './pages/Lessons'
import Resources from './pages/Resources'
import Vocab from './pages/Vocab'
import Journal from './pages/Journal'
import Progress from './pages/Progress'
import Strategy from './pages/Strategy'
import DaniaApp from './dania/DaniaApp'
import LoginPage from './auth/LoginPage'
import ChangePassword from './auth/ChangePassword'
import { BrandLogo, useBrand } from './brand/brand'
import { ContactMenu } from './brand/Contact'
import NotificationBell from './notify/NotificationBell'
import { useAuth } from './auth/AuthProvider'
import { BillingProvider, useBilling, dateText } from './billing/BillingProvider'
import Subscribe from './billing/Subscribe'
import LockedShell from './billing/LockedShell'
import { cn } from './lib/shadcn/utils'

// Admin screens are a separate download that only the admin ever requests
const Admin = lazy(() => import('./pages/Admin'))
import { usePlanner } from './hooks/usePlanner'
import { CalendarCheck, BookOpen, ExternalLink, BookMarked, Layers, NotebookPen, TrendingUp, Compass, Cloud, CloudOff, Loader2, Mic, LogOut, ShieldCheck, KeyRound, CreditCard } from 'lucide-react'

const NAV = [
  { to: '/', label: 'Today', icon: CalendarCheck },
  { to: '/roadmap', label: 'Roadmap', icon: Layers },
  { to: '/lessons', label: 'Lessons', icon: BookOpen },
  { to: '/resources', label: 'Resources', icon: ExternalLink },
  { to: '/vocab', label: 'Vocab', icon: BookMarked },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: '/strategy', label: 'Strategy', icon: Compass },
  { to: '/dania', label: 'Dania AI', icon: Mic },
]
const NAV_PAY = { to: '/subscribe', label: 'Subscription', icon: CreditCard }

export default function App() {
  const { status, username } = useAuth()
  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }
  if (status === 'out') return <LoginPage />
  // key = username: switching accounts always starts from that account's own data
  return (
    <BillingProvider key={username}>
      <AccessGate username={username} />
    </BillingProvider>
  )
}

// After the free trial / subscription ends only the subscribe screen is shown (the server enforces it too)
function AccessGate({ username }: { username: string }) {
  const { loading, status } = useBilling()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }
  if (status && !status.hasAccess) return <LockedShell />
  return (
    <PlannerProvider username={username}>
      <Shell />
    </PlannerProvider>
  )
}

function TrialBanner() {
  const { status } = useBilling()
  if (!status || (status.status !== 'trial' && !(status.status === 'subscribed' && status.daysLeft <= 5))) return null
  const trial = status.status === 'trial'
  return (
    <NavLink
      to="/subscribe"
      className={cn(
        'block border-b px-4 py-1.5 text-center text-xs font-semibold',
        trial ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
      )}
    >
      {trial
        ? `Free trial: ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left (ends ${dateText(status.endsAt)}) · Subscribe`
        : `Your subscription ends in ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} · Renew`}
    </NavLink>
  )
}

function UserChip() {
  const { username, display, isAdmin, logout } = useAuth()
  const { flush } = usePlanner()
  const [pw, setPw] = useState(false)
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-muted-foreground">
      <button type="button" onClick={() => setPw(true)} className="flex max-w-[130px] items-center gap-1 truncate hover:text-foreground" title="Change password">
        <KeyRound className="h-3 w-3 shrink-0" />
        <span className="truncate">@{display || username}</span>
      </button>
      {pw && <ChangePassword onClose={() => setPw(false)} />}
      {isAdmin && <span className="rounded bg-primary px-1 py-px text-[9px] font-bold uppercase text-primary-foreground">admin</span>}
      <button
        type="button"
        onClick={async () => {
          await flush()
          logout()
        }}
        className="grid h-6 w-6 place-items-center rounded-full hover:bg-accent hover:text-foreground"
        title="Log out"
        aria-label="Log out"
      >
        <LogOut className="h-3.5 w-3.5" />
      </button>
    </span>
  )
}

function SyncChip() {
  const { cloud } = usePlanner()
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
        cloud.state === 'error' ? 'border-red-200 text-red-600 dark:border-red-900 dark:text-red-400' : 'border-border text-muted-foreground',
      )}
      title={cloud.message || 'Sync status'}
    >
      {cloud.state === 'connecting' || cloud.state === 'saving' ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : cloud.state === 'error' ? (
        <CloudOff className="h-3 w-3" />
      ) : (
        <Cloud className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
      )}
      {cloud.state === 'connecting' && 'Connecting'}
      {cloud.state === 'ready' && 'Synced'}
      {cloud.state === 'saving' && 'Saving...'}
      {cloud.state === 'saved' && 'Saved'}
      {cloud.state === 'error' && 'Offline'}
    </span>
  )
}

function Shell() {
  const { isAdmin, username } = useAuth()
  const brand = useBrand()
  const path = useLocation().pathname
  const wide = path.startsWith('/dania') || path.startsWith('/admin')
  const nav = isAdmin ? [...NAV, { to: '/admin', label: 'Admin', icon: ShieldCheck }] : [...NAV, NAV_PAY]
  return (
      <div className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-9 w-9 rounded-xl" />
              <div className="leading-tight">
                <div className="text-sm font-bold">{brand.name}</div>
                <div className="text-[11px] text-muted-foreground">IELTS · 5-month planner</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SyncChip />
              <NotificationBell />
              <ContactMenu username={username} />
              <UserChip />
            </div>
            <nav className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1">
              {nav.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                      isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                    )
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        </header>
        <TrialBanner />

        <main className={cn('mx-auto px-4 py-5', wide ? 'max-w-7xl' : 'max-w-6xl')}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/roadmap" element={<Roadmap />} />
            <Route path="/lessons" element={<Lessons />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/vocab" element={<Vocab />} />
            <Route path="/journal" element={<Journal />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/strategy" element={<Strategy />} />
            <Route path="/dania" element={<DaniaApp />} />
            <Route path="/subscribe" element={<Subscribe />} />
            <Route path="/admin" element={<Suspense fallback={<Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}><Admin /></Suspense>} />
          </Routes>
        </main>

        <footer className="pb-8 pt-4 text-center text-xs text-muted-foreground">
          Built for consistent self-study · Free resources only · Consistency &gt; Intensity
        </footer>
      </div>
  )
}
