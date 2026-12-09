import { Link } from 'react-router'
import { t } from '../i18n'

export function Loading() {
  return <p className="status muted">{t.loading}</p>
}

/** Chyba; 404 ukáže konkrétní text. */
export function ErrorBox({ error, notFound }: { error: string; notFound?: string }) {
  const is404 = /not_found|^404$/.test(error)
  return (
    <div className="status">
      <p>{is404 && notFound ? notFound : `${t.error} (${error})`}</p>
      <Link to="/">{t.backHome}</Link>
    </div>
  )
}
