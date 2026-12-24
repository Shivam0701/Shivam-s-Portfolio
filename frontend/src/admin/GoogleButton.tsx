import { useEffect, useRef } from 'react'

/* Google Identity Services: renders Google's own sign-in button and hands back an ID token,
   which the backend verifies (signature, audience, expiry) and checks against ADMIN_EMAILS. */

interface GoogleId {
  initialize(opts: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: 'popup' }): void
  renderButton(el: HTMLElement, opts: Record<string, string | number>): void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

const SRC = 'https://accounts.google.com/gsi/client'
let loading: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(s)
  })
  return loading
}

export function GoogleButton({ clientId, onCredential, onError }: { clientId: string; onCredential: (c: string) => void; onError: (m: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const cb = useRef({ onCredential, onError })
  useEffect(() => {
    cb.current = { onCredential, onError }
  })

  useEffect(() => {
    let cancelled = false
    loadScript().then(
      () => {
        const id = window.google?.accounts.id
        if (cancelled || !id || !box.current) return
        id.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          callback: (r) => (r.credential ? cb.current.onCredential(r.credential) : cb.current.onError('Google sign-in was cancelled')),
        })
        id.renderButton(box.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 300 })
      },
      (e: Error) => !cancelled && cb.current.onError(e.message),
    )
    return () => {
      cancelled = true
    }
  }, [clientId])

  return <div ref={box} className="a-google" />
}
