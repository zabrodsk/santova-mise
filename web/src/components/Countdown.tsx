import { t } from '../i18n'
import { useServerNow } from '../useServerNow'

function parts(left: number) {
  const s = Math.floor(Math.max(0, left) / 1000)
  return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60] as const
}

/** Odpočet do `to`. variant: inline (text), big („15 dní | 24. 12. v 17:00 UTC"), full (čtyři čísla). */
export default function Countdown({
  to,
  clockOffsetMs = 0,
  variant = 'inline',
  showWhen = true,
}: {
  to: string
  clockOffsetMs?: number
  variant?: 'inline' | 'big' | 'full'
  showWhen?: boolean
}) {
  const now = useServerNow(clockOffsetMs)
  const [d, h, m, s] = parts(Date.parse(to) - now)
  if (variant === 'inline') return <span className="t-num">{t.bigLeft(d, h, m, s)}</span>
  if (variant === 'big') {
    return (
      <div className="countdown">
        <span className="countdown__big">{t.bigLeft(d, h, m, s)}</span>
        {showWhen && <span className="countdown__when">{t.when(to)}</span>}
      </div>
    )
  }
  return (
    <div className="countdown--full" role="timer">
      {t.units(d, h, m, s).map(([v, label], i) => (
        <div key={i}>
          <b>{i === 0 ? v : String(v).padStart(2, '0')}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}
