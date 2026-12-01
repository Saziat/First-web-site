import { useEffect, useState } from 'react'
import { cn } from '../lib/shadcn/utils'

type Contact = { whatsapp: string; facebook: string }
type Brand = { name: string; logoV: number; contact: Contact }

let cache: Brand | null = null
const listeners = new Set<(b: Brand) => void>()

/** Reload the name/logo from the server (after the admin changed them). */
export function refreshBrand(): Promise<void> {
  return fetch('/api/storage-info')
    .then((r) => r.json())
    .then((d) => {
      if (d?.brand) {
        cache = { ...(d.brand as { name: string; logoV: number }), contact: d.contact || { whatsapp: '', facebook: '' } }
        listeners.forEach((l) => l(cache as Brand))
      }
    })
    .catch(() => undefined)
}

export function useBrand(): Brand {
  const [b, setB] = useState<Brand>(cache ?? { name: 'Fluently', logoV: 0, contact: { whatsapp: '', facebook: '' } })
  useEffect(() => {
    listeners.add(setB)
    if (cache) setB(cache)
    else refreshBrand()
    return () => {
      listeners.delete(setB)
    }
  }, [])
  useEffect(() => {
    document.title = `${b.name} · IELTS`
  }, [b.name])
  return b
}

/** The brand logo (uploaded by the admin, or the default monogram). */
export function BrandLogo({ className }: { className?: string }) {
  const { name, logoV } = useBrand()
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div className={cn('grid place-items-center bg-gradient-to-br from-blue-800 to-indigo-600 text-[10px] font-black text-white', className)}>
        {name.length <= 3 ? name.toUpperCase() : name.charAt(0).toUpperCase()}
      </div>
    )
  }
  return <img src={`/brand/logo.png?v=${logoV}`} alt={`${name} logo`} className={cn('object-cover', className)} onError={() => setFailed(true)} />
}
