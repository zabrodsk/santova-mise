import { useCallback, useState } from 'react'

interface Toast {
  id: number
  text: string
  leaving?: boolean
}

let nextId = 1

/** Toasty (design .toast): vyjede zespodu, po 4 s odjede. */
export function useToasts(ttlMs = 4000) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback(
    (text: string) => {
      const id = nextId++
      setToasts((ts) => [...ts.slice(-2), { id, text }])
      window.setTimeout(() => setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, leaving: true } : t))), ttlMs)
      window.setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), ttlMs + 240)
    },
    [ttlMs],
  )
  return { toasts, push }
}

export function ToastStack({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" data-leaving={t.leaving || undefined}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
