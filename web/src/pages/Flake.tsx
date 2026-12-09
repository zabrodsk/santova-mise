import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { getFlake } from '../api'
import FlakeSvg from '../flake/FlakeSvg'
import { useData } from '../useData'

export default function Flake() {
  const { id = '' } = useParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { data, error } = useData(() => getFlake(id), id)
  const [highlight, setHighlight] = useState<string | null>(null)

  // #b_<id> zvýrazní větev
  useEffect(() => {
    const h = decodeURIComponent(hash.replace(/^#/, ''))
    setHighlight(h.startsWith('b_') ? h : null)
  }, [hash])

  return (
    <main className="page">
      <h1>Vločka</h1>
      {error && <p className="muted">Chyba: {error}</p>}
      {data && (
        <>
          <p className="muted">
            {data.owner?.name ?? 'Elfí vesnička'} · {data.branches.filter((b) => b.author).length} větví · verze {data.version}
          </p>
          <FlakeSvg
            flake={data}
            highlightId={highlight}
            onSelect={(b) => b && navigate({ hash: b.id }, { replace: true })}
          />
        </>
      )}
    </main>
  )
}
