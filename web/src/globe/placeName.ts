// Jméno místa zastávky (trasa nese jen souřadnice): reverzní geokódování Mapboxu, jednou na místo.
const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined
const cache = new Map<string, Promise<string>>()

export function coordsLabel(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'W'}`
}

interface GeocodeResponse {
  features?: { properties?: { name?: string; context?: { country?: { name?: string } } } }[]
}

/** „Oslo, Norway“; bez tokenu, sítě nebo výsledku souřadnice. */
export function placeName(lat: number, lon: number): Promise<string> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`
  const hit = cache.get(key)
  if (hit) return hit
  const fallback = coordsLabel(lat, lon)
  const q = new URLSearchParams({ longitude: String(lon), latitude: String(lat), types: 'place,locality,region,country', language: 'en', limit: '1' })
  const p = !TOKEN
    ? Promise.resolve(fallback)
    : fetch(`https://api.mapbox.com/search/geocode/v6/reverse?${q}&access_token=${TOKEN}`)
        .then((r) => (r.ok ? (r.json() as Promise<GeocodeResponse>) : null))
        .then((j) => {
          const props = j?.features?.[0]?.properties
          const name = props?.name
          const country = props?.context?.country?.name
          if (!name) return fallback
          return country && country !== name ? `${name}, ${country}` : name
        })
        .catch(() => fallback)
  cache.set(key, p)
  return p
}
