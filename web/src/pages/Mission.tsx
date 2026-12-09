import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import { MessageCopy } from '../components/CopyButton'
import Countdown from '../components/Countdown'
import Header from '../components/Header'
import { ErrorBox } from '../components/Status'
import { ToastStack, useToasts } from '../components/Toasts'
import FlakeSvg from '../flake/FlakeSvg'
import type { TrackInfo } from '../globe/Globe'
import { TrackerCard } from '../globe/TrackerCard'
import { agentMessage, t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

// mapbox-gl je velký, načte se jen na stránkách s glóbem
const Globe = lazy(() => import('../globe/Globe'))

export default function Mission() {
  const navigate = useNavigate()
  const { data, error, reload } = useData(getMission, 'mission')
  const elves = useData(() => getFlake('f_elves'), 'f_elves')
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null)
  const [track, setTrack] = useState<TrackInfo | null>(null)
  const { toasts, push } = useToasts()

  useEvents((events) => {
    // počty a trasa se mění při každé události
    reload()
    for (const e of events) {
      if (e.type === 'stop_inserted' && e.stopId) {
        setFlash((f) => ({ id: e.stopId!, n: (f?.n ?? 0) + 1 }))
        push(t.toastStop(e.name))
      }
      if (e.type === 'branch_added' && e.flakeId === 'f_elves') {
        elves.reload()
        push(t.toastBranch(e.name ?? t.someone))
      }
    }
  })

  const clockOffsetMs = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
  const elvesBranches = elves.data ? elves.data.branches.filter((b) => b.author).length : null
  const rootLink = `${location.origin}/i/santa`

  const closed = data ? data.phase !== 'preparing' : false
  const participants = data?.counts.participants ?? 0
  const faq = t.faq.filter((_, i) => !(closed && t.faqHiddenAfterClose.includes(i + 1)))
  const cta = (
    <div className="home-cta">
      <MessageCopy text={agentMessage(rootLink)} label={t.missionCta} />
    </div>
  )

  return (
    <>
      <Header />
      <main className="wrap mission">
        <section className="mission__copy">
          <p className="kicker">{t.kicker}</p>
          <h1 className="t-hero">{data?.phase === 'departed' ? t.heroDeparted : data?.phase === 'frozen' ? t.frozen : t.hero}</h1>
          <p className="t-lead">{closed ? t.taglineDeparted(participants) : t.missionTagline}</p>
          {!closed && (
            <>
              {cta}
              <p className="t-small mission__hint">{t.ctaHint}</p>
              {data && <p className="mission__live">{participants < 10 ? t.liveLineEarly : t.liveLine(participants)}</p>}
              <p className="t-small mission__noagent">{t.noAgent}</p>
            </>
          )}
          {error && <ErrorBox error={error} />}
        </section>
        <section className="globe-box" aria-label={t.appName}>
          <Link className="globe-box__link" to="/f/f_elves">
            {elves.data && <FlakeSvg flake={elves.data} interactive={false} />}
            {t.viewFlake}
          </Link>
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
                onTrack={setTrack}
                flashStopId={flash?.id ?? null}
                flashKey={flash?.n ?? 0}
              />
            </Suspense>
          )}
        </section>
        {data && (
          <section className="mission__status">
            <ul className="stats">
              <li>
                <b>{t.numFmt(data.counts.participants)}</b> <span>{t.statBots(data.counts.participants)}</span>
              </li>
              <li>
                <b>{t.numFmt(data.counts.branches)}</b> <span>{t.statBranches(data.counts.branches)}</span>
              </li>
              <li>
                <b>{t.numFmt(data.counts.stops)}</b> <span>{t.statStops(data.counts.stops)}</span>
              </li>
              <li>
                <b>{t.numFmt(data.route.lengthKm)}</b> <span>{t.statKm}</span>
              </li>
            </ul>
            <hr className="mission__rule" />
            {data.phase === 'departed' ? (
              <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />
            ) : (
              <Countdown to={data.departureAt} clockOffsetMs={clockOffsetMs} variant="big" />
            )}
            <div className="actions">
              <Link className="btn btn--secondary" to="/track">
                {t.liveTracker}
              </Link>
            </div>
          </section>
        )}
      </main>

      <div className="wrap home">
        {!closed && (
          <section className="home-section">
            <h2 className="t-h1">{t.whyTitle}</h2>
            <div className="why">
              {t.why.map(([title, text]) => (
                <div key={title} className="why__item">
                  <h3 className="t-h2">{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <div className="home-claim">
              <p className="t-h2">{t.closingTitle}</p>
              {cta}
            </div>
          </section>
        )}
        {!closed && (
          <section className="home-section">
            <h2 className="t-h1">{t.howTitle}</h2>
            <ol className="steps home-steps">
              {t.how.map(([lead, text]) => (
                <li key={lead}>
                  <span>
                    <b>{lead}</b> {text}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section className="home-section">
          <h2 className="t-h1">{t.faqTitle}</h2>
          <div className="faq">
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        {!closed && (
          <section className="home-section home-closing">
            <h2 className="t-h1">{t.closingTitle}</h2>
            <p className="t-lead">{t.closingLead}</p>
            {cta}
            <p className="t-small">{t.trust}</p>
          </section>
        )}
      </div>
      <ToastStack toasts={toasts} />
    </>
  )
}
