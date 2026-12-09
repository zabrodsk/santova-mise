// Přebarvení stylu dark-v11 za běhu podle denní nebo noční sady (theme.ts) a ikony doručených vloček.
import type { Map as MapboxMap } from 'mapbox-gl'
import { SKY, type Sky } from './theme'

const FADE_MS = 1800

/** Reliéf (hillshade) pro porcelánový vzhled; vloží se pod hranice a popisky. */
export function addRelief(map: MapboxMap, sky: Sky) {
  if (map.getSource('relief')) return
  map.addSource('relief', { type: 'raster-dem', url: 'mapbox://mapbox.mapbox-terrain-dem-v1', tileSize: 512, maxzoom: 9 })
  const before = map.getStyle().layers?.find((l) => l.id.startsWith('admin') || l.type === 'symbol')?.id
  map.addLayer({ id: 'relief', type: 'hillshade', source: 'relief', paint: { ...(SKY[sky].hillshade as object) } }, before)
}

function setPaint(map: MapboxMap, id: string, paint: Record<string, unknown>, duration: number) {
  if (!map.getLayer(id)) return
  for (const [prop, value] of Object.entries(paint)) {
    try {
      map.setPaintProperty(id, `${prop}-transition` as never, { duration, delay: 0 } as never)
    } catch {
      /* vlastnost nemá přechod */
    }
    try {
      map.setPaintProperty(id, prop as never, value as never)
    } catch {
      /* vlastnost u této vrstvy neexistuje */
    }
  }
}

function lerpColor(a: string, b: string, k: number): string {
  const p = (c: string) => {
    const m = c.match(/^#([0-9a-f]{6})$/i)
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [0, 0, 0]
  }
  const [x, y] = [p(a), p(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`
}

let fogRaf = 0

/** Přepne glóbus na den nebo noc. S animací se barvy prolnou zhruba za dvě sekundy. */
export function applySky(map: MapboxMap, sky: Sky, from: Sky | null) {
  const set = SKY[sky]
  const duration = from && from !== sky ? FADE_MS : 0
  for (const [id, paint] of Object.entries(set.basemap)) setPaint(map, id, paint, duration)
  setPaint(map, 'relief', set.hillshade, duration)
  setPaint(map, 'route-glow', { 'line-color': set.route.glow, 'line-opacity': set.route.glowOpacity }, duration)
  setPaint(map, 'route', { 'line-color': set.route.line, 'line-width': set.route.width, 'line-opacity': set.route.opacity }, duration)
  setPaint(map, 'route-done', { 'line-color': set.route.done }, duration)
  setPaint(map, 'stops-halo', { 'circle-color': set.stop.halo, 'circle-opacity': set.stop.haloOpacity }, duration)
  setPaint(map, 'stops', { 'circle-stroke-color': set.stop.stroke }, duration)
  setPaint(map, 'city-lights', { 'circle-opacity': set.cityLights }, duration)

  cancelAnimationFrame(fogRaf)
  if (!duration) {
    map.setFog({ ...set.fog })
    return
  }
  const a = SKY[from!].fog, b = set.fog
  const t0 = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / duration)
    const e = k * k * (3 - 2 * k)
    map.setFog({
      color: lerpColor(a.color, b.color, e),
      'high-color': lerpColor(a['high-color'], b['high-color'], e),
      'space-color': lerpColor(a['space-color'], b['space-color'], e),
      'horizon-blend': a['horizon-blend'] + (b['horizon-blend'] - a['horizon-blend']) * e,
      'star-intensity': a['star-intensity'] + (b['star-intensity'] - a['star-intensity']) * e,
    })
    if (k < 1) fogRaf = requestAnimationFrame(step)
  }
  fogRaf = requestAnimationFrame(step)
}

/** Doručená zastávka podle map-stop-delivered.svg: bílý kotouč s červenou vločkou. */
function flakeImage(color: string, size: number): ImageData {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const m = size / 2
  g.fillStyle = '#FFFFFF'
  g.beginPath()
  g.arc(m, m, size * 0.47, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = color
  g.lineCap = 'round'
  g.lineWidth = size * 0.09
  const inner = size * 0.08, outer = size * 0.38
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 - Math.PI / 2
    g.beginPath()
    g.moveTo(m + Math.cos(a) * inner, m + Math.sin(a) * inner)
    g.lineTo(m + Math.cos(a) * outer, m + Math.sin(a) * outer)
    g.stroke()
  }
  return g.getImageData(0, 0, size, size)
}

export function addFlakeImages(map: MapboxMap) {
  for (const sky of ['day', 'night'] as const) {
    const id = `flake-${sky}`
    if (!map.hasImage(id)) map.addImage(id, flakeImage(SKY[sky].flake, 48), { pixelRatio: 2 })
  }
}

/** Teplá světla měst (jen v noci); bere body sídel ze zdroje stylu dark-v11. */
export function addCityLights(map: MapboxMap, sky: Sky, before?: string) {
  if (map.getLayer('city-lights') || !map.getSource('composite')) return
  map.addLayer(
    {
      id: 'city-lights',
      type: 'circle',
      source: 'composite',
      'source-layer': 'place_label',
      filter: ['==', ['get', 'class'], 'settlement'],
      paint: {
        'circle-color': '#FFF1D6',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 1.4, 3, 2.4, 5, 3.4],
        'circle-blur': 0.7,
        'circle-opacity': SKY[sky].cityLights,
        'circle-pitch-alignment': 'map',
      },
    },
    before,
  )
}
