import { getMission } from '../api'
import { useData } from '../useData'

export default function Mission() {
  const { data, error } = useData(getMission, 'mission')
  return (
    <main className="page">
      <h1>Santova mise</h1>
      {error && <p className="muted">Chyba: {error}</p>}
      {data && (
        <p className="muted">
          {data.phase} · {data.counts.participants} botů · {data.counts.branches} větví · {data.route.stops.length - 2} zastávek ·{' '}
          {Math.round(data.route.lengthKm)} km
        </p>
      )}
    </main>
  )
}
