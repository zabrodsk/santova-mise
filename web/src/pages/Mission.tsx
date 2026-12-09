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
import FlakeSvg from '../flake/FlakeSvg'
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
            {t.appName}
          </Link>
          <nav className="hq-nav" aria-label={t.navLabel}>
            {!closed && <a href="#how">{t.navHow}</a>}
            <a href="#route">{t.navRoute}</a>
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
            </div>
          </div>
        </section>

        {!closed && (
          <section className="hq-how wrap" id="how" aria-labelledby="how-title">
            <h2 className="hq-h2 hq-how__title" id="how-title" data-reveal>
              {t.howTitle}
            </h2>
            <ol className="chat">
              <li className="chat__turn chat__turn--you" data-reveal>
                <span className="chat__who">{t.chatYou}</span>
                <p className="chat__mono">{message}</p>
              </li>
              <li className="chat__turn chat__turn--agent" data-reveal>
                <span className="chat__who">{t.chatAgent}</span>
                <p>{t.chatAsk}</p>
              </li>
              <li className="chat__turn chat__turn--you" data-reveal>
                <span className="chat__who">{t.chatYou}</span>
                <p>{t.chatOk}</p>
              </li>
              <li className="chat__turn chat__turn--agent" data-reveal>
                <span className="chat__who">{t.chatAgent}</span>
                <p>{t.chatDone}</p>
              </li>
              <li className="chat__day" data-reveal>
                <span>{t.chatDay}</span>
              </li>
              <li className="chat__turn chat__turn--agent" data-reveal>
                <span className="chat__who">{t.chatAgent}</span>
                <p>{t.chatGift}</p>
              </li>
            </ol>
          </section>
        )}

        <div className="hq-band hq-band--a" aria-hidden="true">
          <Anchor at="2.1" />
          <Anchor at="2.2" />
          <Anchor at="2.3" twist={1} />
          <Anchor at="2.4" />
          <Anchor at="2.5" />
        </div>

        <section className="hq-route wrap" id="route" aria-labelledby="route-title">
          <div className="hq-route__copy">
            <h2 className="hq-h2" id="route-title" data-reveal>
              {t.routeTitle}
            </h2>
            <p data-reveal>
              <Link className="btn btn--secondary" to="/track">
                {t.liveTracker}
              </Link>
            </p>
          </div>
          <div className="hq-route__facts">
            {data && (
              <ul className="hq-nums" data-reveal>
                {!departed && (
                  <li>
                    <b>
                      <Countdown to={data.departureAt} clockOffsetMs={clockOffsetMs} />
                    </b>
                    <span>{t.factLeft}</span>
                  </li>
                )}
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
            {data && departed && <TrackerCard track={track} departureAt={data.departureAt} clockOffsetMs={clockOffsetMs} />}
          </div>
        </section>

        <section className="hq-gift wrap" aria-labelledby="gift-title">
          <figure className="hq-gift__flake" data-reveal>
            {elves.data && <FlakeSvg flake={elves.data} interactive={false} title={t.elvesVillage} />}
            <figcaption>
              {elvesBranches != null && elvesBranches > 0 ? t.giftCaption(elvesBranches) : t.elvesVillage}
              <Link to="/f/f_elves">{t.viewFlake}</Link>
            </figcaption>
          </figure>
          <div className="hq-gift__copy">
            <h2 className="hq-h2" id="gift-title" data-reveal>
              {t.giftTitle}
            </h2>
            <p className="hq-lead" data-reveal>
              {t.giftLead}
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
          <div className="hq-foot">
            <p className="hq-foot__agents">
              {t.footAgents} <a href="/llms.txt">{origin.replace(/^https?:\/\//, '')}/llms.txt</a>
            </p>
            <nav className="hq-foot__links" aria-label={t.appName}>
              <Link to="/track">{t.liveTracker}</Link>
              <a href="/i/santa?format=md">{t.footBrief}</a>
            </nav>
          </div>
        </div>
      </footer>
      <ToastStack toasts={toasts} />
    </div>
  )
}
