// Panel trackeru: odpočet do odletu, za letu dárky, vzdálenost, poslední a příští zastávka s časem příletu.
import { useEffect, useState } from 'react'
import { countdown } from '../format'
import { t } from '../i18n'
import { VILLAGE_ID, type Pass } from './flight'
import type { TrackInfo } from './Globe'
import { placeName } from './placeName'

function useStopName(pass: Pass | null): string | null {
  const [name, setName] = useState<{ id: string; name: string } | null>(null)
  useEffect(() => {
    if (!pass || pass.id === VILLAGE_ID) return
    let live = true
    void placeName(pass.lat, pass.lon).then((n) => {
      if (live) setName({ id: pass.id, name: n })
    })
    return () => {
      live = false
    }
  }, [pass])
  if (!pass) return null
  if (pass.id === VILLAGE_ID) return t.elvesVillage
  return name?.id === pass.id ? name.name : '…'
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active])
  return now
}

export function TrackerCard({ track, departureAt, clockOffsetMs }: { track: TrackInfo | null; departureAt: string; clockOffsetMs: number }) {
  const departed = track?.departed ?? false
  const now = useNow(!departed)
  const nextName = useStopName(track?.next ?? null)
  const lastName = useStopName(track?.last ?? null)

  if (!departed) {
    return (
      <div className="tracker">
        <span className="tracker-label">{t.takeoffIn}</span>
        <span className="tracker-count">{countdown(Date.parse(departureAt) - (now + clockOffsetMs))}</span>
      </div>
    )
  }
  if (track?.done) {
    return (
      <div className="tracker">
        <span className="tracker-label">{t.santaHome}</span>
        <span className="tracker-count">{t.allDelivered(track.total)}</span>
      </div>
    )
  }
  return (
    <div className="tracker" aria-live="polite">
      <div className="tracker-stats">
        <div>
          <span className="tracker-num">
            {track?.delivered ?? 0}
            <small>/{track?.total ?? 0}</small>
          </span>
          <span className="tracker-label">{t.giftsDelivered}</span>
        </div>
        <div>
          <span className="tracker-num">
            {Math.round(track?.km ?? 0).toLocaleString('en')}
            <small>{' '}km</small>
          </span>
          <span className="tracker-label">{t.distanceFlown}</span>
        </div>
      </div>
      {track?.next && (
        <div className="tracker-next">
          <span className="tracker-label">
            <span className="tracker-live" aria-hidden="true" />
            {t.nextStop}
          </span>
          <strong>{nextName}</strong>
          <span className="tracker-eta">{(track.nextInMs ?? 0) < 1000 ? t.arrivingNow : t.arrivingIn(countdown(track.nextInMs ?? 0))}</span>
        </div>
      )}
      {lastName && (
        <p className="tracker-last">
          {t.lastStop}: {lastName}
        </p>
      )}
    </div>
  )
}
