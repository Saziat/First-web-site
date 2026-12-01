import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { authFetch } from '../auth/session'

export type Plan = { id: string; name: string; days: number; price: number }
export type Method = { id: 'bkash' | 'nagad' | 'bank'; label: string; fields: { label: string; value: string }[] }
export type BillingStatus = {
  billingEnabled: boolean
  status: 'admin' | 'free' | 'trial' | 'subscribed' | 'locked'
  hasAccess: boolean
  endsAt: string
  daysLeft: number
  trialDays: number
  currency: string
  plans: Plan[]
  methods: Method[]
  instructions: string
}

type Ctx = { loading: boolean; status: BillingStatus | null; refresh: () => Promise<void> }
const BillingCtx = createContext<Ctx | null>(null)

export const money = (n: number, currency: string) => (currency === 'BDT' ? `৳${n}` : `${n} ${currency}`)
export const dateText = (iso: string) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '')

export function BillingProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<BillingStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const lockedRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const res = await authFetch('/api/billing/status')
      const j = await res.json()
      if (j?.ok) {
        setStatus(j as BillingStatus)
        lockedRef.current = !j.hasAccess
      }
    } catch {
      /* offline: keep the last known status */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    // locked users wait for the admin to approve, so check more often
    const id = setInterval(() => document.visibilityState === 'visible' && refresh(), lockedRef.current ? 15000 : 60000)
    const tick = setInterval(() => lockedRef.current && document.visibilityState === 'visible' && refresh(), 15000)
    const onVis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('billing:locked', refresh)
    return () => {
      clearInterval(id)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('billing:locked', refresh)
    }
  }, [refresh])

  const value = useMemo(() => ({ loading, status, refresh }), [loading, status, refresh])
  return <BillingCtx.Provider value={value}>{children}</BillingCtx.Provider>
}

export function useBilling(): Ctx {
  const c = useContext(BillingCtx)
  if (!c) throw new Error('useBilling must be used inside BillingProvider')
  return c
}
