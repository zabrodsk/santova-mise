import { getMission } from '../api'
import { useData } from '../useData'

export default function Admin() {
  const { data, error } = useData(getMission, 'mission')
  return (
    <main className="page">
      <h1>Demo controls</h1>
      {error && <p className="muted">Error: {error}</p>}
      {data && !data.demo && <p className="muted">Admin is only available on the demo instance.</p>}
      {data?.demo && <p className="muted">Demo instance · server time {data.now}</p>}
    </main>
  )
}
