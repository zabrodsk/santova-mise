// Santův let odvozený čistě z času: poloha, kurz, náklon, doručené zastávky a padající dárky.
// Stejný vstup (čas serveru + demo posun) dá každému divákovi stejný obraz, i po obnovení stránky.
import type { Phase, Route } from '../types'
import { cumulativeKm, pointAlong, SANTA_TRIP_MS, type LngLat } from './geo'

/** Jak dlouho padá dárek ze saní na zastávku (ms reálného času). */
export const DROP_MS = 2600
/** Jak dlouho se po dopadu rozbíhá kruh. */
export const RING_MS = 1800
/**
 * Santův domov je v Laponsku u polárního kruhu, ne přímo na pólu: tam Mapbox nedovolí kameru ani přiblížení.
 * Santova dílna: tady se dárky vyrábějí a odsud Santa vyjíždí i se sem vrací.
 */
export const WORKSHOP: LngLat = [25.847, 66.543]
/**
 * Elfí vesnička na východ od dílny (~75 km, aby na mapě stála v nadživotní velikosti volně vedle dílny).
 * Dostane poslední dárek, než Santa přistane.
 */
export const VILLAGE: LngLat = [27.55, 66.62]
/** Kde Santa čeká před odjezdem a po návratu: na dvoře před dílnou (3D vrstva ho staví přímo před vrata). */
export const PARKED: LngLat = [25.84657, 66.54273]
/** id zastávky, kterou server dává na začátek a konec trasy (původně severní pól) */
const HOME_ID = 'pole'
/** id zastávky Elfí vesničky mezi průjezdy */
export const VILLAGE_ID = 'elves'
/** Kurz a náklon se vyhlazují přes ±tolik km trasy. */
const SMOOTH_KM = 140
/** Vzlet a přistání u dílny trvají tolik km. */
const CLIMB_KM = 160

export interface Scrub {
  /** podíl trasy na začátku */
  t: number
  /** zrychlení času (1 = skutečná rychlost) */
  speed: number
}

/** Ladění: `?t=0.37` posune Santu na 37 % trasy, `&speed=200` zrychlí čas. Glóbus to bere jen ve vývoji, s mockem, nebo na demo instanci. */
export function readScrub(search = typeof location === 'undefined' ? '' : location.search): Scrub | null {
  const q = new URLSearchParams(search)
  const raw = q.get('t')
  if (raw == null) return null
  const t = Number(raw)
  if (!Number.isFinite(t)) return null
  const speed = Number(q.get('speed') ?? 1)
  return { t: Math.max(0, Math.min(1, t)), speed: Number.isFinite(speed) && speed > 0 ? speed : 1 }
}

const SCRUB_T0 = typeof performance === 'undefined' ? 0 : performance.now()

export interface Clock {
  /** Santa už vyjel (nebo je scrub) */
  departed: boolean
  /** ms od odjezdu v simulovaném čase */
  simMs: number
  /** násobek rychlosti simulovaného času */
  speed: number
}

/**
 * @param tripMs skutečná délka celé cesty (doručení: Santa musí dorazit přesně v arrivalAt);
 *   simulovaný čas se přepočte na standardních 24 h, rychlost hodin se podle toho změní
 */
export function readClock(phase: Phase, departureAt: string, clockOffsetMs: number, scrub: Scrub | null, tripMs?: number): Clock {
  if (scrub) {
    return { departed: true, simMs: scrub.t * SANTA_TRIP_MS + (performance.now() - SCRUB_T0) * scrub.speed, speed: scrub.speed }
  }
  const k = tripMs && tripMs > 0 ? SANTA_TRIP_MS / tripMs : 1
  const realMs = Date.now() + clockOffsetMs - Date.parse(departureAt)
  return { departed: phase === 'departed' && realMs >= 0, simMs: realMs * k, speed: k }
}

export interface Pass {
  id: string
  lat: number
  lon: number
  /** podíl trasy, kdy Santa zastávku míjí */
  f: number
}

export interface FlightPlan {
  route: Route
  acc: number[]
  totalKm: number
  /** zastávky v pořadí jízdy, bez pólu; poslední je Elfí vesnička */
  passes: Pass[]
}

/** Trasa ze serveru začíná a končí na pólu; Santa ale startuje a přistává u dílny. */
export function withHome(route: Route): Route {
  if (!route.stops.some(([id]) => id === HOME_ID)) return route
  return { ...route, stops: route.stops.map((s) => (s[0] === HOME_ID ? ([s[0], PARKED[1], PARKED[0]] as typeof s) : s)) }
}

export function makePlan(serverRoute: Route): FlightPlan {
  const route = withHome(serverRoute)
  const acc = cumulativeKm(route.stops)
  const totalKm = acc[acc.length - 1] ?? 0
  const passes: Pass[] = []
  route.stops.forEach(([id, lat, lon], i) => {
    if (id === HOME_ID) return
    passes.push({ id, lat, lon, f: totalKm > 0 ? acc[i] / totalKm : 0 })
  })
  // poslední dárek patří sirotkům z Elfí vesničky: shodí ho těsně před přistáním u dílny
  if (totalKm > 0) passes.push({ id: VILLAGE_ID, lat: VILLAGE[1], lon: VILLAGE[0], f: Math.max(passes.at(-1)?.f ?? 0, 1 - 70 / totalKm) })
  return { route, acc, totalKm, passes }
}

export interface Drop {
  pass: Pass
  /** 0 → 1 pád dárku, pak 1 → (1 + RING_MS/DROP_MS) kruh po dopadu */
  k: number
}

export interface FlightState {
  departed: boolean
  /** podíl trasy 0..1 */
  f: number
  /** poloha [lon, lat] */
  pos: LngLat
  /** kurz ve stupních po směru hodin od severu */
  heading: number
  /** zatáčení: kladné doprava, zhruba −1..1 */
  turn: number
  /** 0 na zemi, 1 ve výšce */
  airborne: number
  /** kolik zastávek (od začátku `passes`) má dárek doručený */
  deliveredCount: number
  /** dárky, které právě padají nebo dopadly před chvílí */
  drops: Drop[]
}

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Počáteční kurz z a do b ve stupních (0 = sever, 90 = východ). */
export function bearing([lo1, la1]: LngLat, [lo2, la2]: LngLat): number {
  const φ1 = rad(la1), φ2 = rad(la2), Δλ = rad(lo2 - lo1)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (deg(Math.atan2(y, x)) + 360) % 360
}

const wrap180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export function flightAt(plan: FlightPlan, clock: Clock): FlightState {
  const { passes, totalKm, acc, route } = plan
  const f = clock.departed ? Math.max(0, Math.min(1, clock.simMs / SANTA_TRIP_MS)) : 0
  const flying = clock.departed && f > 0 && f < 1 && totalKm > 0
  if (!flying) {
    return {
      departed: clock.departed,
      f,
      pos: PARKED,
      heading: 90,
      turn: 0,
      airborne: 0,
      deliveredCount: clock.departed && f >= 1 ? passes.length : 0,
      drops: [],
    }
  }
  const stops = route.stops
  const pos = pointAlong(stops, f, acc)
  const dF = SMOOTH_KM / totalKm
  const back = pointAlong(stops, Math.max(0, f - dF), acc)
  const ahead = pointAlong(stops, Math.min(1, f + dF), acc)
  const hIn = f - dF > 0 ? bearing(back, pos) : bearing(pos, ahead)
  const hOut = f + dF < 1 ? bearing(pos, ahead) : hIn
  const heading = (hIn + wrap180(hOut - hIn) / 2 + 360) % 360
  const turn = Math.max(-1, Math.min(1, wrap180(hOut - hIn) / 50))
  const km = f * totalKm
  const airborne = smooth(Math.min(km, totalKm - km) / CLIMB_KM)

  const dropSim = DROP_MS * clock.speed
  const ringSim = RING_MS * clock.speed
  let deliveredCount = 0
  const drops: Drop[] = []
  for (const p of passes) {
    const since = clock.simMs - p.f * SANTA_TRIP_MS
    if (since < 0) break
    if (since >= dropSim) deliveredCount++
    if (since < dropSim + ringSim) drops.push({ pass: p, k: since / dropSim })
  }
  return { departed: true, f, pos, heading, turn, airborne, deliveredCount, drops }
}

/** Za kolik ms reálného času Santa doručí dárek na zastávku (záporné = už doručil). Null, když zastávka v trase není. */
export function msUntilDelivered(plan: FlightPlan, clock: Clock, stopId: string): number | null {
  const p = plan.passes.find((x) => x.id === stopId)
  if (!p) return null
  return (p.f * SANTA_TRIP_MS - clock.simMs) / clock.speed + DROP_MS
}
