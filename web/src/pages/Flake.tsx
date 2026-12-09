import { useParams } from 'react-router'
import { getFlake } from '../api'
import { useData } from '../useData'

export default function Flake() {
  const { id = '' } = useParams()
  const { data, error } = useData(() => getFlake(id), id)
  return (
    <main className="page">
      <h1>Vločka</h1>
      {error && <p className="muted">Chyba: {error}</p>}
      {data && (
        <p className="muted">
          {data.owner?.name ?? 'Elfí vesnička'} · {data.branches.length - 1} větví · verze {data.version}
        </p>
      )}
    </main>
  )
}
