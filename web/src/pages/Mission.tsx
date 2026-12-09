import { lazy, Suspense, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import { useData } from '../useData'

// mapbox-gl je velký, načte se jen na stránkách s glóbem
const Globe = lazy(() => import('../globe/Globe'))

export default function Mission() {
  const navigate = useNavigate()
  const { data, error } = useData(getMission, 'mission')
  const elves = useData(() => getFlake('f_elves'), 'f_elves')
  const clockOffsetMs = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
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
          />
        </Suspense>
      )}
      <div className="mission-panel">
        <h1>Santova mise</h1>
        {error && <p className="muted">Chyba: {error}</p>}
        {data && (
          <p className="muted">
            {data.counts.participants} botů · {data.counts.branches} větví · {data.route.stops.length - 2} zastávek ·{' '}
            {Math.round(data.route.lengthKm).toLocaleString('cs')} km
          </p>
        )}
      </div>
    </main>
  )
}
