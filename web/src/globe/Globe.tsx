import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import type { FeatureCollection } from 'geojson'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import type { Flake, Phase, Route, Seg } from '../types'
import { addFlakeImages, restyleBasemap } from './basemap'
import { VILLAGE, VILLAGE_ID, WORKSHOP, makePlan, readClock, readScrub, type FlightState } from './flight'
import { CameraFollow, type FollowMode } from './follow'
import { densifyRoute, distanceKm, type LngLat } from './geo'
import { elvesSvg, workshopSvg } from './markers'
import type { SleighInputs, SleighLayer } from './sleigh/layer'
import { startSnow } from './snow'
import { ROUTE } from './theme'

const Workshop = lazy(() => import('./workshop/Workshop'))

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
/** Mapbox nevykreslí GeoJSON severněji než ~85,05°. Polární čepičku trasy kreslíme sami. */
const MAPBOX_MAX_LAT = 85
/** Nad zoomem 5 přechází Mapbox z glóbu do Mercatoru; 3D vrstva počítá jen s glóbem. */
const MAX_ZOOM = 5
const KM_PER_UNIT = 6371 / (8192 / (2 * Math.PI))
const SCRUB_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_MOCK === '1'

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
  /** demo instance: povolí ladicí `?t=0.37&speed=200` i v produkci */
  demo?: boolean
  elvesBranches?: number | null
  onElvesClick?: () => void
  /** zvýrazněná zastávka (doručení): zlatá, s vlastním velkým dárkem */
  highlightStopId?: string | null
  /** výchozí střed pohledu místo Evropy a pólu */
  focus?: LngLat | null
  /** vločka Elfí vesničky: v dílně se z jejích segmentů staví vločka na podstavci */
  elvesFlake?: Flake | null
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

function initialView(width: number, focus?: LngLat | null) {
  if (focus) return { center: focus, zoom: width < 500 ? 1.9 : 2.4 }
  // Evropa a severní pól musí být vidět i na telefonu.
  return { center: [12, 60] as [number, number], zoom: width < 500 ? 0.85 : width < 1000 ? 1.25 : 1.6 }
}

const stopColor = (id: string | null | undefined) => ['case', ['==', ['get', 'id'], id ?? ''], ROUTE.mine, ROUTE.stop]

/** Filtry zastávek podle toho, kolik jich už má dárek. */
function applyDelivered(map: mapboxgl.Map, ids: string[]) {
  const isDelivered = ['in', ['get', 'id'], ['literal', ids]]
  map.setFilter('stops', ['!', isDelivered] as mapboxgl.FilterSpecification)
  map.setFilter('stops-halo', ['!', isDelivered] as mapboxgl.FilterSpecification)
  map.setFilter('stops-delivered', isDelivered as mapboxgl.FilterSpecification)
}

export default function Globe(props: GlobeProps) {
  const { route, demo, elvesBranches, onElvesClick, highlightStopId, className } = props
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const readyRef = useRef(false)
  const elvesLabelRef = useRef<HTMLSpanElement | null>(null)
  const onElvesRef = useRef(onElvesClick)
  const latest = useRef(props)
  const lineRef = useRef<LngLat[]>([])
  const drawPolarRef = useRef<() => void>(() => {})
  const followRef = useRef<CameraFollow | null>(null)
  const [mode, setMode] = useState<FollowMode>('free')
  const modeRef = useRef<FollowMode>('free')

  const scrub = useMemo(() => (SCRUB_ALLOWED || demo ? readScrub() : null), [demo])
  const plan = useMemo(() => makePlan(route), [route])
  const planRef = useRef(plan)
  const [scrubPct, setScrubPct] = useState<number | null>(null)
  const [inWorkshop, setInWorkshop] = useState(false)
  const enterRef = useRef<() => void>(() => {})

  // nejnovější props pro mapu a 3D vrstvu, které žijí mimo React
  useLayoutEffect(() => {
    latest.current = props
    onElvesRef.current = onElvesClick
    modeRef.current = mode
    planRef.current = plan
  })

  // inicializace mapy (jednou)
  useEffect(() => {
    if (!TOKEN || !box.current) return
    mapboxgl.accessToken = TOKEN
    const width = box.current.clientWidth
    const view = initialView(width, latest.current.focus)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const compact = () => (box.current?.clientWidth ?? 1000) < 600
    const map = new mapboxgl.Map({
      container: box.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      projection: 'globe',
      center: view.center,
      zoom: view.zoom,
      maxZoom: MAX_ZOOM,
      minZoom: 0.5,
      antialias: true,
      attributionControl: false,
      logoPosition: 'bottom-left',
    })
    mapRef.current = map
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')

    let deliveredKey = ''
    let villageDone = false
    let lastDone = 0
    const onFrame = (s: FlightState) => {
      const passes = planRef.current.passes
      const key = `${planRef.current.route.version}:${s.deliveredCount}`
      if (key !== deliveredKey && readyRef.current) {
        deliveredKey = key
        const ids = passes.slice(0, s.deliveredCount).map((p) => p.id)
        applyDelivered(map, ids)
        const done = ids.includes(VILLAGE_ID)
        if (done !== villageDone) {
          villageDone = done
          elves.classList.toggle('is-delivered', done)
        }
      }
      const now = performance.now()
      if (now - lastDone > 400 && readyRef.current) {
        lastDone = now
        const stops = planRef.current.route.stops
        const done: LngLat[] = []
        if (s.departed && s.f > 0) {
          const acc = planRef.current.acc
          const target = s.f * planRef.current.totalKm
          const upto = stops.filter((_, i) => acc[i] <= target)
          done.push(...densifyRoute(upto, 50), s.pos)
        }
        ;(map.getSource('route-done') as GeoJSONSource | undefined)?.setData(routeGeoJSON(s.f >= 1 ? lineRef.current : done))
        if (scrub) setScrubPct(Math.round(s.f * 100))
      }
    }

    const inputs = (): SleighInputs => {
      const p = latest.current
      return {
        plan: planRef.current,
        clock: () => readClock(p.phase, p.departureAt, p.clockOffsetMs ?? 0, scrub),
        highlightStopId: p.highlightStopId ?? null,
        mode: modeRef.current,
        reducedMotion,
        compact: compact(),
      }
    }
    // three.js a model saní se načtou až po glóbu, aby mapa naběhla rychle
    let layer: SleighLayer | null = null
    let alive = true
    const layerReady = import('./sleigh/layer').then(({ SleighLayer }) => {
      if (!alive) return
      layer = new SleighLayer(inputs, onFrame)
      if (import.meta.env.DEV) Object.assign(window, { __sleigh: layer, __map: map })
    })

    map.on('style.load', () => {
      restyleBasemap(map)
      addFlakeImages(map)
      const p = latest.current
      lineRef.current = densifyRoute(p.route.stops, 50)
      map.addSource('route', { type: 'geojson', data: routeGeoJSON(lineRef.current) })
      map.addSource('route-done', { type: 'geojson', data: routeGeoJSON([]) })
      map.addSource('stops', { type: 'geojson', data: stopsGeoJSON(p.route) })
      const lineLayout = { 'line-cap': 'round', 'line-join': 'round' } as const
      map.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: lineLayout, paint: { 'line-color': ROUTE.line, 'line-width': 6, 'line-opacity': ROUTE.glowOpacity, 'line-blur': 4 } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: lineLayout, paint: { 'line-color': ROUTE.line, 'line-width': 1.4, 'line-opacity': ROUTE.lineOpacity } })
      map.addLayer({ id: 'route-done', type: 'line', source: 'route-done', layout: lineLayout, paint: { 'line-color': ROUTE.done, 'line-width': 2.2, 'line-opacity': ROUTE.doneOpacity } })
      map.addLayer({
        id: 'stops-halo',
        type: 'circle',
        source: 'stops',
        paint: { 'circle-color': ROUTE.stopHalo, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 5, 5, 11], 'circle-opacity': 0.2, 'circle-blur': 1 },
      })
      map.addLayer({
        id: 'stops',
        type: 'circle',
        source: 'stops',
        paint: { 'circle-color': stopColor(p.highlightStopId) as never, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2, 5, 4.5] },
      })
      map.addLayer({
        id: 'stops-delivered',
        type: 'symbol',
        source: 'stops',
        filter: ['in', ['get', 'id'], ['literal', []]],
        layout: {
          'icon-image': ['case', ['==', ['get', 'id'], p.highlightStopId ?? ''], 'flake-gold', 'flake-ice'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 0, 0.55, 3, 0.8, 5, 1.1],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })
      readyRef.current = true
      void layerReady.then(() => {
        if (alive && layer && !map.getLayer(layer.id)) map.addLayer(layer)
      })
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

    const stopSnow = startSnow(map.getCanvasContainer())

    // Elfí vesnička na pólu (sirotci bez pozvánky, dostane poslední dárek) a Santova dílna vedle ní.
    // Při oddálení by splynuly, proto je od sebe drží i posun v pixelech.
    const elves = document.createElement('button')
    elves.type = 'button'
    elves.className = 'globe-elves'
    elves.innerHTML = `<span class="globe-elves-label"></span>${elvesSvg()}`
    elvesLabelRef.current = elves.querySelector('.globe-elves-label')
    elves.addEventListener('click', (e) => {
      e.stopPropagation()
      onElvesRef.current?.()
    })
    new mapboxgl.Marker({ element: elves, anchor: 'bottom', offset: [-46, 0] }).setLngLat(VILLAGE).addTo(map)

    const shop = document.createElement('button')
    shop.type = 'button'
    shop.className = 'globe-elves globe-workshop'
    shop.innerHTML = `<span class="globe-elves-label">${t.workshop}</span>${workshopSvg()}`
    shop.setAttribute('aria-label', t.workshopEnter)
    shop.addEventListener('click', (e) => {
      e.stopPropagation()
      enterRef.current()
    })
    new mapboxgl.Marker({ element: shop, anchor: 'bottom', offset: [46, 0] }).setLngLat(WORKSHOP).addTo(map)

    // přiblížení až na doraz u pólu = vstup do dílny
    map.on('zoomend', (e) => {
      if (!e.originalEvent || map.getZoom() < MAX_ZOOM - 0.1) return
      const p = map.project([WORKSHOP[0], 85])
      const c = map.getContainer()
      if (Math.hypot(p.x - c.clientWidth / 2, p.y - c.clientHeight / 2) < 0.4 * Math.min(c.clientWidth, c.clientHeight)) enterRef.current()
    })

    followRef.current = new CameraFollow(map, {
      state: () => layer?.state ?? null,
      pxPerKm: () => (layer?.pxPerUnit ?? 1) / KM_PER_UNIT,
      compact,
      reducedMotion,
      onChange: setMode,
    })

    return () => {
      readyRef.current = false
      followRef.current?.destroy()
      followRef.current = null
      stopSnow()
      try {
        alive = false
        if (layer && map.getLayer(layer.id)) map.removeLayer(layer.id)
      } catch {
        /* mapa už je pryč */
      }
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    map.setPaintProperty('stops', 'circle-color', stopColor(highlightStopId) as never)
    map.setLayoutProperty('stops-delivered', 'icon-image', ['case', ['==', ['get', 'id'], highlightStopId ?? ''], 'flake-gold', 'flake-ice'])
  }, [highlightStopId])

  // průlet z glóbu do dílny a zpět
  const enterWorkshop = useCallback(() => {
    const map = mapRef.current
    if (!map || inWorkshop) return
    followRef.current?.set('free')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    map.flyTo({ center: [WORKSHOP[0], 84.6], zoom: MAX_ZOOM - 0.2, pitch: 62, bearing: 0, duration: reduced ? 0 : 2200, essential: true })
    window.setTimeout(() => setInWorkshop(true), reduced ? 0 : 1500)
  }, [inWorkshop])
  useLayoutEffect(() => {
    enterRef.current = enterWorkshop
  })
  const exitWorkshop = useCallback(() => {
    setInWorkshop(false)
    const map = mapRef.current
    if (!map) return
    const v = initialView(map.getContainer().clientWidth, latest.current.focus)
    map.flyTo({ ...v, pitch: 0, bearing: 0, duration: 2400, essential: true })
  }, [])
  const flakeSegs = useMemo<Seg[] | null>(() => props.elvesFlake?.branches.flatMap((b) => b.segs) ?? null, [props.elvesFlake])

  useEffect(() => {
    const label = elvesLabelRef.current
    if (label) label.textContent = elvesBranches == null ? t.elvesVillage : `${t.elvesVillage} · ${elvesBranches}`
  }, [elvesBranches])

  if (!TOKEN) {
    return (
      <div className={`globe globe-placeholder ${className ?? ''}`}>
        <div className="globe-placeholder-orb" />
        <p className="muted">{t.globeNoToken}</p>
      </div>
    )
  }
  const toggle = (m: FollowMode) => followRef.current?.set(mode === m ? 'free' : m)
  return (
    <div className={`globe ${className ?? ''}`}>
      <div ref={box} className="globe-map" />
      {inWorkshop && (
        <Suspense fallback={null}>
          <Workshop flakeSegs={flakeSegs} santaAway={plan.passes.length > 0 && readClock(props.phase, props.departureAt, props.clockOffsetMs ?? 0, scrub).departed} onExit={exitWorkshop} />
        </Suspense>
      )}
      <div className="globe-controls" role="group" aria-label={t.cameraControls} hidden={inWorkshop}>
        <button type="button" className="globe-btn" aria-pressed={mode === 'follow'} onClick={() => toggle('follow')}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="3.2" />
            <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3" />
            <circle cx="10" cy="10" r="6.5" fill="none" />
          </svg>
          {t.followSanta}
        </button>
        <button type="button" className="globe-btn" aria-pressed={mode === 'ride'} onClick={() => toggle('ride')}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M2 13.5h13.5c1.6 0 2.5-1 2.5-2.4M4.5 13.5V9.2c0-1.2.8-2 2-2h3.2l2 2.6h2.8" fill="none" />
            <path d="M2.5 16.5h14" />
          </svg>
          {t.rideAboard}
        </button>
      </div>
      {scrubPct != null && <div className="globe-demo">{t.demoScrub(scrubPct)}</div>}
    </div>
  )
}
