import { useEffect } from 'react'
import { getMission } from '../api'
import { useData } from '../useData'

/**
 * Dárek je překvapení do odjezdu Santy (24. 12. 18:00 Praha, fáze ze serveru).
 * Elfí vesnička není ničí dárek, ta je vidět vždy. Na demo instanci odhalí dárek i `?reveal=1` (prezentace).
 * Dokud fáze není známá, `ready` je false: vločka se nesmí ani na chvíli ukázat.
 */
export function useReveal(flakeId: string | undefined): { ready: boolean; revealed: boolean } {
  const { data, reload } = useData(getMission, 'mission')
  // v okamžiku odjezdu se dárek rozbalí i na otevřené stránce
  useEffect(() => {
    if (!data || data.phase === 'departed') return
    const ms = Date.parse(data.departureAt) - Date.parse(data.now)
    if (ms > 24 * 3600_000) return
    const id = window.setTimeout(reload, Math.max(1000, ms + 1500))
    return () => window.clearTimeout(id)
  }, [data, reload])
  if (flakeId === 'f_elves') return { ready: true, revealed: true }
  if (!data) return { ready: false, revealed: false }
  const demoReveal = data.demo && new URLSearchParams(location.search).get('reveal') === '1'
  return { ready: true, revealed: data.phase === 'departed' || demoReveal }
}
