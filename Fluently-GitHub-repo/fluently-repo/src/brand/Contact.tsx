import { useEffect, useRef, useState } from 'react'
import { LifeBuoy } from 'lucide-react'
import { useBrand } from './brand'
import { cn } from '../lib/shadcn/utils'

const WhatsAppIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
)

const FacebookIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
)

/** WhatsApp / Facebook buttons. Each one appears only if the admin has filled it in. */
export function ContactLinks({ username, className }: { username?: string; className?: string }) {
  const { name, contact } = useBrand()
  if (!contact.whatsapp && !contact.facebook) return null
  const text = encodeURIComponent(`Hello admin, I am ${username || 'a user'} from the ${name} app. I need help.`)
  const base = 'inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90'
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {contact.whatsapp && (
        <a href={`https://wa.me/${contact.whatsapp}?text=${text}`} target="_blank" rel="noopener noreferrer" className={cn(base, 'bg-[#25D366]')}>
          <WhatsAppIcon className="h-4 w-4" /> WhatsApp
        </a>
      )}
      {contact.facebook && (
        <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className={cn(base, 'bg-[#1877F2]')}>
          <FacebookIcon className="h-4 w-4" /> Facebook
        </a>
      )}
    </div>
  )
}

/** Header button that opens the contact options (hidden when the admin set none). */
export function ContactMenu({ username }: { username?: string }) {
  const { contact } = useBrand()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [mobileTop, setMobileTop] = useState<number | null>(null) // phones: menu spans the screen width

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

  if (!contact.whatsapp && !contact.facebook) return null
  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => {
          const r = box.current?.getBoundingClientRect()
          setMobileTop(window.innerWidth < 640 && r ? r.bottom + 8 : null)
          setOpen((o) => !o)
        }}
        className="grid h-7 w-7 place-items-center rounded-full border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
        title="Contact admin"
        aria-label="Contact admin"
      >
        <LifeBuoy className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          style={mobileTop !== null ? { top: mobileTop } : undefined}
          className={cn(
            'z-50 rounded-xl border bg-card p-3 text-card-foreground shadow-xl',
            mobileTop !== null ? 'fixed left-2 right-2' : 'absolute right-0 top-full mt-2 w-60',
          )}
        >
          <div className="mb-2 text-sm font-semibold">Contact admin</div>
          <ContactLinks username={username} className="flex-col" />
        </div>
      )}
    </div>
  )
}
