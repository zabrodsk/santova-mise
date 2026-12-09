import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import type { TrackInfo } from '../globe/Globe'
import { TrackerCard } from '../globe/TrackerCard'
import { t } from '../i18n'
import { useData } from '../useData'

// mapbox-gl je velký, načte se jen na stránkách s glóbem
const Globe = lazy(() => import('../globe/Globe'))

export default function Mission() {
  const navigate = useNavigate()
  const { data, error } = useData(getMission, 'mission')
  const elves = useData(() => getFlake('f_elves'), 'f_elves')
  const clockOffsetMs = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
  const [track, setTrack] = useState<TrackInfo | null>(null)
  const elvesBranches = elves.data ? elves.data.branches.filter((b) => b.author).length : null

  return (
    <main className="mission">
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
            autoFollow
            onTrack={setTrack}
          />
        </Suspense>
      )}
      <div className="mission-panel">
        <h1>{t.missionTitle}</h1>
        {error && <p className="muted">{t.error(error)}</p>}
        {data && (
          <p className="muted">
            {t.missionStats(data.counts.participants, data.counts.branches, data.route.stops.length - 2)} ·{' '}
            {Math.round(data.route.lengthKm).toLocaleString('en')}{'\u00a0'}km
          </p>
        )}
        {data && <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />}
      </div>
    </main>
  )
}
