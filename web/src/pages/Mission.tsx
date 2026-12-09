// Home page: jedna červená stuha od nadpisu k mašli, zpráva pro agenta na ní visí jako visačka dárku.
// Koncept a systém: web/DESIGN.md.
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getFlake, getMission } from '../api'
import CopyButton from '../components/CopyButton'
import Countdown from '../components/Countdown'
import { ErrorBox } from '../components/Status'
import { ToastStack, useToasts } from '../components/Toasts'
import bow from '../design/assets/bow.svg'
import logoDay from '../design/assets/logo-mark.svg'
import logoNight from '../design/assets/logo-mark-night.svg'
import type { TrackInfo } from '../globe/Globe'
import { TrackerCard } from '../globe/TrackerCard'
import Anchor from '../home/Anchor'
import { homeMotion, type HomeMotion } from '../home/motion'
import Ribbon from '../home/Ribbon'
import '../home/home.css'
import { agentMessage, t } from '../i18n'
import { useEvents } from '../live'
import { usePhase } from '../phase'
import { useData } from '../useData'

// mapbox-gl je velký, načte se ve vlastním balíčku
const Globe = lazy(() => import('../globe/Globe'))

export default function Mission() {
  const navigate = useNavigate()
  const { data, error, reload } = useData(getMission, 'mission')
  const elves = useData(() => getFlake('f_elves'), 'f_elves')
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null)
  const [track, setTrack] = useState<TrackInfo | null>(null)
  const { toasts, push } = useToasts()
  const phase = usePhase()
  const root = useRef<HTMLDivElement>(null)
  const motion = useRef<HomeMotion | null>(null)
  // glóbus (mapbox-gl) se připojí až po úvodní animaci, ať první snímek patří nadpisu
  const [globeReady, setGlobeReady] = useState(false)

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
  const closed = data ? data.phase !== 'preparing' : false
  const departed = data?.phase === 'departed'
  const participants = data?.counts.participants ?? 0
  const faq = t.faq.filter((_, i) => !(closed && t.faqHiddenAfterClose.includes(i + 1)))
  const title = departed ? t.heroDeparted : data?.phase === 'frozen' ? t.frozen : t.hero
  const origin = location.origin
  // claim se láme za čárkou: „Čím víc nás bude, / tím bohatší Vánoce.“
  const [claimA, claimB] = t.closingTitle.split(', ')
  const message = agentMessage(`${origin}/i/santa`)
  // rozložení se mění s daty a fází: stuha a odhalení se přepočítají
  const layoutKey = `${title}:${data ? data.phase : 'loading'}:${elves.data ? 1 : 0}:${globeReady ? 1 : 0}:${faq.length}`

  useLayoutEffect(() => {
    if (!root.current) return
    const m = homeMotion(root.current)
    motion.current = m
    return () => {
      m.revert()
      motion.current = null
    }
  }, [])
  useLayoutEffect(() => {
    motion.current?.refresh()
  }, [layoutKey])
  useEffect(() => {
    document.title = t.docTitle
    const id = window.setTimeout(() => setGlobeReady(true), 900)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div className="hq" ref={root}>
      <Ribbon root={root} layoutKey={layoutKey} />
      <a className="hq-skip" href="#main">
        {t.skip}
      </a>

      <header className="hq-bar">
        <div className="wrap hq-bar__in">
          <Link to="/" className="hq-logo" aria-current="page">
            <img src={phase === 'night' ? logoNight : logoDay} alt="" width={26} height={26} />
            <span className="hq-logo__name">{t.appName}</span>
          </Link>
          <nav className="hq-nav" aria-label={t.navLabel}>
            <Link to="/track" className="hq-nav__live" aria-label={t.liveTracker}>
              <span className="hq-nav__full">{t.liveTracker}</span>
              <span className="hq-nav__short" aria-hidden>
                {t.liveShort}
              </span>
            </Link>
            <a href="#gift">{t.giftNav}</a>
            <a href="#faq">{t.navFaq}</a>
            <a className="hq-nav__agents" href="/llms.txt">
              {t.navAgents}
            </a>
          </nav>
          {!closed && (
            <CopyButton
              text={message}
              className="btn btn--primary btn--small hq-bar__cta"
              label={
                <>
                  <span className="only-wide">{t.copyForAgent}</span>
                  <span className="only-narrow">{t.copyShort}</span>
                </>
              }
            />
          )}
        </div>
      </header>

      <main id="main">
        <section className="hq-hero wrap" aria-labelledby="hq-title">
          <p className="hq-kicker" data-intro>
            {t.kicker}
          </p>
          <h1 className="hq-h1" id="hq-title" key={title}>
            {title}
          </h1>
          <div className="hq-hero__row">
            <Anchor at="1.1" />
            <Anchor at="1.2" />
            <Anchor at="1.3" twist={1} />
            <Anchor at="1.4" twist={1} />
            <Anchor at="1.6" />
            <div className="hq-hero__lead">
              <p className="hq-lead" data-intro>
                {closed ? t.taglineDeparted(participants) : t.heroLead}
              </p>
              {closed && (
                <p data-intro>
                  <Link className="btn btn--primary" to="/track">
                    {t.liveTracker}
                  </Link>
                </p>
              )}
              {error && <ErrorBox error={error} />}
            </div>
            {data && (
              <div className="hq-hero__facts" data-intro>
                {departed ? (
                  <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />
                ) : (
                  <ul className="hq-nums">
                    <li>
                      <b>
                        <Countdown to={data.departureAt} clockOffsetMs={clockOffsetMs} />
                      </b>
                      <span>{t.factLeft}</span>
                    </li>
                    <li>
                      <b>{t.numFmt(data.counts.stops)}</b>
                      <span>{t.statStops(data.counts.stops)}</span>
                    </li>
                    <li>
                      <b>{t.numFmt(data.route.lengthKm)}</b>
                      <span>{t.statKm}</span>
                    </li>
                    <li>
                      <b>{t.numFmt(data.counts.branches)}</b>
                      <span>{t.statBranches(data.counts.branches)}</span>
                    </li>
                  </ul>
                )}
              </div>
            )}
            {!closed && (
              <div className="tag-wrap">
                <i className="rb-a rb-a--m1" data-rb="1.1" aria-hidden="true" />
                <i className="rb-a rb-a--m2" data-rb="1.2" data-twist={1} aria-hidden="true" />
                <i className="rb-a rb-a--m4" data-rb="1.6" aria-hidden="true" />
                <i className="rb-a rb-a--m5" data-rb="1.7" aria-hidden="true" />
                <div className="tag">
                  <i className="tag__hole" data-rb="1.5" aria-hidden="true" />
                  <p className="tag__to">{t.tagTo}</p>
                  <p className="tag__msg">{message}</p>
                  <CopyButton text={message} label={t.copyForAgent} className="btn btn--primary btn--block" />
                </div>
              </div>
            )}
            <div className="hq-hero__globe globe-box" role="region" aria-label={t.navRoute} data-intro>
              {data && globeReady && (
                <Suspense fallback={<div className="globe" />}>
                  <Globe
                    embedded
                    fit={0.97}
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
              <Link className="hq-hero__track" to="/track" aria-label={t.liveTracker} title={t.liveTracker}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="7" />
                  <path d="m15.5 15.5 5.5 5.5" />
                </svg>
              </Link>
            </div>
          </div>
        </section>

        <div className="hq-band hq-band--a" aria-hidden="true">
          <Anchor at="2.1" />
          <Anchor at="2.2" />
          <Anchor at="2.3" twist={1} />
          <Anchor at="2.4" />
          <Anchor at="2.5" />
        </div>

        <section className="hq-gift wrap" id="gift" aria-labelledby="gift-title">
          <figure className="present" data-reveal aria-hidden="true">
            <span className="present__lid" />
            <span className="present__box" />
            <img className="present__bow" src={bow} alt="" width={120} height={120} />
            <span className="present__tag">
              <span>{t.giftTo}</span>
              <span>{t.giftFrom}</span>
            </span>
          </figure>
          <div className="hq-gift__copy">
            <h2 className="hq-h2" id="gift-title" data-reveal>
              {t.giftTitle}
            </h2>
            <p className="hq-lead" data-reveal>
              {t.giftLead}
            </p>
            <p className="hq-gift__actions" data-reveal>
              {!closed && <CopyButton text={message} label={t.copyForAgent} className="btn btn--primary" />}
              <Link className="btn btn--secondary" to="/track">
                {t.liveTracker}
              </Link>
            </p>
          </div>
        </section>

        <section className="hq-faq wrap" id="faq" aria-labelledby="faq-title">
          <h2 className="hq-h2" id="faq-title" data-reveal>
            {t.faqTitle}
          </h2>
          <div className="faq" data-reveal>
            {faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="hq-end">
        <div className="hq-end__ribbon" aria-hidden="true">
          <Anchor at="3.1" />
          <Anchor at="3.2" twist={1} />
          <Anchor at="3.3" />
          <Anchor at="3.4" />
          <Anchor at="4.1" />
          <Anchor at="4.2" twist={1} />
          <Anchor at="4.3" />
          <Anchor at="4.4" />
          <img className="hq-bow" src={bow} alt="" width={120} height={120} />
        </div>
        <div className="wrap hq-end__in">
          <p className="hq-claim" data-reveal>
            {claimA},<br />
            {claimB}
          </p>
          {!closed && (
            <p data-reveal>
              <CopyButton text={message} label={t.copyForAgent} className="btn btn--primary hq-end__cta" />
            </p>
          )}
        </div>
        <div className="wrap hq-foot">
          <div className="hq-foot__about">
            <Link to="/" className="hq-logo">
              <img src={phase === 'night' ? logoNight : logoDay} alt="" width={26} height={26} />
              {t.appName}
            </Link>
            <p>{t.footAbout}</p>
            <p className="hq-foot__when">{t.footDeparture}</p>
          </div>
          <nav className="hq-foot__col" aria-label={t.footSanta}>
            <p className="hq-foot__head">{t.footSanta}</p>
            <Link to="/track">{t.liveTracker}</Link>
            <Link to="/f/f_elves">{t.elvesVillageLink}</Link>
            <a href="#faq">{t.navFaq}</a>
          </nav>
          <nav className="hq-foot__col" aria-label={t.footForAgents}>
            <p className="hq-foot__head">{t.footForAgents}</p>
            <a className="hq-foot__mono" href="/llms.txt">
              /llms.txt
            </a>
            <a href="/i/santa?format=md">{t.footBrief}</a>
          </nav>
        </div>
        <p className="hq-wordmark" aria-hidden="true">
          {t.appName}
        </p>
      </footer>
      <ToastStack toasts={toasts} />
    </div>
  )
}
