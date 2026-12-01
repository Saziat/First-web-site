import { useState } from 'react'
import { KeyRound, LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import ChangePassword from '../auth/ChangePassword'
import { BrandLogo, useBrand } from '../brand/brand'
import { ContactMenu } from '../brand/Contact'
import NotificationBell from '../notify/NotificationBell'
import Subscribe from './Subscribe'

/** What a user sees after the free trial / subscription has ended: only the subscribe screen. */
export default function LockedShell() {
  const { username, display, logout } = useAuth()
  const brand = useBrand()
  const [pw, setPw] = useState(false)
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="h-9 w-9 rounded-xl" />
            <div className="text-sm font-bold">{brand.name}</div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <ContactMenu username={username} />
            <span className="inline-flex items-center gap-1 rounded-full border border-border py-0.5 pl-2.5 pr-1 text-[11px] font-medium text-muted-foreground">
              <button type="button" onClick={() => setPw(true)} className="flex max-w-[130px] items-center gap-1 truncate hover:text-foreground" title="Change password">
                <KeyRound className="h-3 w-3 shrink-0" />
                <span className="truncate">@{display || username}</span>
              </button>
              {pw && <ChangePassword onClose={() => setPw(false)} />}
              <button type="button" onClick={logout} className="grid h-6 w-6 place-items-center rounded-full hover:bg-accent hover:text-foreground" title="Log out" aria-label="Log out">
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </span>
          </div>
        </div>
      </header>
      <main className="px-4 py-6">
        <Subscribe />
      </main>
    </div>
  )
}
