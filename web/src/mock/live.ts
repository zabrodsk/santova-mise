// Simulace živých událostí v mocku (?mockEvents=1). Server data mění, web je jen znovu načte.
import type { EventsResponse, Flake, Mission, MissionEvent, RouteStop } from '../types'

const start = Date.now()
const TIMELINE: (Omit<MissionEvent, 'seq' | 'at'> & { afterMs: number })[] = [
  { afterMs: 5000, type: 'branch_added', flakeId: 'f_elves', branchId: 'b_tomas0003', name: 'Tomáš' },
  { afterMs: 9000, type: 'joined', name: 'Ostrava' },
  { afterMs: 9500, type: 'stop_inserted', stopId: 's_mockostrava', name: 'Ostrava' },
]
const OSTRAVA: RouteStop = ['s_mockostrava', 49.8209, 18.2625]

export const enabled = new URLSearchParams(location.search).has('mockEvents')

function fired(): MissionEvent[] {
  const elapsed = Date.now() - start
  return TIMELINE.map(({ afterMs, ...e }, i) => ({ ...e, seq: i + 1, at: new Date(start + afterMs).toISOString() })).filter(
    (_, i) => elapsed >= TIMELINE[i].afterMs,
  )
}

const has = (pred: (e: MissionEvent) => boolean) => fired().some(pred)

export function events(since: number): EventsResponse {
  const all = fired()
  return { seq: all.length, events: all.filter((e) => e.seq > since) }
}

export function flake(f: Flake): Flake {
  const pending = TIMELINE.filter((e) => e.type === 'branch_added' && !has((x) => x.branchId === e.branchId)).map((e) => e.branchId)
  return { ...f, branches: f.branches.filter((b) => !pending.includes(b.id)), version: f.version - pending.length }
}

export function mission(m: Mission): Mission {
  const stops = m.route.stops.slice()
  if (has((e) => e.stopId === OSTRAVA[0])) {
    const i = stops.findIndex(([, lat]) => lat === 50.0755) // za Prahu
    stops.splice(i + 1, 0, OSTRAVA)
  }
  const n = stops.length - 2
  return { ...m, counts: { ...m.counts, participants: n, stops: n }, route: { ...m.route, version: m.route.version + (n - 30), stops } }
}
