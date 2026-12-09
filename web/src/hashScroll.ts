import { useEffect } from 'react'
import { useLocation } from 'react-router'

// Odkaz s kotvou (např. /#faq z pozvánky): obsah se vykreslí až po načtení dat, takže prohlížeč
// sám neodroluje. Počkáme, až prvek existuje, a odrolujeme k němu; jednou ještě po doběhnutí rozvržení.
export function useHashScroll() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1))
    if (!id) return
    let settle = 0
    const go = () => {
      const el = document.getElementById(id)
      if (!el) return false
      el.scrollIntoView({ block: 'start' })
      settle = window.setTimeout(() => el.scrollIntoView({ block: 'start' }), 800)
      return true
    }
    if (go()) return () => clearTimeout(settle)
    const mo = new MutationObserver(() => go() && stop())
    const timer = window.setTimeout(() => stop(), 8000)
    const stop = () => { mo.disconnect(); clearTimeout(timer) }
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { stop(); clearTimeout(settle) }
  }, [pathname, hash])
}
