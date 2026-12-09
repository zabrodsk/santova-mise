import { Link } from 'react-router'
import { t } from '../i18n'

export default function Header() {
  return (
    <header className="site-header">
      <Link to="/" className="brand">
        <svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true">
          <g stroke="#a9d6ff" strokeWidth="1.8" strokeLinecap="round">
            {[0, 60, 120].map((a) => (
              <line key={a} x1="-10" y1="0" x2="10" y2="0" transform={`rotate(${a})`} />
            ))}
          </g>
        </svg>
        {t.appName}
      </Link>
    </header>
  )
}
