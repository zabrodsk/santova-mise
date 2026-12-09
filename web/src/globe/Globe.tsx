import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import type { FeatureCollection } from 'geojson'
import { useEffect, useRef } from 'react'
import type { Phase, Route } from '../types'
import { cumulativeKm, densifyRoute, distanceKm, pointAlong, santaProgress, type LngLat } from './geo'
import elvesUrl from '../design/assets/map-elves.svg'
import santaDayUrl from '../design/assets/map-santa.svg'
import santaNightUrl from '../design/assets/map-santa-night.svg'
import { t } from '../i18n'
import { token, usePhase, type DayPhase } from '../phase'

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
const POLE: [number, number] = [0, 90]
/** Mapbox nevykreslí GeoJSON severněji než ~85,05°. Polární čepičku trasy kreslíme sami. */
const MAPBOX_MAX_LAT = 85

/** Úseky zahuštěné trasy, které leží za hranicí Mapboxu (včetně bodu těsně pod ní pro napojení). */
function polarRuns(line: LngLat[]): LngLat[][] {
  const runs: LngLat[][] = []
  let cur: LngLat[] | null = null
  for (let i = 0; i < line.length; i++) {
    const inside = line[i][1] >= MAPBOX_MAX_LAT
    if (inside) {
      if (!cur) cur = i > 0 ? [line[i - 1]] : []
      cur.push(line[i])
    } else if (cur) {
      cur.push(line[i])
      runs.push(cur)
      cur = null
    }
  }
  if (cur) runs.push(cur)
  return runs
}

/** Je bod na přivrácené straně glóbu? (hrubě podle úhlu od středu pohledu) */
function facing(map: mapboxgl.Map, [lon, lat]: LngLat): boolean {
  const c = map.getCenter()
  return distanceKm(c.lat, c.lng, lat, lon) < 6371 * ((80 * Math.PI) / 180)
}

export interface GlobeProps {
  route: Route
  phase: Phase
  departureAt: string
  /** serverový čas minus čas prohlížeče (ms), aby Santa jel podle serveru */
  clockOffsetMs?: number
  elvesBranches?: number | null
  onElvesClick?: () => void
  /** zvýrazněná zastávka (doručení) */
  highlightStopId?: string | null
  /** zastávka, která má bliknout (nová); flashKey změnou spustí bliknutí znovu */
  flashStopId?: string | null
  flashKey?: number
  /** jak dlouho Santa jede celou trasu (ms); výchozí SANTA_TRIP_MS */
  tripMs?: number
  /** výchozí střed kamery [lon, lat] (doručení: zastávka příjemce) */
  focus?: [number, number] | null
  className?: string
}

function routeGeoJSON(line: LngLat[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: line.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : [],
  }
}

function stopsGeoJSON(route: Route): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: route.stops
      .filter(([id]) => id !== 'pole')
      .map(([id, lat, lon]) => ({ type: 'Feature', properties: { id }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
  }
}

const STYLE: Record<DayPhase, string> = {
  day: 'mapbox://styles/mapbox/light-v11',
  night: 'mapbox://styles/mapbox/dark-v11',
}

/** Přebarví podkladovou mapu podle tokenů (design: pevnina, voda, hranice; bez popisků a silnic). */
function paintBase(map: mapboxgl.Map) {
  const land = token('--map-land'), water = token('--map-water'), border = token('--map-border')
  for (const layer of map.getStyle()?.layers ?? []) {
    const id = layer.id
    if (layer.type === 'background') map.setPaintProperty(id, 'background-color', land)
    else if (layer.type === 'fill') {
      if (id.includes('water')) map.setPaintProperty(id, 'fill-color', water)
      else map.setLayoutProperty(id, 'visibility', 'none')
    } else if (layer.type === 'line' && id.startsWith('admin-0')) {
      map.setPaintProperty(id, 'line-color', border)
      map.setPaintProperty(id, 'line-width', 0.5)
    } else if (layer.type === 'line' && id.includes('water')) map.setLayoutProperty(id, 'visibility', 'none')
    else if (layer.type === 'symbol' || layer.type === 'line' || layer.type === 'fill-extrusion' || layer.type === 'hillshade')
      map.setLayoutProperty(id, 'visibility', 'none')
  }
}

// space-color = pozadí stránky, aby za glóbem nebyl vidět čtverec (koncept 01-mise-desktop-noc).
// Hvězdy Mapboxu vesmír ztmaví (#111317 → #07080c), proto jsou vypnuté; noční atmosféru dělá sníh přes celou stránku.
function paintFog(map: mapboxgl.Map, phase: DayPhase) {
  map.setFog(
    phase === 'night'
      ? { color: token('--map-fog'), 'high-color': '#22262e', 'horizon-blend': 0.05, 'space-color': token('--c-bg'), 'star-intensity': 0 }
      : { color: '#ffffff', 'high-color': '#ffffff', 'horizon-blend': 0.04, 'space-color': '#ffffff', 'star-intensity': 0 },
  )
}

function stopColor(highlightStopId?: string | null): mapboxgl.ExpressionSpecification {
  return ['case', ['==', ['get', 'id'], highlightStopId ?? ''], token('--c-ribbon'), token('--map-stop')]
}

function initialView(width: number, focus?: [number, number] | null) {
  // Evropa a severní pól musí být vidět i na telefonu. Se zastávkou se kamera posune k ní, pól zůstane nahoře.
  const center: [number, number] = focus ? [focus[0], Math.max(35, Math.min(62, (focus[1] + 90) / 2))] : [12, 60]
  return { center, zoom: width < 500 ? 0.85 : width < 1000 ? 1.25 : 1.6 }
}

export default function Globe(props: GlobeProps) {
  const { route, phase, departureAt, clockOffsetMs = 0, elvesBranches, highlightStopId, flashStopId, flashKey = 0, tripMs, className } = props
  const dayPhase = usePhase()
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const readyRef = useRef(false)
  const santaRef = useRef<mapboxgl.Marker | null>(null)
  const santaImgRef = useRef<HTMLImageElement | null>(null)
  const elvesLabelRef = useRef<HTMLSpanElement | null>(null)
  const latest = useRef(props)
  latest.current = props
  const lineRef = useRef<LngLat[]>([])
  const drawPolarRef = useRef<() => void>(() => {})
  const phaseRef = useRef(dayPhase)

  // inicializace mapy (jednou)
  useEffect(() => {
    if (!TOKEN || !box.current) return
    mapboxgl.accessToken = TOKEN
    const view = initialView(box.current.clientWidth, latest.current.focus)
    const map = new mapboxgl.Map({
      container: box.current,
      style: STYLE[phaseRef.current],
      projection: 'globe',
      center: view.center,
      zoom: view.zoom,
      attributionControl: false,
      logoPosition: 'bottom-left',
    })
    mapRef.current = map
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')

    // Při každém načtení stylu (i po přepnutí den/noc) přebarvi podklad a přidej naše vrstvy.
    map.on('style.load', () => {
      const p = latest.current
      const night = phaseRef.current === 'night'
      paintBase(map)
      paintFog(map, phaseRef.current)
      lineRef.current = densifyRoute(p.route.stops, 50)
      map.addSource('route', { type: 'geojson', data: routeGeoJSON(lineRef.current) })
      map.addSource('stops', { type: 'geojson', data: stopsGeoJSON(p.route) })
      map.addLayer({
        id: 'route-glow',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': token('--map-route'), 'line-width': 6, 'line-opacity': night ? 0.3 : 0, 'line-blur': 4 },
      })
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': token('--map-route'), 'line-width': 1.5 },
      })
      map.addLayer({
        id: 'stops',
        type: 'circle',
        source: 'stops',
        paint: {
          'circle-color': stopColor(p.highlightStopId),
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2.5, 5, 4],
          'circle-stroke-color': night ? token('--c-bg') : '#ffffff',
          'circle-stroke-width': 1.5,
        },
      })
      map.addLayer({
        id: 'stops-flash',
        type: 'circle',
        source: 'stops',
        filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-color': token('--c-ribbon'), 'circle-radius': 0, 'circle-opacity': 0, 'circle-stroke-color': token('--c-ribbon'), 'circle-stroke-width': 2, 'circle-stroke-opacity': 0 },
      })
      readyRef.current = true
      drawPolarRef.current()
    })

    // SVG vrstva pro polární úseky trasy, pod značkami
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('class', 'globe-polar')
    const g = document.createElementNS(ns, 'g')
    svg.appendChild(g)
    map.getCanvasContainer().appendChild(svg)
    drawPolarRef.current = () => {
      const paths: string[] = []
      for (const run of polarRuns(lineRef.current)) {
        let d = ''
        let pen = false
        for (const pt of run) {
          if (!facing(map, pt)) {
            pen = false
            continue
          }
          const { x, y } = map.project(pt)
          d += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
          pen = true
        }
        if (d) paths.push(d)
      }
      const d = paths.join('')
      g.innerHTML = d ? `<path d="${d}"/>` : ''
    }
    map.on('render', () => drawPolarRef.current())

    // Elfí vesnička na pólu: odkaz na její vločku
    const elves = document.createElement('a')
    elves.href = '/f/f_elves'
    elves.className = 'globe-elves'
    elves.innerHTML = `<img src="${elvesUrl}" alt="" width="28" height="28"><span class="globe-elves-label"></span>`
    elvesLabelRef.current = elves.querySelector('.globe-elves-label')
    elves.addEventListener('click', (e) => {
      const cb = latest.current.onElvesClick
      if (cb) {
        e.preventDefault()
        cb()
      }
    })
    new mapboxgl.Marker({ element: elves, anchor: 'left', offset: [-14, 0] }).setLngLat(POLE).addTo(map)

    // Santa: čeká u vesničky, ve fázi departed jede po trase
    const santa = document.createElement('div')
    santa.className = 'globe-santa'
    const img = document.createElement('img')
    img.alt = ''
    img.width = 44
    img.height = 44
    img.src = phaseRef.current === 'night' ? santaNightUrl : santaDayUrl
    santa.appendChild(img)
    santaImgRef.current = img
    santaRef.current = new mapboxgl.Marker({ element: santa, anchor: 'bottom', offset: [-30, -6] }).setLngLat(POLE).addTo(map)

    return () => {
      readyRef.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // den / noc: jiný podkladový styl, vrstvy se přidají znovu ve style.load
  useEffect(() => {
    if (phaseRef.current === dayPhase) return
    phaseRef.current = dayPhase
    if (santaImgRef.current) santaImgRef.current.src = dayPhase === 'night' ? santaNightUrl : santaDayUrl
    const map = mapRef.current
    if (!map) return
    readyRef.current = false
    map.setStyle(STYLE[dayPhase])
  }, [dayPhase])

  // data trasy
  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    lineRef.current = densifyRoute(route.stops, 50)
    ;(map.getSource('route') as GeoJSONSource | undefined)?.setData(routeGeoJSON(lineRef.current))
    ;(map.getSource('stops') as GeoJSONSource | undefined)?.setData(stopsGeoJSON(route))
    drawPolarRef.current()
  }, [route])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setPaintProperty('stops', 'circle-color', stopColor(highlightStopId))
  }, [highlightStopId])

  // bliknutí nové zastávky: červený kruh se rozplyne do 18 px, 2× (design --t-stop-pulse 1,6 s)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !flashStopId) return
    let raf = 0
    const begin = performance.now()
    const run = () => {
      if (!readyRef.current) {
        raf = requestAnimationFrame(run)
        return
      }
      const tt = (performance.now() - begin) / 1600
      if (tt >= 2) {
        map.setPaintProperty('stops-flash', 'circle-opacity', 0)
        map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 0)
        return
      }
      const p = tt % 1
      map.setFilter('stops-flash', ['==', ['get', 'id'], flashStopId])
      map.setPaintProperty('stops-flash', 'circle-radius', 3 + p * 18)
      map.setPaintProperty('stops-flash', 'circle-opacity', 0.25 * (1 - p))
      map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 0.9 * (1 - p))
      raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [flashStopId, flashKey])

  useEffect(() => {
    const label = elvesLabelRef.current
    if (label) label.textContent = elvesBranches == null ? t.elvesVillage : `${t.elvesVillage} · ${t.branches(elvesBranches)}`
  }, [elvesBranches])

  // pohyb Santy
  useEffect(() => {
    const santa = santaRef.current
    if (!santa) return
    const el = santa.getElement()
    if (phase !== 'departed') {
      santa.setLngLat(POLE).setOffset([-30, -6])
      el.classList.remove('is-moving')
      return
    }
    const acc = cumulativeKm(route.stops)
    const tick = () => {
      const f = santaProgress(departureAt, Date.now() + clockOffsetMs, tripMs)
      const atPole = f <= 0 || f >= 1
      const pos = atPole ? POLE : pointAlong(route.stops, f, acc)
      santa.setLngLat(pos).setOffset(atPole ? [-30, -6] : [0, 0])
      el.classList.toggle('is-moving', !atPole)
      // saně míří po směru jízdy: porovnej polohu za chvíli na obrazovce
      const map = mapRef.current
      if (map && !atPole) {
        const ahead = pointAlong(route.stops, Math.min(1, f + 0.002), acc)
        el.classList.toggle('flip', map.project(ahead).x < map.project(pos).x)
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [phase, route, departureAt, clockOffsetMs, tripMs])

  if (!TOKEN) {
    return (
      <div className={`globe globe-placeholder ${className ?? ''}`}>
        <div className="globe-placeholder-orb" />
      </div>
    )
  }
  return <div ref={box} className={`globe ${className ?? ''}`} />
}
