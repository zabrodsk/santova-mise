// Jméno místa zastávky (trasa nese jen souřadnice): reverzní geokódování Mapboxu, jednou na místo.
const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined
const cache = new Map<string, Promise<string>>()
const keyOf = (lat: number, lon: number) => `${lat.toFixed(3)},${lon.toFixed(3)}`

export function coordsLabel(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`
}

interface Feature {
  properties?: { name?: string; context?: { country?: { name?: string } } }
}
interface GeocodeResponse {
  features?: Feature[]
}

// jen města (ne čtvrti jako „Berlin-Mitte“), jinde kraj nebo země
const TYPES = ['place', 'region', 'country']

export interface StopName {
  /** krátce na mapu: „Oslo“ */
  short: string
  /** do karet: „Oslo, Norway“ */
  full: string
}

function names(f: Feature | undefined): StopName | null {
  const name = f?.properties?.name
  if (!name) return null
  const country = f?.properties?.context?.country?.name
  return { short: name, full: country && country !== name ? `${name}, ${country}` : name }
}

/**
 * Jména všech zastávek jedním dotazem (dávkové geokódování Mapboxu), kvůli popiskům na mapě.
 * Výsledky naplní i cache pro placeName(), takže karty a panel už se neptají znovu.
 */
export async function stopNames(stops: { id: string; lat: number; lon: number }[]): Promise<Map<string, StopName>> {
  const out = new Map<string, StopName>()
  if (!TOKEN || !stops.length) return out
  try {
    const body = stops.map((s) => ({ longitude: s.lon, latitude: s.lat, types: TYPES, language: 'en', limit: 1 }))
    const r = await fetch(`https://api.mapbox.com/search/geocode/v6/batch?access_token=${TOKEN}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!r.ok) return out
    const j = (await r.json()) as { batch?: GeocodeResponse[] }
    stops.forEach((s, i) => {
      const n = names(j.batch?.[i]?.features?.[0])
      if (!n) return
      out.set(s.id, n)
      const key = keyOf(s.lat, s.lon)
      if (!cache.has(key)) cache.set(key, Promise.resolve(n.full))
    })
  } catch {
    /* bez sítě zůstanou zastávky bez popisku */
  }
  return out
}

/** „Oslo, Norway“; bez tokenu, sítě nebo výsledku souřadnice. */
export function placeName(lat: number, lon: number): Promise<string> {
  const key = keyOf(lat, lon)
  const hit = cache.get(key)
  if (hit) return hit
  const fallback = coordsLabel(lat, lon)
  const q = new URLSearchParams({ longitude: String(lon), latitude: String(lat), types: TYPES.join(','), language: 'en', limit: '1' })
  const p = !TOKEN
    ? Promise.resolve(fallback)
    : fetch(`https://api.mapbox.com/search/geocode/v6/reverse?${q}&access_token=${TOKEN}`)
        .then((r) => (r.ok ? (r.json() as Promise<GeocodeResponse>) : null))
        .then((j) => names(j?.features?.[0])?.full ?? fallback)
        .catch(() => fallback)
  cache.set(key, p)
  return p
}
