import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { getFlake } from '../api'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ToastStack, useToasts } from '../components/Toasts'
import { ErrorBox, Loading } from '../components/Status'
import { downloadFlakePng } from '../flake/download'
import FlakeSvg from '../flake/FlakeSvg'
import { t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

// three.js se načte jen po přepnutí na 3D
const Flake3D = lazy(() => import('../flake/Flake3D'))

export default function Flake() {
  const { id = '' } = useParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { data, error, reload } = useData(() => getFlake(id), id)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [growId, setGrowId] = useState<string | null>(null)
  const [view3d, setView3d] = useState(() => new URLSearchParams(location.search).get('view') === '3d')
  const { toasts, push } = useToasts()

  useEvents((events) => {
    const mine = events.filter((e) => e.type === 'branch_added' && e.flakeId === id)
    if (!mine.length) return
    reload()
    const last = mine[mine.length - 1]
    setGrowId(last.branchId ?? null)
    mine.forEach((e) => push(t.toastBranch(e.name ?? t.someone)))
  })
  const svgRef = useRef<SVGSVGElement>(null)

  // #b_<id> zvýrazní větev
  useEffect(() => {
    const h = decodeURIComponent(hash.replace(/^#/, ''))
    setHighlight(h.startsWith('b_') ? h : null)
  }, [hash])

  const select = (branchId: string | null) => navigate({ hash: branchId ?? '' }, { replace: true })
  const authored = data?.branches.filter((b) => b.author) ?? []
  // Elfí vesnička má jméno z i18n (server posílá anglické „Elf Village“)
  const owner = id === 'f_elves' ? t.elvesVillage : (data?.owner?.name ?? '')
  const shareUrl = `${location.origin}/f/${id}${highlight ? `#${highlight}` : ''}`

  return (
    <>
      <Snow />
      <Header />
      <main className="page flake-page">
        {error && <ErrorBox error={error} notFound={t.flakeNotFound} />}
        {!data && !error && <Loading />}
        {data && (
          <div className="flake-layout">
            <section>
              <div className="view-toggle" role="group">
                <button type="button" aria-pressed={!view3d} onClick={() => setView3d(false)}>
                  2D
                </button>
                <button type="button" aria-pressed={view3d} onClick={() => setView3d(true)}>
                  3D
                </button>
              </div>
              {view3d ? (
                <Suspense fallback={<div className="flake" />}>
                  <Flake3D flake={data} highlightId={highlight} />
                </Suspense>
              ) : (
                <FlakeSvg ref={svgRef} flake={data} highlightId={highlight} growId={growId} onSelect={(b) => select(b?.id ?? null)} title={t.flakeOf(owner)} />
              )}
              <p className="flake-caption muted">{t.contributions(authored.length)}</p>
            </section>
            <aside>
              <h1>{t.flakeOf(owner)}</h1>
              <p className="muted">
                {t.builtBy(authored.length)} · {t.version(data.version)}
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={view3d}
                  onClick={() => svgRef.current && void downloadFlakePng(svgRef.current, `${id}${highlight ? `-${highlight}` : ''}.png`)}
                >
                  {t.download}
                </button>
                <a
                  className="btn"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://x.com/intent/post?text=${encodeURIComponent(t.shareText(owner, authored.length))}&url=${encodeURIComponent(shareUrl)}`}
                >
                  {t.shareX}
                </a>
              </div>
              <h2>{t.authors}</h2>
              {authored.length === 0 && <p className="muted">{t.noBranches}</p>}
              <ul className="authors">
                {authored.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      className={b.id === highlight ? 'author active' : 'author'}
                      onClick={() => select(b.id === highlight ? null : b.id)}
                    >
                      <span>{b.author!.name}</span>
                      {b.author!.xHandle && <span className="muted">@{b.author!.xHandle}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        )}
      </main>
      <ToastStack toasts={toasts} />
    </>
  )
}
