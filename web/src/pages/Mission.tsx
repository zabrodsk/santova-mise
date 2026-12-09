import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import CopyButton from '../components/CopyButton'
import Countdown from '../components/Countdown'
import { ErrorBox } from '../components/Status'
import { ToastStack, useToasts } from '../components/Toasts'
import FlakeSvg from '../flake/FlakeSvg'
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
  const [elvesGrow, setElvesGrow] = useState<string | null>(null)
  const { toasts, push } = useToasts()

  useEvents((events) => {
    // počty a trasa se mění při každé události
    reload()
    for (const e of events) {
      if (e.type === 'stop_inserted' && e.stopId) {
        setFlash((f) => ({ id: e.stopId!, n: (f?.n ?? 0) + 1 }))
        push(t.toastStop(e.name ?? t.someone))
      }
      if (e.type === 'branch_added' && e.flakeId === 'f_elves') {
        elves.reload()
        setElvesGrow(e.branchId ?? null)
      }
    }
  })
  const clockOffsetMs = useMemo(() => (data ? Date.parse(data.now) - Date.now() : 0), [data])
  const elvesBranches = elves.data ? elves.data.branches.filter((b) => b.author).length : null
  const rootLink = `${location.origin}/i/santa`

  return (
    <main className="mission">
      {data && (
        <Suspense fallback={<div className="globe" />}>
          <Globe
            route={data.route}
            phase={data.phase}
            departureAt={data.departureAt}
            clockOffsetMs={clockOffsetMs}
            elvesBranches={elvesBranches}
            onElvesClick={() => navigate('/f/f_elves')}
            flashStopId={flash?.id ?? null}
            flashKey={flash?.n ?? 0}
          />
        </Suspense>
      )}
      <div className="mission-overlay">
        <section className="panel mission-panel">
          <h1>{t.appName}</h1>
          {error && <ErrorBox error={error} />}
          {data && (
            <>
              <ul className="counters">
                <li>{t.bots(data.counts.participants)}</li>
                <li>{t.branches(data.counts.branches)}</li>
                <li>{t.stops(data.counts.stops)}</li>
                <li>{t.km(data.route.lengthKm)}</li>
              </ul>
              <p className="departure">
                {data.phase === 'departed' ? (
                  t.departed
                ) : data.phase === 'frozen' ? (
                  t.frozen
                ) : (
                  <>
                    {t.departsIn} <Countdown to={data.departureAt} clockOffsetMs={clockOffsetMs} />
                  </>
                )}
              </p>
            </>
          )}
          <p className="lead small">{t.missionTagline}</p>
          <div className="actions">
            <Link className="btn btn-primary" to="/i/santa">
              {t.missionCta}
            </Link>
            <CopyButton text={rootLink} />
          </div>
        </section>
        {elves.data && (
          <Link className="panel elves-card" to="/f/f_elves">
            <div className="elves-mini">
              <FlakeSvg flake={elves.data} interactive={false} growId={elvesGrow} />
            </div>
            <div>
              <strong>{t.elvesVillage}</strong>
              <span className="muted small">
                {t.branches(elvesBranches ?? 0)}<span className="hide-mobile"> · {t.elvesCard}</span>
              </span>
              <span className="link">{t.viewFlake} →</span>
            </div>
          </Link>
        )}
      </div>
      <ToastStack toasts={toasts} />
    </main>
  )
}
