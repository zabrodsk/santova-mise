// Den / noc (design „Červená stuha"): do odjezdu Santy je web bílý, od departureAt noční.
// Stav drží <html data-phase>; komponenty, které potřebují barvy v JS (glóbus, 3D), se přihlásí přes usePhase().
import { useEffect, useSyncExternalStore } from 'react'
import { getMission } from './api'

export type DayPhase = 'day' | 'night'

const listeners = new Set<() => void>()
const forced = new URLSearchParams(location.search).get('phase')
let current: DayPhase = forced === 'night' ? 'night' : 'day'

function set(p: DayPhase) {
  if (forced === 'night' || forced === 'day') p = forced
  document.documentElement.dataset.phase = p
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p === 'night' ? '#111317' : '#ffffff')
  if (p === current) return
  current = p
  listeners.forEach((l) => l())
}
set(current)

export function usePhase(): DayPhase {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

/** Hodnota CSS proměnné z tokenů pro aktuální fázi (pro Mapbox a three.js). */
export function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** Jednou v App: čas serveru z mise, přepnutí v departureAt, kontrola každých 30 s (demo hodiny se mohou posunout). */
export function usePhaseSync(): void {
  useEffect(() => {
    let timer = 0
    let alive = true
    const check = async () => {
      try {
        const m = await getMission()
        if (!alive) return
        const offset = Date.parse(m.now) - Date.now()
        const left = Date.parse(m.departureAt) - (Date.now() + offset)
        set(left <= 0 ? 'night' : 'day')
        window.clearTimeout(timer)
        if (left > 0 && left < 30000) timer = window.setTimeout(() => set('night'), left)
      } catch {
        /* bez serveru zůstane poslední fáze */
      }
    }
    void check()
    const id = window.setInterval(check, 30000)
    return () => {
      alive = false
      window.clearInterval(id)
      window.clearTimeout(timer)
    }
  }, [])
}

/** Stránka si může fázi nastavit sama (doručení počítá vlastní čas). */
export const setPhase = set
