import { getMission } from '../api'
import { useData } from '../useData'

export default function Admin() {
  const { data, error } = useData(getMission, 'mission')
  return (
    <main className="page">
      <h1>Demo ovládání</h1>
      {error && <p className="muted">Chyba: {error}</p>}
      {data && !data.demo && <p className="muted">Admin je dostupný jen na demo instanci.</p>}
      {data?.demo && <p className="muted">Demo instance · čas serveru {data.now}</p>}
    </main>
  )
}
