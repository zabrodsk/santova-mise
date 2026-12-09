// Jediná datová vrstva. VITE_MOCK=1 čte src/mock/*.json, jinak volá /api/public/*.
import type { Delivery, EventsResponse, Flake, Invite, Mission } from './types'

export const MOCK = import.meta.env.VITE_MOCK === '1'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    let code = String(res.status)
    try {
      const body = await res.json()
      code = body?.error?.code ?? code
    } catch {
      /* ignore */
    }
    throw new Error(code)
  }
  return res.json() as Promise<T>
}

// Mocky se načítají dynamicky, aby se do produkčního bundlu dostaly jen při VITE_MOCK=1.
const mockLive = () => import('./mock/live')
const mockClock = () => import('./mock/clock')

const mock = {
  // čas a fáze mocku podle posunutelných hodin
  mission: () =>
    Promise.all([import('./mock/mission.json'), mockClock()]).then(([m, c]) => {
      const mission = m.default as unknown as Mission
      return { ...mission, now: new Date(c.now()).toISOString(), phase: c.phase(mission.departureAt) }
    }),
  flake: () => import('./mock/flake.json').then((m) => m.default as unknown as Flake),
  invite: () => import('./mock/invite.json').then((m) => m.default as unknown as Invite),
  delivery: () =>
    Promise.all([import('./mock/delivery.json'), mockClock()]).then(([m, c]) => {
      const d = m.default as unknown as Delivery
      return { ...d, phase: c.phase(d.departureAt) }
    }),
}

export function getMission(): Promise<Mission> {
  if (!MOCK) return get('/api/public/mission')
  // ?stops=300 → syntetická světová trasa pro test glóbu
  const n = Number(new URLSearchParams(location.search).get('stops'))
  if (n > 0) return Promise.all([mock.mission(), import('./mock/synthetic')]).then(([m, s]) => s.syntheticMission(m, n))
  return Promise.all([mock.mission(), mockLive()]).then(([m, l]) => (l.enabled ? l.mission(m) : m))
}

export function getFlake(id: string): Promise<Flake> {
  if (!MOCK) return get(`/api/public/flakes/${encodeURIComponent(id)}`)
  // f_big500 → syntetická vločka s 500 větvemi pro test výkonu
  const big = /^f_big(\d+)$/.exec(id)
  if (big) return import('./mock/synthetic').then((m) => m.syntheticFlake(id, Number(big[1])))
  return Promise.all([mock.flake(), mockLive()]).then(([f, l]) => ({ ...(l.enabled ? l.flake(f) : f), flakeId: id }))
}

export function getInvite(code: string): Promise<Invite> {
  return MOCK
    ? mock.invite().then((i) =>
        // kořenová pozvánka patří Elfí vesničce, osobní pozvánka osobnímu dárku zvoucího
        code === 'santa' ? { ...i, code, isRoot: true, inviter: null, flakeId: 'f_elves' } : { ...i, code, isRoot: false, flakeId: `f_${code}` },
      )
    : get(`/api/public/invites/${encodeURIComponent(code)}`)
}

export function getEvents(since: number): Promise<EventsResponse> {
  if (!MOCK) return get(`/api/public/events?since=${since}`)
  return mockLive().then((l) => (l.enabled ? l.events(since) : { seq: since, events: [] }))
}

export function getDelivery(key: string): Promise<Delivery> {
  return MOCK ? mock.delivery() : get(`/api/public/delivery/${encodeURIComponent(key)}`)
}

// Demo ovládání (jen DEMO_MODE=1 na serveru). Token posíláme v X-Admin-Token.

async function adminPost(path: string, token: string, body: unknown): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Admin-Token': token },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let code = String(res.status)
    try {
      code = (await res.json())?.error?.code ?? code
    } catch {
      /* ignore */
    }
    throw new Error(code)
  }
}

export function adminJumpTo(token: string, iso: string): Promise<void> {
  if (MOCK) return mockClock().then((c) => c.jumpTo(iso))
  return adminPost('/api/admin/clock', token, { jumpTo: iso })
}

export function adminFreeze(token: string): Promise<void> {
  if (MOCK) return mockClock().then((c) => c.freeze())
  return adminPost('/api/admin/freeze', token, {})
}
