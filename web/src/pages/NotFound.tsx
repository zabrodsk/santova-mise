import { Link } from 'react-router'
import Header from '../components/Header'
import { t } from '../i18n'

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="wrap empty-page stack center">
        <h1 className="t-h1">{t.notFound}</h1>
        <Link className="btn btn--secondary" to="/">
          {t.backHome}
        </Link>
      </main>
    </>
  )
}
