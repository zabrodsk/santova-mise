import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { useParams } from 'react-router'
import { getDelivery, getMission } from '../api'
import Countdown from '../components/Countdown'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ErrorBox, Loading } from '../components/Status'
import bowUrl from '../design/assets/bow.svg'
import { downloadFlakePng } from '../flake/download'
import FlakeSvg from '../flake/FlakeSvg'
import { tripMsForArrival } from '../globe/geo'
import { t } from '../i18n'
import { setPhase } from '../phase'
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

  // design: od odjezdu Santy je noc
  useEffect(() => {
    if (stage) setPhase(stage === 'before' ? 'day' : 'night')
  }, [stage])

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

  let content: React.ReactNode
  if (delivery.error) content = <ErrorBox error={delivery.error} notFound={t.deliveryNotFound} />
  else if (!d || !mission.data || !stage) content = <Loading />
  else if (stage === 'before') {
    content = (
      <div className="delivery delivery--before">
        <div>
          <h1 className="t-h1">{t.santaSoon}</h1>
          <p className="delivery__date">{t.when(d.departureAt)}</p>
        </div>
        <Countdown to={d.departureAt} clockOffsetMs={offset} variant="full" />
        <div className="giftbox" aria-label={t.wrapping}>
          <FlakeSvg flake={d.edition} interactive={false} />
          <img className="giftbox__bow" src={bowUrl} alt="" />
        </div>
        <p className="t-small center">{t.wrapping}</p>
      </div>
    )
  } else if (stage === 'enroute') {
    content = (
      <div className="enroute">
        <h1 className="t-h1">
          {t.santaArrives} <Countdown to={d.arrivalAt} clockOffsetMs={offset} />
        </h1>
        <div className="globe-box">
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
        </div>
      </div>
    )
  } else {
    const authored = d.edition.branches.filter((b) => b.author)
    const names = authored.map((b) => b.author!.name).join(', ')
    const url = `${location.origin}/f/${d.edition.flakeId}`
    content = (
      <div className="delivery delivery--arrived">
        <div className="gift">
          <FlakeSvg ref={svgRef} flake={d.edition} title={t.christmasEdition} />
          <img className="gift__bow" src={bowUrl} alt="" />
        </div>
        <section className="stack">
          <p className="delivery__date">{t.dateDec24}</p>
          <h1 className="t-h1">{t.delivered}</h1>
          <p className="t-lead">{t.deliveredLead(authored.length)}</p>
          {authored.length > 0 && (
            <div>
              <h2 className="t-h2">{t.authors}</h2>
              <ul className="authors">
                {authored.map((b) => (
                  <li key={b.id} className="author" style={{ cursor: 'default' }}>
                    <span className="author__name">{b.author!.name}</span>
                    <span className="author__meta">{b.author!.xHandle ? `@${b.author!.xHandle}` : ''}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="actions--stack">
            <a
              className="btn btn--primary btn--block"
              target="_blank"
              rel="noreferrer"
              href={`https://x.com/intent/post?text=${encodeURIComponent(t.deliveredShare(authored.length, names))}&url=${encodeURIComponent(url)}`}
            >
              {t.share}
            </a>
            <button
              type="button"
              className="btn btn--secondary btn--block"
              onClick={() => svgRef.current && void downloadFlakePng(svgRef.current, `${d.edition.flakeId}-vanoce.png`)}
            >
              {t.download}
            </button>
          </div>
        </section>
      </div>
    )
  }

  return (
    <>
      {stage !== 'enroute' && <Snow />}
      <Header />
      <main className="wrap">{content}</main>
    </>
  )
}
