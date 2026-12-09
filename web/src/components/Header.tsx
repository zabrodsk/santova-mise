import { Link } from 'react-router'
import logoDay from '../design/assets/logo-mark.svg'
import logoNight from '../design/assets/logo-mark-night.svg'
import { t } from '../i18n'
import { usePhase } from '../phase'

export default function Header({ children }: { children?: React.ReactNode }) {
  const phase = usePhase()
  return (
    <header className="header wrap">
      <Link to="/" className="header__logo">
        <img src={phase === 'night' ? logoNight : logoDay} alt="" width={28} height={28} />
        <span className="header__divider" aria-hidden="true" />
        {t.appName}
      </Link>
      {children && <nav className="header__nav">{children}</nav>}
    </header>
  )
}
