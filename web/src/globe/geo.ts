// Geometrie trasy na kouli: zahuštění po velké kružnici, délky a poloha Santy.
import type { RouteStop } from '../types'

export type LngLat = [number, number]
const R_EARTH = 6371
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

function toVec(lat: number, lon: number): [number, number, number] {
  const la = rad(lat), lo = rad(lon)
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]
}

function toLatLon([x, y, z]: [number, number, number]): [number, number] {
  return [deg(Math.atan2(z, Math.hypot(x, y))), deg(Math.atan2(y, x))]
}

/** Úhlová vzdálenost v radiánech. */
function angle(a: [number, number, number], b: [number, number, number]): number {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  return Math.acos(dot)
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return angle(toVec(lat1, lon1), toVec(lat2, lon2)) * R_EARTH
}

/** Bod na velké kružnici mezi a a b, f ∈ [0, 1]. Vrací [lat, lon]. */
function slerp(a: [number, number, number], b: [number, number, number], f: number): [number, number] {
  const w = angle(a, b)
  if (w < 1e-9) return toLatLon(a)
  const s = Math.sin(w)
  const ka = Math.sin((1 - f) * w) / s, kb = Math.sin(f * w) / s
  return toLatLon([a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb])
}

/**
 * Celá trasa jako jedna zahuštěná linie [lon, lat], krok zhruba stepKm.
 * Délky se rozbalí (žádný skok o 360°), aby linie přes antimeridián i pól nebyla přeškrtnutá.
 * Body na pólu dostanou délku sousedního bodu, protože délka na pólu není definovaná.
 */
export function densifyRoute(stops: RouteStop[], stepKm = 150): LngLat[] {
  const out: LngLat[] = []
  let prevLon: number | null = null
  const push = (lat: number, lon: number) => {
    if (prevLon !== null) {
      while (lon - prevLon > 180) lon -= 360
      while (lon - prevLon < -180) lon += 360
    }
    prevLon = lon
    out.push([lon, lat])
  }
  for (let i = 0; i + 1 < stops.length; i++) {
    const [, la1, lo1] = stops[i], [, la2, lo2] = stops[i + 1]
    const a = toVec(la1, lo1), b = toVec(la2, lo2)
    const n = Math.max(1, Math.ceil((angle(a, b) * R_EARTH) / stepKm))
    for (let j = i === 0 ? 0 : 1; j <= n; j++) {
      const [lat, lon] = slerp(a, b, j / n)
      // na pólu použij délku druhého konce úseku
      const atPole = Math.abs(lat) > 89.999
      push(lat, atPole ? (j === 0 ? lo2 : lo1) : lon)
    }
  }
  return out
}

/** Kumulativní délky úseků mezi zastávkami (km). */
export function cumulativeKm(stops: RouteStop[]): number[] {
  const acc = [0]
  for (let i = 1; i < stops.length; i++) {
    const [, la1, lo1] = stops[i - 1], [, la2, lo2] = stops[i]
    acc.push(acc[i - 1] + distanceKm(la1, lo1, la2, lo2))
  }
  return acc
}

/** Poloha na trase v podílu f ∈ [0, 1] celkové délky. Vrací [lon, lat]. */
export function pointAlong(stops: RouteStop[], f: number, acc = cumulativeKm(stops)): LngLat {
  const total = acc[acc.length - 1]
  if (stops.length < 2 || total === 0) return [stops[0]?.[2] ?? 0, stops[0]?.[1] ?? 90]
  const target = Math.max(0, Math.min(1, f)) * total
  let i = 1
  while (i < acc.length - 1 && acc[i] < target) i++
  const segLen = acc[i] - acc[i - 1]
  const local = segLen === 0 ? 0 : (target - acc[i - 1]) / segLen
  const [, la1, lo1] = stops[i - 1], [, la2, lo2] = stops[i]
  const [lat, lon] = slerp(toVec(la1, lo1), toVec(la2, lo2), local)
  return [lon, lat]
}

/** Jak dlouho Santovi trvá celá trasa. Konstantní rychlost, jen pro zobrazení. */
export const SANTA_TRIP_MS = 24 * 3600 * 1000

/** Podíl ujeté trasy v čase now (0 před odjezdem, 1 po návratu). */
export function santaProgress(departureAt: string, now: number, tripMs: number = SANTA_TRIP_MS): number {
  return Math.max(0, Math.min(1, (now - Date.parse(departureAt)) / tripMs))
}

/**
 * Délka celé cesty tak, aby Santa dorazil na zastávku stopId přesně v arrivalAt (konstantní rychlost).
 * Když zastávka v trase není, vrátí undefined (použije se výchozí délka).
 */
export function tripMsForArrival(stops: RouteStop[], stopId: string, departureAt: string, arrivalAt: string): number | undefined {
  const i = stops.findIndex(([id]) => id === stopId)
  if (i <= 0) return undefined
  const acc = cumulativeKm(stops)
  const share = acc[i] / acc[acc.length - 1]
  const ms = Date.parse(arrivalAt) - Date.parse(departureAt)
  return share > 0 && ms > 0 ? ms / share : undefined
}
