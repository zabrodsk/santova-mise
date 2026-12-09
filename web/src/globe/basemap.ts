// Přebarvení stylu dark-v11 za běhu směrem k paletě mise a ikony doručených vloček.
import type { Map as MapboxMap } from 'mapbox-gl'
import { BASEMAP, FOG, PALETTE } from './theme'

export function restyleBasemap(map: MapboxMap) {
  map.setFog({ ...FOG })
  for (const [id, paint] of Object.entries(BASEMAP)) {
    if (!map.getLayer(id)) continue
    for (const [prop, value] of Object.entries(paint)) {
      try {
        map.setPaintProperty(id, prop as never, value as never)
      } catch {
        /* vlastnost u této vrstvy neexistuje, přeskočit */
      }
    }
  }
}

/** Šesticípá vločka se září jako obrázek pro symbol vrstvu (doručená zastávka). */
function flakeImage(color: string, size: number): ImageData {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const m = size / 2
  const glow = g.createRadialGradient(m, m, 0, m, m, m)
  glow.addColorStop(0, color + 'aa')
  glow.addColorStop(0.45, color + '33')
  glow.addColorStop(1, color + '00')
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)
  g.strokeStyle = color
  g.lineCap = 'round'
  g.lineWidth = size * 0.05
  const arm = size * 0.3
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3
    const cx = Math.cos(a), sy = Math.sin(a)
    g.beginPath()
    g.moveTo(m, m)
    g.lineTo(m + cx * arm, m + sy * arm)
    for (const s of [1, -1]) {
      const bx = m + cx * arm * 0.55, by = m + sy * arm * 0.55
      const ba = a + s * 0.75
      g.moveTo(bx, by)
      g.lineTo(bx + Math.cos(ba) * arm * 0.35, by + Math.sin(ba) * arm * 0.35)
    }
    g.stroke()
  }
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(m, m, size * 0.045, 0, Math.PI * 2)
  g.fill()
  return g.getImageData(0, 0, size, size)
}

export function addFlakeImages(map: MapboxMap) {
  if (!map.hasImage('flake-ice')) map.addImage('flake-ice', flakeImage(PALETTE.text, 64), { pixelRatio: 2 })
  if (!map.hasImage('flake-gold')) map.addImage('flake-gold', flakeImage(PALETTE.gold, 64), { pixelRatio: 2 })
}
