// Phone notifications (web push). Works on Android Chrome / the installed app; needs HTTPS.
import { authFetch } from '../auth/session'

export type PushState = 'unsupported' | 'denied' | 'off' | 'on'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}

async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  return reg
}

async function sendToServer(sub: PushSubscription) {
  const res = await authFetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  })
  return (await res.json())?.ok === true
}

export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  try {
    const reg = await registration()
    return (await reg.pushManager.getSubscription()) ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

/** Ask permission, subscribe this phone/browser and register it for the logged-in user. */
export async function enablePush(): Promise<PushState | 'error'> {
  if (!pushSupported()) return 'unsupported'
  try {
    const perm = await Notification.requestPermission()
    if (perm === 'denied') return 'denied'
    if (perm !== 'granted') return 'off'
    const reg = await registration()
    const keyRes = await (await authFetch('/api/push/key')).json()
    if (!keyRes?.publicKey) return 'error'
    const sub =
      (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(keyRes.publicKey) as BufferSource }))
    return (await sendToServer(sub)) ? 'on' : 'error'
  } catch {
    return 'error'
  }
}

/** Keep the server's record of this device fresh (e.g. after another account logged in on it). */
export async function syncPush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return
    const reg = await registration()
    const sub = await reg.pushManager.getSubscription()
    if (sub) await sendToServer(sub)
  } catch {
    /* ignore */
  }
}

export async function disablePush() {
  try {
    const reg = await registration()
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await authFetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      })
      await sub.unsubscribe()
    }
  } catch {
    /* ignore */
  }
}
