// Celostránkový tracker Santy (po vzoru NORAD): glóbus přes celou obrazovku, panel s odpočtem,
// doručenými dárky, uletěnými km a příští zastávkou. Za letu kamera rovnou sleduje saně.
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import { ErrorBox } from '../components/Status'
import type { TrackInfo } from '../globe/Globe'
import { TrackerCard } from '../globe/TrackerCard'
import { t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

// mapbox-gl je velký, načte se jen na stránkách s glóbem
const Globe = lazy(() => import('../globe/Globe'))

export default function Track() {
  const navigate = useNavigate()
  const { data, error, reload } = useData(getMission, 'mission')
  const elves = useData(() => getFlake('f_elves'), 'f_elves')
  const [track, setTrack] = useState<TrackInfo | null>(null)
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null)

  useEvents((events) => {
    // nová zastávka nebo větev: přenačíst trasu a počty, novou zastávku na glóbu bliknout
    reload()
    for (const e of events) {
      if (e.type === 'stop_inserted' && e.stopId) setFlash((f) => ({ id: e.stopId!, n: (f?.n ?? 0) + 1 }))
      if (e.type === 'branch_added' && e.flakeId === 'f_elves') elves.reload()
    }
  })

  const clockOffsetMs = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
  const elvesBranches = elves.data ? elves.data.branches.filter((b) => b.author).length : null

  return (
    <main className="track">
      {data && (
        <Suspense fallback={<div className="globe" />}>
          <Globe
            route={data.route}
            phase={data.phase}
            departureAt={data.departureAt}
            clockOffsetMs={clockOffsetMs}
            demo={data.demo}
            elvesBranches={elvesBranches}
            elvesFlake={elves.data}
            onElvesClick={() => navigate('/f/f_elves')}
            flashStopId={flash?.id ?? null}
            flashKey={flash?.n ?? 0}
            autoFollow
            onTrack={setTrack}
          />
        </Suspense>
      )}
      <div className="track-panel">
        <Link className="track-back" to="/">
          ← {t.appName}
        </Link>
        <h1>{t.liveTracker}</h1>
        {error && <ErrorBox error={error} />}
        {data && (
          <p className="muted">
            {[t.bots(data.counts.participants), t.branches(data.counts.branches), t.stops(data.counts.stops), t.km(data.route.lengthKm)].join(' · ')}
          </p>
        )}
        {data && <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />}
      </div>
    </main>
  )
}
