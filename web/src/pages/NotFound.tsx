import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import logoDay from '../design/assets/logo-mark.svg'
import logoNight from '../design/assets/logo-mark-night.svg'
import Anchor from '../home/Anchor'
import Ribbon from '../home/Ribbon'
import '../home/home.css'
import { t } from '../i18n'
import { usePhase } from '../phase'

/** 404 ve stejném světě jako home: stuha, která nikam nevede a končí volným koncem. */
export default function NotFound() {
  const root = useRef<HTMLDivElement>(null)
  const phase = usePhase()
  useEffect(() => {
    document.title = `${t.notFound} · ${t.appName}`
  }, [])
  return (
    <div className="hq" ref={root}>
      <Ribbon root={root} layoutKey="404" />
      <header className="hq-bar">
        <div className="wrap hq-bar__in">
          <Link to="/" className="hq-logo">
            <img src={phase === 'night' ? logoNight : logoDay} alt="" width={26} height={26} />
            {t.appName}
          </Link>
        </div>
      </header>
      <main className="hq-404">
        <div className="wrap hq-404__copy">
          <p className="hq-kicker">404</p>
          <h1 className="hq-h1">{t.notFoundLead}</h1>
          <p>
            <Link className="btn btn--primary" to="/">
              {t.backHome}
            </Link>
          </p>
        </div>
        <div className="hq-band" aria-hidden="true">
          <Anchor at="9.1" />
          <Anchor at="9.2" twist={1} />
          <Anchor at="9.3" />
          <Anchor at="9.4" />
        </div>
      </main>
    </div>
  )
}
