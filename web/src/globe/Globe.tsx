import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import type { FeatureCollection } from 'geojson'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import type { Flake, Phase, Route, Seg } from '../types'
import { addCityLights, addRelief, addStopImages, applySky } from './basemap'
import { countdown, localTime } from '../format'
import { DROP_MS, VILLAGE, VILLAGE_ID, WORKSHOP, makePlan, readClock, readScrub, type FlightState, type Pass } from './flight'
import { installDesktopNav } from './desktop'
import { CameraFollow, MAX_ZOOM, type FollowMode } from './follow'
import { densifyRoute, distanceKm, SANTA_TRIP_MS, type LngLat } from './geo'
import { placeName, stopNames, type StopName } from './placeName'
import type { SleighInputs, SleighLayer } from './sleigh/layer'
import { startSnow, type Snow } from './snow'
import { SKY, type Sky } from './theme'
import { usePhase } from '../phase'
import './globe.css'

const Workshop = lazy(() => import('./workshop/Workshop'))
const Village = lazy(() => import('./village/Village'))

/** Místo, do kterého se dá z glóbu vletět. */
type Inside = 'workshop' | 'village'

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
/** od tohoto zoomu přiblížení u dílny nebo vesničky vede dovnitř (model je přes celou obrazovku) */
const ENTER_ZOOM = 9.2
/** kamera se při přiblížení sklání do 3D: od tohoto zoomu začíná, na druhém je skloněná naplno */
const TILT_FROM = 2, TILT_FULL = 6
/**
 * Náklon kamery: na sledování Santy už od startu šikmo (ne shora), s přiblížením se sklání až k TILT_MAX.
 * Glóbus v hero (embedded) je vystřižený do kruhu: zdálky zůstává čelně, nakloní se až přiblížením.
 */
const TILT_START = 45, TILT_MAX = 58
function tiltFor(z: number, flat = false) {
  const k = Math.min(1, Math.max(0, (z - TILT_FROM) / (TILT_FULL - TILT_FROM)))
  const base = flat ? 0 : TILT_START
  return base + k * k * (3 - 2 * k) * (TILT_MAX - base)
}
/** větší 3D model už popisek vedle sebe nepotřebuje */
const LABEL_MAX_PX = 340
/** Mapbox nevykreslí GeoJSON severněji než ~85,05°. Polární čepičku trasy kreslíme sami. */
const MAPBOX_MAX_LAT = 85
const SCRUB_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_MOCK === '1'
const NAV_HINT_KEY = 'santa.navHintSeen'
/** šipka „dovnitř“ v popiscích dílny a vesničky */
const ENTER_ICON = '<svg class="globe-enter" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg>'

/** Nápověda k ovládání na počítači, dokud ji člověk jednou nepoužije. */
function navHintWanted(): boolean {
  if (typeof window === 'undefined' || window.matchMedia('(pointer: coarse)').matches) return false
  try {
    return !localStorage.getItem(NAV_HINT_KEY)
  } catch {
    return true
  }
}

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
  /** zastávka, která má bliknout (nová, z živých událostí); změna flashKey spustí bliknutí znovu */
  flashStopId?: string | null
  flashKey?: number
  /** skutečná délka celé cesty (ms), aby Santa dorazil na zastávku přesně v arrivalAt; výchozí 24 h */
  tripMs?: number
  /** stránka mise: během letu kamera rovnou sleduje Santu */
  autoFollow?: boolean
  /** stav letu pro panel trackeru (asi 2× za sekundu) */
  onTrack?: (info: TrackInfo) => void
  /** glóbus uprostřed dlouhé stránky: kolečko a jeden prst posouvají stránku, mapu ovládá Ctrl + kolečko nebo dva prsty */
  embedded?: boolean
  /** výchozí přiblížení tak, aby koule zabrala tento díl kratší strany rámečku (0–1) */
  fit?: number
  className?: string
}

export interface TrackInfo {
  departed: boolean
  done: boolean
  delivered: number
  total: number
  km: number
  last: Pass | null
  next: Pass | null
  /** za kolik ms Santa dorazí k další zastávce (0 = právě teď) */
  nextInMs: number | null
}

function routeGeoJSON(line: LngLat[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: line.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : [],
  }
}

const tripStops = (route: Route) => route.stops.filter(([id]) => id !== 'pole')

function stopsGeoJSON(route: Route, names: Map<string, StopName>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: tripStops(route).map(([id, lat, lon]) => ({
      type: 'Feature',
      properties: { id, name: names.get(id)?.short ?? '' },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    })),
  }
}

/** Přiblížení, při kterém má koule průměr `fit` × kratší strana rámečku (poloměr koule = 512 · 2^zoom / 2π). */
function fitView<T extends { zoom: number }>(view: T, el: HTMLElement, fit?: number): T {
  if (!fit) return view
  const side = Math.min(el.clientWidth, el.clientHeight)
  return { ...view, zoom: Math.max(0.5, Math.log2((Math.PI * fit * side) / 512)) }
}

function initialView(width: number, focus?: LngLat | null, tilted = false) {
  if (focus) return { center: focus, zoom: width < 500 ? 1.9 : 2.4 }
  const zoom = width < 500 ? 0.85 : width < 1000 ? 1.25 : 1.6
  // Evropa a severní pól musí být vidět i na telefonu. Šikmá kamera se dívá přes střed k severu, proto střed
  // leží výš (Laponsko) a je o kousek blíž: Evropa je uprostřed a okraj glóbu tvoří obzor.
  if (tilted) return { center: [18, 72] as [number, number], zoom: zoom + 0.5 }
  return { center: [12, 60] as [number, number], zoom }
}

const isMine = (id: string | null | undefined) => ['==', ['get', 'id'], id ?? '']
/** Zastávky jsou vánoční stromky (po doručení s dárkem), tvoje zastávka má červenou hvězdu a je větší. */
const treeImage = (id: string | null | undefined, gift: boolean) => ['case', isMine(id), `stop-tree${gift ? '-gift' : ''}-mine`, `stop-tree${gift ? '-gift' : ''}`]
const treeSize = (id: string | null | undefined) => {
  const k = (v: number) => ['case', isMine(id), v * 1.3, v]
  return ['interpolate', ['linear'], ['zoom'], 0, k(0.42), 3, k(0.62), 5, k(0.82), 8, k(1)]
}

/** Den do Santova odjezdu, potom noc (včetně demo hodin a ?t=). */
const skyAt = (departed: boolean): Sky => (departed ? 'night' : 'day')

/** Proměnné --sky-* na kořeni dokumentu, aby se přebarvily i panely stránky nad glóbem. */
function applyUiVars(sky: Sky) {
  const root = document.documentElement
  root.dataset.sky = sky
  // stejný přepínač jako web/design/cervena-stuha/tokens.css
  for (const [k, v] of Object.entries(SKY[sky].ui)) root.style.setProperty(k, v)
}

/** Filtry zastávek podle toho, kolik jich už má dárek. */
function applyDelivered(map: mapboxgl.Map, ids: string[]) {
  const isDelivered = ['in', ['get', 'id'], ['literal', ids]]
  map.setFilter('stops', ['!', isDelivered] as mapboxgl.FilterSpecification)
  map.setFilter('stops-halo', ['!', isDelivered] as mapboxgl.FilterSpecification)
  map.setFilter('stops-delivered', isDelivered as mapboxgl.FilterSpecification)
}

export default function Globe(props: GlobeProps) {
  const { route, demo, elvesBranches, onElvesClick, highlightStopId, flashStopId, flashKey = 0, className } = props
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
  const [navHint, setNavHint] = useState(navHintWanted)
  const modeRef = useRef<FollowMode>('free')

  const scrub = useMemo(() => (SCRUB_ALLOWED || demo ? readScrub() : null), [demo])
  const plan = useMemo(() => makePlan(route), [route])
  const planRef = useRef(plan)
  const [scrubPct, setScrubPct] = useState<number | null>(null)
  const [inside, setInside] = useState<Inside | null>(null)
  const insideRef = useRef<Inside | null>(null)
  const [villageDelivered, setVillageDelivered] = useState(false)
  const enterRef = useRef<(place: Inside) => void>(() => {})
  const villageDoneRef = useRef(false)
  /** jména zastávek pro popisky na mapě (jedním dávkovým dotazem) */
  const namesRef = useRef(new Map<string, StopName>())
  const loadNamesRef = useRef<() => void>(() => {})
  // den/noc drží celá stránka (phase.ts); jen demo posuvník času ?t= si noc zapne sám
  const pagePhase = usePhase()
  const [scrubSky, setScrubSky] = useState<Sky>('night')
  const sky: Sky = scrub ? scrubSky : pagePhase
  const skyRef = useRef(sky)
  const appliedSkyRef = useRef<Sky | null>(null)
  const snowRef = useRef<Snow | null>(null)
  const mineRef = useRef<mapboxgl.Marker | null>(null)

  // nejnovější props pro mapu a 3D vrstvu, které žijí mimo React
  useLayoutEffect(() => {
    latest.current = props
    onElvesRef.current = onElvesClick
    modeRef.current = mode
    planRef.current = plan
    insideRef.current = inside
  })

  // inicializace mapy (jednou)
  useEffect(() => {
    if (!TOKEN || !box.current) return
    mapboxgl.accessToken = TOKEN
    const width = box.current.clientWidth
    const view = fitView(initialView(width, latest.current.focus, !latest.current.embedded), box.current, latest.current.fit)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const compact = () => (box.current?.clientWidth ?? 1000) < 600
    const map = new mapboxgl.Map({
      container: box.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      projection: 'globe',
      center: view.center,
      zoom: view.zoom,
      pitch: tiltFor(view.zoom, latest.current.embedded === true),
      maxZoom: MAX_ZOOM,
      minZoom: 0.5,
      maxPitch: 85,
      antialias: true,
      attributionControl: false,
      logoPosition: 'bottom-left',
      cooperativeGestures: latest.current.embedded === true,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')
    // na desktopu kompas a náklon (tažením kompasu se mapa natáčí i naklání)
    if (!compact()) map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true, showZoom: true }), 'top-right')

    let labelKey = ''
    let deliveredKey = ''
    let villageDone = false
    let lastDone = 0
    let lastDoneKey = ''
    const onFrame = (s: FlightState) => {
      // popisky vesničky a dílny drží krok s odsunutými 3D ikonami: na mobilu dílna nad ikonou a vesnička pod ní
      // (vedle sebe by se na úzké obrazovce překrývaly), jinak vedle
      const shift = Math.round(layer?.placeShiftPx ?? 0), size = Math.round(layer?.placeSizePx ?? 0)
      const below = compact()
      const belowPx = Math.round(layer?.placeBelowPx ?? 0)
      const vSize = Math.round(layer?.villageSizePx ?? 0), vBelowPx = Math.round(layer?.villageBelowPx ?? 0)
      const lk = `${shift}:${size}:${belowPx}:${vSize}:${vBelowPx}:${below}:${layer?.placeDir ?? 1}`
      if (lk !== labelKey) {
        labelKey = lk
        // popisky jdou ven: vesnička na svou stranu, dílna na druhou (podle pořadí na obrazovce)
        const flip = (layer?.placeDir ?? 1) < 0
        const elvesAnchor = below ? 'top' : flip ? 'left' : 'right'
        const shopAnchor = below ? 'bottom' : flip ? 'right' : 'left'
        if (elvesMarker.getElement().dataset.anchor !== elvesAnchor) {
          elvesMarker.remove()
          shopMarker.remove()
          elvesMarker = makeMarker(elves, elvesAnchor, VILLAGE)
          shopMarker = makeMarker(shop, shopAnchor, WORKSHOP)
        }
        const out = below ? 0 : (size / 2 + 6) * (flip ? -1 : 1)
        const vOut = below ? 0 : (vSize / 2 + 6) * (flip ? -1 : 1)
        elvesMarker.setOffset([-shift - vOut, below ? vBelowPx : 0])
        shopMarker.setOffset([shift + out, below ? -belowPx : 0])
        // model zaplnil pohled: popisek vedle by byl mimo obrazovku, na model se dá kliknout přímo
        elves.style.visibility = vSize > LABEL_MAX_PX ? 'hidden' : ''
        shop.style.visibility = size > LABEL_MAX_PX ? 'hidden' : ''
      }
      if (scrub) {
        const next = skyAt(s.departed)
        if (next !== skyRef.current) {
          skyRef.current = next
          setScrubSky(next)
        }
      }
      const passes = planRef.current.passes
      const key = `${planRef.current.route.version}:${s.deliveredCount}`
      if (key !== deliveredKey && readyRef.current) {
        deliveredKey = key
        const ids = passes.slice(0, s.deliveredCount).map((p) => p.id)
        applyDelivered(map, ids)
        const done = ids.includes(VILLAGE_ID)
        if (done !== villageDone) {
          villageDone = done
          villageDoneRef.current = done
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
        // jen při změně: setData vyvolá nový snímek, takže by glóbus jinak kreslil pořád dokola
        const doneKey = !s.departed || s.f <= 0 ? 'none' : s.f >= 1 ? `end:${planRef.current.route.version}` : `${s.f}`
        if (doneKey !== lastDoneKey) {
          lastDoneKey = doneKey
          ;(map.getSource('route-done') as GeoJSONSource | undefined)?.setData(routeGeoJSON(s.f >= 1 ? lineRef.current : done))
        }
        if (scrub) setScrubPct(Math.round(s.f * 100))
        const p = latest.current
        if (p.onTrack) {
          const clock = readClock(p.phase, p.departureAt, p.clockOffsetMs ?? 0, scrub, p.tripMs)
          const passes = planRef.current.passes
          const n = s.deliveredCount
          const done = s.departed && s.f >= 1
          const next = s.departed && !done ? (passes[n] ?? null) : null
          p.onTrack({
            departed: s.departed,
            done,
            delivered: n,
            total: passes.length,
            km: s.f * planRef.current.totalKm,
            last: n > 0 ? passes[n - 1] : null,
            next,
            nextInMs: next ? Math.max(0, (next.f * SANTA_TRIP_MS - clock.simMs) / clock.speed) : null,
          })
        }
      }
    }

    const inputs = (): SleighInputs => {
      const p = latest.current
      return {
        plan: planRef.current,
        clock: () => readClock(p.phase, p.departureAt, p.clockOffsetMs ?? 0, scrub, p.tripMs),
        highlightStopId: p.highlightStopId ?? null,
        mode: modeRef.current,
        seated: followRef.current?.seated ?? false,
        reducedMotion,
        compact: compact(),
        sky: skyRef.current,
        paused: insideRef.current != null,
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
      const sk = skyRef.current
      const S = SKY[sk]
      addRelief(map, sk)
      addStopImages(map)
      const p = latest.current
      lineRef.current = densifyRoute(planRef.current.route.stops, 50)
      map.addSource('route', { type: 'geojson', data: routeGeoJSON(lineRef.current) })
      map.addSource('route-done', { type: 'geojson', data: routeGeoJSON([]) })
      map.addSource('stops', { type: 'geojson', data: stopsGeoJSON(planRef.current.route, namesRef.current) })
      loadNamesRef.current()
      addCityLights(map, sk, map.getStyle().layers?.find((l) => l.type === 'symbol')?.id)
      const lineLayout = { 'line-cap': 'round', 'line-join': 'round' } as const
      map.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: lineLayout, paint: { 'line-color': S.route.glow, 'line-width': 7, 'line-opacity': S.route.glowOpacity, 'line-blur': 5 } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: lineLayout, paint: { 'line-color': S.route.line, 'line-width': S.route.width, 'line-opacity': S.route.opacity } })
      map.addLayer({ id: 'route-done', type: 'line', source: 'route-done', layout: lineLayout, paint: { 'line-color': S.route.done, 'line-width': 2.6, 'line-opacity': 1 } })
      map.addLayer({
        id: 'stops-halo',
        type: 'circle',
        source: 'stops',
        paint: { 'circle-color': S.stop.halo, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 5, 5, 11], 'circle-opacity': S.stop.haloOpacity, 'circle-blur': 1 },
      })
      // jména míst leží na mapě jako na papírové mapě a s mapou se natáčejí
      map.addLayer({
        id: 'stop-labels',
        type: 'symbol',
        source: 'stops',
        filter: ['!=', ['get', 'name'], ''],
        minzoom: 1.6,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1.6, 10, 3, 13, 5, 18, 8, 24, 12, 30],
          'text-letter-spacing': 0.03,
          'text-pitch-alignment': 'map',
          'text-rotation-alignment': 'map',
          'text-anchor': 'top',
          'text-offset': [0, 0.5],
          'text-max-width': 9,
          'text-padding': 4,
        },
        paint: { 'text-color': S.label.color, 'text-halo-color': S.label.halo, 'text-halo-width': 1.6, 'text-halo-blur': 0.6 },
      })
      const treeLayout = (gift: boolean) =>
        ({
          'icon-image': treeImage(p.highlightStopId, gift) as never,
          'icon-size': treeSize(p.highlightStopId) as never,
          'icon-anchor': 'bottom',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['case', isMine(p.highlightStopId), 1, 0] as never,
        }) as const
      map.addLayer({
        id: 'stops-flash',
        type: 'circle',
        source: 'stops',
        filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-color': SKY.day.stop.mine, 'circle-radius': 0, 'circle-opacity': 0, 'circle-stroke-color': SKY.day.stop.mine, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0, 'circle-pitch-alignment': 'map' },
      })
      map.addLayer({ id: 'stops', type: 'symbol', source: 'stops', layout: treeLayout(false) })
      map.addLayer({ id: 'stops-delivered', type: 'symbol', source: 'stops', filter: ['in', ['get', 'id'], ['literal', []]], layout: treeLayout(true) })
      applySky(map, sk, null)
      appliedSkyRef.current = sk
      readyRef.current = true
      void layerReady.then(() => {
        if (!alive || !layer) return
        if (!map.getLayer(layer.id)) map.addLayer(layer)
        // jako u trackerů Santy: během letu se stránka otevře rovnou za saněmi
        const s = layer.sample()
        if (latest.current.autoFollow && s.departed && s.f > 0 && s.f < 1 && modeRef.current === 'free') followRef.current?.set('follow')
      })
    })

    loadNamesRef.current = () => {
      const missing = tripStops(planRef.current.route)
        .filter(([id]) => !namesRef.current.has(id))
        .map(([id, lat, lon]) => ({ id, lat, lon }))
      if (!missing.length) return
      void stopNames(missing).then((got) => {
        if (!alive || !got.size) return
        for (const [id, n] of got) namesRef.current.set(id, n)
        ;(map.getSource('stops') as GeoJSONSource | undefined)?.setData(stopsGeoJSON(planRef.current.route, namesRef.current))
      })
    }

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

    const snow = startSnow(map.getCanvasContainer(), { color: SKY[skyRef.current].snow })
    snow.color(SKY[skyRef.current].snow, SKY[skyRef.current].snowDensity)
    snowRef.current = snow

    // klik na zastávku: jméno místa a jestli už tam dárek je, nebo kdy Santa přiletí
    const popup = new mapboxgl.Popup({ closeButton: false, offset: 12, className: 'globe-popup', maxWidth: '260px' })
    const stopCard = (e: mapboxgl.MapMouseEvent & { features?: mapboxgl.GeoJSONFeature[] }) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      const plan = planRef.current
      const i = plan.passes.findIndex((x) => x.id === id)
      if (i < 0) return
      const pass = plan.passes[i]
      const p = latest.current
      const clock = readClock(p.phase, p.departureAt, p.clockOffsetMs ?? 0, scrub, p.tripMs)
      const delivered = i < (layer?.state?.deliveredCount ?? 0)
      const status = delivered
        ? t.giftDeliveredHere
        : clock.departed
          ? t.stopArrivesIn(countdown((pass.f * SANTA_TRIP_MS - clock.simMs) / clock.speed + DROP_MS))
          : t.stopArrivesAt(localTime(Date.parse(p.departureAt) + pass.f * SANTA_TRIP_MS))
      const el = document.createElement('div')
      el.className = 'globe-pop'
      el.innerHTML = `<strong></strong><span></span>`
      const [nameEl, statusEl] = el.children as unknown as [HTMLElement, HTMLElement]
      nameEl.textContent = '…'
      statusEl.textContent = status
      if (delivered) el.classList.add('is-delivered')
      popup.setLngLat([pass.lon, pass.lat]).setDOMContent(el).addTo(map)
      void placeName(pass.lat, pass.lon).then((name) => {
        nameEl.textContent = name
      })
    }
    for (const id of ['stops', 'stops-delivered']) {
      map.on('click', id, stopCard)
      map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''))
    }

    // tvoje zastávka (stránka doručení): popisek vedle červené tečky
    const mineEl = document.createElement('div')
    mineEl.className = 'globe-mine'
    mineEl.innerHTML = `<span class="globe-elves-label">${t.yourStop}</span>`
    const mine = new mapboxgl.Marker({ element: mineEl, anchor: 'left', offset: [30, 0] })
    mineRef.current = mine

    // Elfí vesnička na pólu (sirotci bez pozvánky, dostane poslední dárek) a Santova dílna vedle ní.
    // Ikony kreslí 3D vrstva (sleigh/places.ts); tady jsou jen popisky: vesnička vlevo, dílna vpravo.
    const elves = document.createElement('button')
    elves.type = 'button'
    elves.className = 'globe-elves globe-place is-left'
    elves.innerHTML = `<span class="globe-elves-label"><span class="globe-place-name"></span>${ENTER_ICON}</span>`
    elvesLabelRef.current = elves.querySelector('.globe-place-name')
    elves.title = t.villageEnter
    elves.setAttribute('aria-label', t.villageEnter)
    elves.addEventListener('click', (e) => {
      e.stopPropagation()
      enterRef.current('village')
    })
    const makeMarker = (el: HTMLElement, anchor: 'top' | 'bottom' | 'left' | 'right', at: LngLat) => {
      el.dataset.anchor = anchor
      return new mapboxgl.Marker({ element: el, anchor }).setLngLat(at).addTo(map)
    }
    let elvesMarker = makeMarker(elves, compact() ? 'top' : 'right', VILLAGE)

    const shop = document.createElement('button')
    shop.type = 'button'
    shop.className = 'globe-elves globe-place globe-workshop'
    shop.innerHTML = `<span class="globe-elves-label"><span class="globe-place-name">${t.workshop}</span>${ENTER_ICON}</span>`
    shop.setAttribute('aria-label', t.workshopEnter)
    shop.title = t.workshopEnter
    shop.addEventListener('click', (e) => {
      e.stopPropagation()
      enterRef.current('workshop')
    })
    let shopMarker = makeMarker(shop, compact() ? 'bottom' : 'left', WORKSHOP)

    // Přiblížením se glóbus sám nakloní do 3D a natočí k severu: dílna a vesnička mají vchody k jihu,
    // takže jsou vidět zepředu. Kdo si náklon nastaví sám (pravé tažení), tomu ho necháme až do oddálení.
    let ownTilt = false
    map.on('pitchstart', (e) => {
      if (e.originalEvent) ownTilt = true
    })
    // Náklon jde s přiblížením plynule, už během gesta. setPitch by gesto přerušil (ruší běžící pohyb kamery),
    // proto se náklon zapisuje rovnou do kamery mapy; po malých krocích, ať pohled nikdy neskočí.
    map.on('zoom', (e) => {
      if (!e.originalEvent || modeRef.current !== 'free') return
      const z = map.getZoom()
      if (z <= TILT_FROM) ownTilt = false
      if (ownTilt) return
      const pitch = map.getPitch()
      const step = Math.max(-4, Math.min(4, tiltFor(z, latest.current.embedded === true) - pitch))
      if (Math.abs(step) < 0.05) return
      map.transform.pitch = pitch + step
      map.fire('pitch')
    })
    map.on('zoomend', (e) => {
      if (!e.originalEvent || modeRef.current !== 'free') return
      const z = map.getZoom()
      if (ownTilt) return
      const pitch = tiltFor(z, latest.current.embedded === true)
      const b = map.getBearing()
      const bearing = Math.abs(b) < 35 ? 0 : b
      if (Math.abs(map.getPitch() - pitch) < 1 && bearing === b) return
      map.easeTo({ pitch, bearing, duration: reducedMotion ? 0 : 650, essential: true })
    })

    // hluboké přiblížení k dílně nebo vesničce (model zaplní obrazovku) = vstup dovnitř
    map.on('zoomend', (e) => {
      if (!e.originalEvent || map.getZoom() < ENTER_ZOOM || modeRef.current !== 'free') return
      const c = map.getContainer()
      const cx = c.clientWidth / 2, cy = c.clientHeight / 2
      const near = ([['workshop', WORKSHOP], ['village', VILLAGE]] as const)
        .map(([place, at]) => {
          const p = map.project(at)
          return { place, d: Math.hypot(p.x - cx, p.y - cy) }
        })
        .sort((a, b) => a.d - b.d)[0]
      if (near.d < 0.4 * Math.min(c.clientWidth, c.clientHeight)) enterRef.current(near.place)
    })

    // klik přímo na 3D dílnu nebo vesničku (ne jen na popisek)
    const placeAt = (pt: { x: number; y: number }): Inside | null => {
      if (modeRef.current === 'ride' || !layer) return null
      for (const place of ['village', 'workshop'] as const) {
        const h = layer.placeHit[place]
        if (h && Math.hypot(pt.x - h.x, pt.y - h.y) < h.r) return place
      }
      return null
    }
    map.on('click', (e) => {
      const place = placeAt(e.point)
      if (place) enterRef.current(place)
    })
    let hoverPlace = false
    map.on('mousemove', (e) => {
      const over = placeAt(e.point) != null
      if (over === hoverPlace) return
      hoverPlace = over
      map.getCanvas().style.cursor = over ? 'pointer' : ''
    })

    // první skutečné ovládání mapy schová nápovědu a už ji neukáže
    let hintDone = !navHintWanted()
    const used = () => {
      if (hintDone) return
      hintDone = true
      setNavHint(false)
      try {
        localStorage.setItem(NAV_HINT_KEY, '1')
      } catch {
        /* soukromé okno */
      }
    }
    const onUserGesture = (e: { originalEvent?: Event }) => {
      if (e.originalEvent && modeRef.current === 'free') used()
    }
    map.on('dragstart', onUserGesture)
    map.on('rotatestart', onUserGesture)
    map.on('pitchstart', onUserGesture)
    map.on('zoomstart', onUserGesture)
    const stopDesktopNav = installDesktopNav(map, { free: () => modeRef.current === 'free', onUse: used })

    followRef.current = new CameraFollow(map, {
      state: () => layer?.sample() ?? null,
      compact,
      reducedMotion,
      onChange: setMode,
    })
    if (import.meta.env.DEV) Object.assign(window, { __follow: followRef.current })

    return () => {
      readyRef.current = false
      stopDesktopNav()
      followRef.current?.destroy()
      followRef.current = null
      snow.stop()
      snowRef.current = null
      mineRef.current = null
      delete document.documentElement.dataset.sky
      for (const k of Object.keys(SKY.day.ui)) document.documentElement.style.removeProperty(k)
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
    lineRef.current = densifyRoute(plan.route.stops, 50)
    ;(map.getSource('route') as GeoJSONSource | undefined)?.setData(routeGeoJSON(lineRef.current))
    drawPolarRef.current()
    ;(map.getSource('stops') as GeoJSONSource | undefined)?.setData(stopsGeoJSON(plan.route, namesRef.current))
    loadNamesRef.current()
  }, [plan])

  // den ↔ noc: jedna výměna sady barev (mapa, 3D vrstva, sníh, panely)
  useLayoutEffect(() => {
    skyRef.current = sky
    applyUiVars(sky)
    snowRef.current?.color(SKY[sky].snow, SKY[sky].snowDensity)
    const map = mapRef.current
    if (!map || !readyRef.current || appliedSkyRef.current === sky) return
    applySky(map, sky, appliedSkyRef.current)
    appliedSkyRef.current = sky
  }, [sky])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    for (const [id, gift] of [['stops', false], ['stops-delivered', true]] as const) {
      map.setLayoutProperty(id, 'icon-image', treeImage(highlightStopId, gift) as never)
      map.setLayoutProperty(id, 'icon-size', treeSize(highlightStopId) as never)
    }
  }, [highlightStopId])

  useEffect(() => {
    const map = mapRef.current, mine = mineRef.current
    if (!map || !mine) return
    const stop = route.stops.find(([id]) => id === highlightStopId)
    if (stop) mine.setLngLat([stop[2], stop[1]]).addTo(map)
    else mine.remove()
  }, [highlightStopId, route])

  // průlet z glóbu do dílny nebo vesničky a zpět
  const enterPlace = useCallback(
    (place: Inside) => {
      const map = mapRef.current
      if (!map || inside) return
      followRef.current?.set('free')
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      map.flyTo({ center: place === 'workshop' ? WORKSHOP : VILLAGE, zoom: ENTER_ZOOM + 2, pitch: 62, bearing: -20, duration: reduced ? 0 : 2600, essential: true })
      setVillageDelivered(villageDoneRef.current)
      window.setTimeout(() => setInside(place), reduced ? 0 : 1500)
    },
    [inside],
  )
  useLayoutEffect(() => {
    enterRef.current = enterPlace
  })
  const exitPlace = useCallback(() => {
    setInside(null)
    const map = mapRef.current
    if (!map) return
    const v = fitView(initialView(map.getContainer().clientWidth, latest.current.focus, !latest.current.embedded), map.getContainer(), latest.current.fit)
    map.flyTo({ ...v, pitch: tiltFor(v.zoom, latest.current.embedded === true), bearing: 0, duration: 2400, essential: true })
  }, [])
  const flakeSegs = useMemo<Seg[] | null>(() => props.elvesFlake?.branches.flatMap((b) => b.segs) ?? null, [props.elvesFlake])

  // bliknutí nové zastávky (živá událost): červený kruh se dvakrát rozplyne do 18 px
  useEffect(() => {
    const map = mapRef.current
    if (!map || !flashStopId) return
    let raf = 0
    const begin = performance.now()
    const run = () => {
      raf = requestAnimationFrame(run)
      if (!readyRef.current || !map.getLayer('stops-flash')) return
      const tt = (performance.now() - begin) / 1600
      if (tt >= 2) {
        cancelAnimationFrame(raf)
        map.setPaintProperty('stops-flash', 'circle-opacity', 0)
        map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 0)
        return
      }
      const k = tt % 1
      map.setFilter('stops-flash', ['==', ['get', 'id'], flashStopId])
      map.setPaintProperty('stops-flash', 'circle-radius', 3 + k * 18)
      map.setPaintProperty('stops-flash', 'circle-opacity', 0.25 * (1 - k))
      map.setPaintProperty('stops-flash', 'circle-stroke-opacity', 0.9 * (1 - k))
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [flashStopId, flashKey])

  useEffect(() => {
    const label = elvesLabelRef.current
    if (label) label.textContent = elvesBranches == null ? t.elvesVillage : `${t.elvesVillage} · ${t.branches(elvesBranches)}`
  }, [elvesBranches])

  if (!TOKEN) {
    return (
      <div className={`globe globe-placeholder ${className ?? ''}`}>
        <div className="globe-placeholder-orb" />
        <p className="muted">{t.globeNoToken}</p>
      </div>
    )
  }
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const toggle = (m: FollowMode) => followRef.current?.set(mode === m ? 'free' : m)
  return (
    <div className={`globe ${className ?? ''}`} data-sky={sky}>
      <div ref={box} className="globe-map" />
      {inside === 'workshop' && (
        <Suspense fallback={null}>
          <Workshop flakeSegs={flakeSegs} santaAway={sky === 'night'} sky={sky} onExit={exitPlace} />
        </Suspense>
      )}
      {inside === 'village' && (
        <Suspense fallback={null}>
          <Village flakeSegs={flakeSegs} delivered={villageDelivered} sky={sky} onExit={exitPlace} onFlake={onElvesClick} />
        </Suspense>
      )}
      <div className="globe-controls" role="group" aria-label={t.cameraControls} hidden={!!inside}>
        <button type="button" className="globe-btn globe-btn--primary" aria-pressed={mode === 'follow'} onClick={() => toggle('follow')}>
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
      {mode === 'free' && navHint && !inside && !props.embedded && (
        <p className="globe-hint globe-hint--nav" role="note">
          {t.navHint}
        </p>
      )}
      {mode !== 'free' && !inside && (
        <p className="globe-hint" role="status">
          {mode === 'ride' ? (touch ? t.rideHintTouch : t.rideHint) : touch ? t.followHintTouch : t.followHint}
        </p>
      )}
      {scrubPct != null && <div className="globe-demo">{t.demoScrub(scrubPct)}</div>}
    </div>
  )
}
