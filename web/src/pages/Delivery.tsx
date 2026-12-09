import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { getDelivery, getMission } from '../api'
import { makePlan, msUntilDelivered, readClock, readScrub } from '../globe/flight'
import { t } from '../i18n'
import { useData } from '../useData'

const Globe = lazy(() => import('../globe/Globe'))
const SCRUB_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_MOCK === '1'

export default function Delivery() {
  const { key = '' } = useParams()
  const { data, error } = useData(() => getDelivery(key), key)
  // čas serveru (a demo posun) bere z mise, aby Santa jel stejně jako na hlavní stránce
  const mission = useData(getMission, 'mission')
  const clockOffsetMs = useMemo(() => (mission.data ? Date.parse(mission.data.now) - Date.now() : 0), [mission.data])
  const demo = mission.data?.demo ?? false
  const scrub = useMemo(() => (SCRUB_ALLOWED || demo ? readScrub() : null), [demo])
  const plan = useMemo(() => (data ? makePlan(data.route) : null), [data])

  // odpočet do doručení na vlastní zastávku, přepočet každou sekundu
  const [eta, setEta] = useState<number | null>(null)
  useEffect(() => {
    if (!data || !plan) return
    const tick = () => {
      const clock = readClock(data.phase, data.departureAt, clockOffsetMs, scrub)
      setEta(clock.departed ? msUntilDelivered(plan, clock, data.stop.id) : null)
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [data, plan, clockOffsetMs, scrub])

  const delivered = eta != null && eta <= 0
  return (
    <main className="delivery">
      {data && (
        <Suspense fallback={<div className="globe" />}>
          <Globe
            route={data.route}
            phase={data.phase}
            departureAt={data.departureAt}
            clockOffsetMs={clockOffsetMs}
            demo={demo}
            highlightStopId={data.stop.id}
            focus={[data.stop.lon, data.stop.lat]}
          />
        </Suspense>
      )}
      <div className={`delivery-panel ${delivered ? 'is-delivered' : ''}`} aria-live="polite">
        {error && <p className="muted">{t.error(error)}</p>}
        {data && (
          <>
            <h1>{delivered ? t.giftDelivered : data.participant.name}</h1>
            <p className="muted">
              {eta == null ? t.santaWaits : delivered ? data.participant.name : t.santaArrivesIn(Math.ceil(eta / 60000))}
            </p>
          </>
        )}
      </div>
    </main>
  )
}
