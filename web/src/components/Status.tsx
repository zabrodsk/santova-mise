import { Link } from 'react-router'
import { t } from '../i18n'

export function Loading() {
  return (
    <div className="status">
      <svg className="flake--loading status__flake" viewBox="-12 -12 24 24" aria-hidden="true">
        {[0, 60, 120].map((a) => (
          <line key={a} x1="-9" y1="0" x2="9" y2="0" transform={`rotate(${a + 90})`} />
        ))}
      </svg>
      <p className="t-small">{t.loadingLabel}</p>
    </div>
  )
}

/** Chyba; 404 ukáže konkrétní text. */
export function ErrorBox({ error, notFound }: { error: string; notFound?: string }) {
  const is404 = /not_found|^404$/.test(error)
  return (
    <div className="status">
      <h1 className="t-h1">{is404 && notFound ? notFound : t.error}</h1>
      {!is404 && <p className="t-small">{error}</p>}
      <Link className="btn btn--secondary" to="/">
        {t.backHome}
      </Link>
    </div>
  )
}
