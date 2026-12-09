import { useParams } from 'react-router'
import { getDelivery } from '../api'
import { useData } from '../useData'

export default function Delivery() {
  const { key = '' } = useParams()
  const { data, error } = useData(() => getDelivery(key), key)
  return (
    <main className="page">
      <h1>Doručení</h1>
      {error && <p className="muted">Chyba: {error}</p>}
      {data && (
        <p className="muted">
          {data.participant.name} · {data.phase} · příjezd {data.arrivalAt}
        </p>
      )}
    </main>
  )
}
