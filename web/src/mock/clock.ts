// Posunutelný čas mocku pro demo (/admin). Posun i uzávěrka se drží v sessionStorage, aby přežily navigaci.
import type { Phase } from '../types'

const KEY = 'mock-clock'

interface State {
  offsetMs: number
  frozen: boolean
}

function read(): State {
  try {
    return { offsetMs: 0, frozen: false, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { offsetMs: 0, frozen: false }
  }
}

function write(s: State) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* privátní okno: posun platí jen do obnovení */
  }
}

export const now = () => Date.now() + read().offsetMs

export function jumpTo(iso: string) {
  write({ ...read(), offsetMs: Date.parse(iso) - Date.now() })
}

export function freeze() {
  write({ ...read(), frozen: true })
}

export function phase(departureAt: string): Phase {
  if (now() >= Date.parse(departureAt)) return 'departed'
  return read().frozen ? 'frozen' : 'preparing'
}

// ?mockNow=2026-12-24T17:00:30Z nastaví čas mocku hned při načtení (pro testy stavů doručení)
const preset = new URLSearchParams(location.search).get('mockNow')
if (preset && !Number.isNaN(Date.parse(preset))) jumpTo(preset)
