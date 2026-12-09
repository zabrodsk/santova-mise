import { useEffect, useState } from 'react'
import { t } from '../i18n'

/** Odpočet do `to`. clockOffsetMs = čas serveru minus čas prohlížeče. */
export default function Countdown({ to, clockOffsetMs = 0 }: { to: string; clockOffsetMs?: number }) {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now() + clockOffsetMs), 1000)
    return () => window.clearInterval(id)
  }, [clockOffsetMs])
  const left = Math.max(0, Date.parse(to) - now)
  const s = Math.floor(left / 1000)
  return <span className="countdown">{t.dhms(Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60)}</span>
}
