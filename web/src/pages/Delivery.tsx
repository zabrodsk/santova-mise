import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { useParams } from 'react-router'
import { getDelivery, getMission } from '../api'
import Countdown from '../components/Countdown'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ErrorBox, Loading } from '../components/Status'
import { downloadFlakePng } from '../flake/download'
import FlakeSvg from '../flake/FlakeSvg'
import { tripMsForArrival } from '../globe/geo'
import { t } from '../i18n'
import { useData } from '../useData'
import { useServerNow } from '../useServerNow'

const Globe = lazy(() => import('../globe/Globe'))

type Stage = 'before' | 'enroute' | 'arrived'

export default function Delivery() {
  const { key = '' } = useParams()
  const delivery = useData(() => getDelivery(key), key)
  // čas serveru (na demo instanci posunutý) bereme z mise
  const mission = useData(getMission, 'mission')
  const offset = useMemo(() => (mission.data ? Date.parse(mission.data.now) - Date.now() : 0), [mission.data])
  const now = useServerNow(offset)
  const d = delivery.data

  const stage: Stage | null = d ? (now < Date.parse(d.departureAt) ? 'before' : now < Date.parse(d.arrivalAt) ? 'enroute' : 'arrived') : null

  // Při změně stavu načti doručení znovu (edice se uzavírá na serveru) a čas serveru (admin mohl posunout hodiny).
  const lastStage = useRef<Stage | null>(null)
  const reloadDelivery = delivery.reload
  const reloadMission = mission.reload
  useEffect(() => {
    if (lastStage.current && stage && stage !== lastStage.current) reloadDelivery()
    lastStage.current = stage
  }, [stage, reloadDelivery])
  useEffect(() => {
    const id = window.setInterval(reloadMission, 10000)
    return () => window.clearInterval(id)
  }, [reloadMission])

  const tripMs = useMemo(() => (d ? tripMsForArrival(d.route.stops, d.stop.id, d.departureAt, d.arrivalAt) : undefined), [d])
  const svgRef = useRef<SVGSVGElement>(null)

  if (delivery.error) {
    return (
      <>
        <Header />
        <main className="page">
          <ErrorBox error={delivery.error} notFound={t.deliveryNotFound} />
        </main>
      </>
    )
  }
  if (!d || !mission.data || !stage) {
    return (
      <>
        <Header />
        <main className="page">
          <Loading />
        </main>
      </>
    )
  }

  if (stage === 'enroute') {
    return (
      <main className="mission">
        <Suspense fallback={<div className="globe" />}>
          <Globe
            route={d.route}
            phase="departed"
            departureAt={d.departureAt}
            clockOffsetMs={offset}
            tripMs={tripMs}
            highlightStopId={d.stop.id}
            focus={[d.stop.lon, d.stop.lat]}
          />
        </Suspense>
        <div className="mission-overlay">
          <section className="panel mission-panel">
            <h1>{t.onTheWay}</h1>
            <p className="departure">
              {t.arrivesIn} <Countdown to={d.arrivalAt} clockOffsetMs={offset} />
            </p>
          </section>
        </div>
      </main>
    )
  }

  const authored = d.edition.branches.filter((b) => b.author)

  if (stage === 'before') {
    return (
      <>
        <Snow />
        <Header />
        <main className="page delivery delivery-before">
          <h1>{t.deliveryBefore(d.participant.name)}</h1>
          <p className="departure big">
            {t.departsIn} <Countdown to={d.departureAt} clockOffsetMs={offset} />
          </p>
          <div className="gift">
            <FlakeSvg flake={d.edition} interactive={false} />
          </div>
          <p className="muted">{t.wrapping}</p>
        </main>
      </>
    )
  }

  const names = authored.map((b) => b.author!.name).join(', ')
  const url = `${location.origin}/f/${d.edition.flakeId}`
  return (
    <>
      <Snow />
      <Header />
      <main className="page delivery delivery-arrived">
        <p className="edition-badge">{t.christmasEdition}</p>
        <h1>{t.delivered}</h1>
        <p className="lead">{t.deliveredLead(authored.length)}</p>
        <div className="edition">
          <FlakeSvg ref={svgRef} flake={d.edition} title={t.christmasEdition} />
        </div>
        <div className="actions center">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => svgRef.current && void downloadFlakePng(svgRef.current, `${d.edition.flakeId}-vanoce.png`)}
          >
            {t.download}
          </button>
          <a
            className="btn"
            target="_blank"
            rel="noreferrer"
            href={`https://x.com/intent/post?text=${encodeURIComponent(t.deliveredShare(authored.length, names))}&url=${encodeURIComponent(url)}`}
          >
            {t.shareX}
          </a>
        </div>
        {authored.length > 0 && (
          <>
            <h2>{t.authors}</h2>
            <ul className="tags center">
              {authored.map((b) => (
                <li key={b.id}>
                  {b.author!.name}
                  {b.author!.xHandle && <span className="muted"> @{b.author!.xHandle}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
