import { useEffect, useState } from 'react'

/** Aktuální čas serveru (ms), tiká každou sekundu. offsetMs = čas serveru minus čas prohlížeče. */
export function useServerNow(offsetMs: number, everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now() + offsetMs)
  useEffect(() => {
    setNow(Date.now() + offsetMs)
    const id = window.setInterval(() => setNow(Date.now() + offsetMs), everyMs)
    return () => window.clearInterval(id)
  }, [offsetMs, everyMs])
  return now
}
