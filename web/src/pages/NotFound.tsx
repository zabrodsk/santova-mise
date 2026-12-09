import { Link } from 'react-router'
import Header from '../components/Header'
import { t } from '../i18n'

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="page">
        <h1>{t.notFound}</h1>
        <Link to="/">{t.backHome}</Link>
      </main>
    </>
  )
}
