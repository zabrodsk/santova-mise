// Živé aktualizace: jeden sdílený dotaz na /api/public/events každé 3 s pro celou aplikaci.
import { useEffect, useRef } from 'react'
import { getEvents } from './api'
import type { MissionEvent } from './types'

type Listener = (events: MissionEvent[]) => void

const POLL_MS = 3000
const listeners = new Set<Listener>()
let cursor: number | null = null
let timer: number | null = null

async function poll() {
  try {
    // První dotaz jen zjistí aktuální seq; historii nepřehráváme.
    const res = await getEvents(cursor ?? 0)
    const fresh = cursor === null ? [] : res.events.filter((e) => e.seq > (cursor ?? 0))
    cursor = Math.max(cursor ?? 0, res.seq)
    if (fresh.length) listeners.forEach((l) => l(fresh))
  } catch {
    /* server chvíli neodpovídá: zkusíme to příště */
  }
  if (listeners.size) timer = window.setTimeout(poll, POLL_MS)
  else timer = null
}

function subscribe(l: Listener): () => void {
  listeners.add(l)
  if (timer === null) timer = window.setTimeout(poll, 0)
  return () => {
    listeners.delete(l)
  }
}

/** Zavolá handler pro každou dávku nových událostí. */
export function useEvents(handler: Listener): void {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => subscribe((e) => ref.current(e)), [])
}
