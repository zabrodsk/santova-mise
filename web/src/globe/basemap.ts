// Přebarvení stylu dark-v11 za běhu podle denní nebo noční sady (theme.ts) a ikony zastávek (vánoční stromky).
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
  setPaint(map, 'stop-labels', { 'text-color': set.label.color, 'text-halo-color': set.label.halo }, duration)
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

/**
 * Zastávka jako vánoční stromek (stojí na místě, kotva dole); po doručení pod ním leží dárek.
 * Bílý obrys a stín, aby se stromek četl na světlé i tmavé mapě. Kresleno 2×, zobrazeno v poloviční velikosti.
 */
function treeImage(gift: boolean, mine: boolean): ImageData {
  const W = 72, H = 100
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const cx = W / 2
  // tři patra větví od špičky dolů: [horní y, dolní y, poloviční šířka dole]
  const tiers: [number, number, number][] = [[16, 42, 15], [30, 60, 21], [44, 80, 27]]
  const tierPath = ([top, bottom, half]: [number, number, number]) => {
    g.beginPath()
    g.moveTo(cx, top)
    g.quadraticCurveTo(cx + half * 0.55, (top + bottom) / 2, cx + half, bottom - 2)
    g.quadraticCurveTo(cx, bottom + 4, cx - half, bottom - 2)
    g.quadraticCurveTo(cx - half * 0.55, (top + bottom) / 2, cx, top)
    g.closePath()
  }
  g.save()
  g.shadowColor = 'rgba(10, 12, 16, 0.45)'
  g.shadowBlur = 6
  g.shadowOffsetY = 2
  // obrys: všechna patra a kmen tlustou bílou čarou
  g.strokeStyle = '#FFFFFF'
  g.lineWidth = 6
  g.lineJoin = 'round'
  for (const t of tiers) {
    tierPath(t)
    g.stroke()
  }
  g.fillStyle = '#FFFFFF'
  g.fillRect(cx - 7, 76, 14, 16)
  g.restore()
  g.fillStyle = '#5A3A26'
  g.fillRect(cx - 4, 78, 8, 12)
  for (const [i, t] of tiers.entries()) {
    tierPath(t)
    const grad = g.createLinearGradient(cx - t[2], 0, cx + t[2], 0)
    grad.addColorStop(0, mine ? '#2F7A57' : '#2A6A4D')
    grad.addColorStop(1, mine ? '#1E5640' : '#1B4A37')
    g.fillStyle = grad
    g.fill()
    // sníh na spodním okraji patra
    g.save()
    tierPath(t)
    g.clip()
    g.fillStyle = 'rgba(255,255,255,0.92)'
    g.beginPath()
    g.ellipse(cx, t[1] + 1, t[2] * 1.05, 4.2 + i * 0.6, 0, Math.PI, 0)
    g.fill()
    g.restore()
  }
  // ozdoby
  const baubles: [number, number, string][] = [[cx - 6, 38, '#BD1834'], [cx + 8, 54, '#F3D27A'], [cx - 11, 70, '#BD1834'], [cx + 13, 74, '#FFFFFF'], [cx + 2, 64, '#BD1834']]
  for (const [x, y, col] of baubles) {
    g.fillStyle = col
    g.beginPath()
    g.arc(x, y, 2.6, 0, Math.PI * 2)
    g.fill()
  }
  // hvězda na špičce
  const star = (x: number, y: number, r: number) => {
    g.beginPath()
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5
      const rr = k % 2 ? r * 0.45 : r
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    g.closePath()
  }
  g.save()
  g.shadowColor = mine ? 'rgba(232, 69, 95, 0.9)' : 'rgba(255, 214, 120, 0.9)'
  g.shadowBlur = 8
  star(cx, 12, 9)
  g.fillStyle = mine ? '#E8455F' : '#F6CF63'
  g.fill()
  g.restore()
  star(cx, 12, 9)
  g.strokeStyle = '#FFFFFF'
  g.lineWidth = 1.5
  g.stroke()
  // Dárek pod stromkem: krabice se stuhou a mašlí, s bílým lemem, ať je čitelná na mapě.
  const present = (bx: number, bw: number, bh: number, body: string, ribbon: string) => {
    const by = H - bh - 3
    g.save()
    g.shadowColor = 'rgba(10, 12, 16, 0.45)'
    g.shadowBlur = 5
    g.shadowOffsetY = 1
    g.fillStyle = '#FFFFFF'
    g.beginPath()
    g.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5)
    g.fill()
    g.restore()
    g.fillStyle = body
    g.beginPath()
    g.roundRect(bx, by, bw, bh, 3)
    g.fill()
    g.fillStyle = ribbon
    g.fillRect(bx + bw / 2 - 2.5, by, 5, bh)
    g.fillRect(bx, by + bh / 2 - 2.5, bw, 5)
    g.beginPath()
    g.ellipse(bx + bw / 2 - 5, by - 2, 5, 3.4, -0.5, 0, Math.PI * 2)
    g.ellipse(bx + bw / 2 + 5, by - 2, 5, 3.4, 0.5, 0, Math.PI * 2)
    g.fill()
  }
  // Pod každým stromkem leží dárek; kam už Santa doručil, přibyl vedle něj druhý (červený).
  if (gift) present(cx - 30, 24, 18, '#BD1834', '#F7F5F0')
  present(cx - 6, 32, 22, '#F7F5F0', '#BD1834')
  return g.getImageData(0, 0, W, H)
}

/** Ikony zastávek: stromek s dárkem, po doručení se dvěma dárky; „mine“ = tvoje zastávka (červená hvězda). */
export function addStopImages(map: MapboxMap) {
  for (const gift of [false, true]) {
    for (const mine of [false, true]) {
      const id = `stop-tree${gift ? '-gift' : ''}${mine ? '-mine' : ''}`
      if (!map.hasImage(id)) map.addImage(id, treeImage(gift, mine), { pixelRatio: 2 })
    }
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
