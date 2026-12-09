import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import type { FeatureCollection } from 'geojson'
import { useEffect, useRef } from 'react'
import type { Phase, Route } from '../types'
import { cumulativeKm, densifyRoute, distanceKm, pointAlong, santaProgress, type LngLat } from './geo'
import { t } from '../i18n'
import { SANTA_SVG, elvesSvg } from './markers'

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

function initialView(width: number, focus?: [number, number] | null) {
  // Evropa a severní pól musí být vidět i na telefonu. Se zastávkou se kamera posune k ní, pól zůstane nahoře.
  const center: [number, number] = focus ? [focus[0], Math.max(35, Math.min(62, (focus[1] + 90) / 2))] : [12, 60]
  return { center, zoom: width < 500 ? 0.85 : width < 1000 ? 1.25 : 1.6 }
}

export default function Globe(props: GlobeProps) {
  const { route, phase, departureAt, clockOffsetMs = 0, elvesBranches, onElvesClick, highlightStopId, flashStopId, flashKey = 0, tripMs, className } = props
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const readyRef = useRef(false)
  const santaRef = useRef<mapboxgl.Marker | null>(null)
  const elvesLabelRef = useRef<HTMLSpanElement | null>(null)
  const onElvesRef = useRef(onElvesClick)
  onElvesRef.current = onElvesClick
  const latest = useRef(props)
  latest.current = props
  const lineRef = useRef<LngLat[]>([])
  const drawPolarRef = useRef<() => void>(() => {})

  // inicializace mapy (jednou)
  useEffect(() => {
    if (!TOKEN || !box.current) return
    mapboxgl.accessToken = TOKEN
    const view = initialView(box.current.clientWidth, latest.current.focus)
    const map = new mapboxgl.Map({
      container: box.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      projection: 'globe',
      center: view.center,
      zoom: view.zoom,
      attributionControl: false,
      logoPosition: 'bottom-left',
    })
    mapRef.current = map
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')

    map.on('style.load', () => {
      map.setFog({
        color: 'rgb(18, 30, 62)',
        'high-color': 'rgb(40, 80, 140)',
        'horizon-blend': 0.06,
        'space-color': 'rgb(4, 7, 18)',
        'star-intensity': 0.35,
      })
      const p = latest.current
      lineRef.current = densifyRoute(p.route.stops, 50)
      map.addSource('route', { type: 'geojson', data: routeGeoJSON(lineRef.current) })
      map.addSource('stops', { type: 'geojson', data: stopsGeoJSON(p.route) })
      map.addLayer({
        id: 'route-glow',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#a9d6ff', 'line-width': 5, 'line-opacity': 0.15, 'line-blur': 3 },
      })
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#a9d6ff', 'line-width': 1.4, 'line-opacity': 0.75 },
      })
      map.addLayer({
        id: 'stops-halo',
        type: 'circle',
        source: 'stops',
        paint: { 'circle-color': '#a9d6ff', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 5, 5, 10], 'circle-opacity': 0.18, 'circle-blur': 1 },
      })
      map.addLayer({
        id: 'stops',
        type: 'circle',
        source: 'stops',
        paint: {
          'circle-color': ['case', ['==', ['get', 'id'], p.highlightStopId ?? ''], '#ffcf5a', '#e8f1ff'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2, 5, 4],
        },
      })
      map.addLayer({
        id: 'stops-flash',
        type: 'circle',
        source: 'stops',
        filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-color': '#ffcf5a', 'circle-radius': 0, 'circle-opacity': 0, 'circle-stroke-color': '#ffcf5a', 'circle-stroke-width': 2, 'circle-stroke-opacity': 0 },
      })
      readyRef.current = true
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
      g.innerHTML = d ? `<path class="glow" d="${d}"/><path d="${d}"/>` : ''
    }
    map.on('render', () => drawPolarRef.current())

    // Elfí vesnička na pólu
    const elves = document.createElement('button')
    elves.type = 'button'
    elves.className = 'globe-elves'
    elves.innerHTML = `<span class="globe-elves-label"></span>${elvesSvg()}`
    elvesLabelRef.current = elves.querySelector('.globe-elves-label')
    elves.addEventListener('click', (e) => {
      e.stopPropagation()
      onElvesRef.current?.()
    })
    new mapboxgl.Marker({ element: elves, anchor: 'bottom' }).setLngLat(POLE).addTo(map)

    // Santa: na pólu vedle vesničky, ve fázi departed na trase
    const santa = document.createElement('div')
    santa.className = 'globe-santa'
    santa.innerHTML = SANTA_SVG
    santaRef.current = new mapboxgl.Marker({ element: santa, anchor: 'center', offset: [26, -14] }).setLngLat(POLE).addTo(map)

    return () => {
      readyRef.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // data trasy
  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    lineRef.current = densifyRoute(route.stops, 50)
    ;(map.getSource('route') as GeoJSONSource | undefined)?.setData(routeGeoJSON(lineRef.current))
    drawPolarRef.current()
    ;(map.getSource('stops') as GeoJSONSource | undefined)?.setData(stopsGeoJSON(route))
  }, [route])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    map.setPaintProperty('stops', 'circle-color', ['case', ['==', ['get', 'id'], highlightStopId ?? ''], '#ffcf5a', '#e8f1ff'])
  }, [highlightStopId])

  // bliknutí nové zastávky: rozpínající se zlatý kruh, 3 pulzy za ~2,4 s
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
      const t = (performance.now() - begin) / 800
      if (t >= 3) {
        map.setPaintProperty('stops-flash', 'circle-opacity', 0)
        map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 0)
        return
      }
      const p = t % 1
      map.setFilter('stops-flash', ['==', ['get', 'id'], flashStopId])
      map.setPaintProperty('stops-flash', 'circle-radius', 4 + p * 22)
      map.setPaintProperty('stops-flash', 'circle-opacity', 0.35 * (1 - p))
      map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 1 - p)
      raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [flashStopId, flashKey])

  useEffect(() => {
    const label = elvesLabelRef.current
    if (label) label.textContent = elvesBranches == null ? t.elvesVillage : `${t.elvesVillage} · ${elvesBranches}`
  }, [elvesBranches])

  // pohyb Santy
  useEffect(() => {
    const santa = santaRef.current
    if (!santa) return
    if (phase !== 'departed') {
      santa.setLngLat(POLE).setOffset([26, -14])
      return
    }
    const acc = cumulativeKm(route.stops)
    const el = santa.getElement()
    const tick = () => {
      const f = santaProgress(departureAt, Date.now() + clockOffsetMs, tripMs)
      const atPole = f <= 0 || f >= 1
      const pos = atPole ? POLE : pointAlong(route.stops, f, acc)
      santa.setLngLat(pos).setOffset(atPole ? [26, -14] : [0, 0])
      // saně míří po směru jízdy: porovnej polohu za chvíli na obrazovce
      const map = mapRef.current
      if (map && !atPole) {
        const ahead = pointAlong(route.stops, Math.min(1, f + 0.002), acc)
        el.classList.toggle('flip', map.project(ahead).x < map.project(pos).x)
      }
    }
    tick()
    const t = window.setInterval(tick, 1000)
    return () => window.clearInterval(t)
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
