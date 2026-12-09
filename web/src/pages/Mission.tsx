import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import { CopyField } from '../components/CopyButton'
import Countdown from '../components/Countdown'
import Header from '../components/Header'
import { ErrorBox } from '../components/Status'
import { ToastStack, useToasts } from '../components/Toasts'
import FlakeSvg from '../flake/FlakeSvg'
import type { TrackInfo } from '../globe/Globe'
import { TrackerCard } from '../globe/TrackerCard'
import { t } from '../i18n'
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

  return (
    <>
      <Header />
      <main className="wrap mission">
        <section className="mission__copy">
          <h1 className="t-hero">{t.hero}</h1>
          <p className="t-lead">{t.missionTagline}</p>
          <CopyField text={rootLink} />
          {error && <ErrorBox error={error} />}
          {data && (
            <>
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
                <>
                  <p className="t-h2">{t.departed}</p>
                  <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />
                </>
              ) : data.phase === 'frozen' ? (
                <p className="t-h2">{t.frozen}</p>
              ) : (
                <Countdown to={data.departureAt} clockOffsetMs={clockOffsetMs} variant="big" />
              )}
              <div className="actions">
                <Link className="btn btn--secondary" to="/track">
                  {t.liveTracker}
                </Link>
              </div>
            </>
          )}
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
      </main>
      <ToastStack toasts={toasts} />
    </>
  )
}
