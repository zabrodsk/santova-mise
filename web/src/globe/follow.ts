// Kamera, která sleduje Santu („Sledovat Santu“) nebo letí za saněmi („Na palubě“).
// Každý snímek jemně dotahuje střed, zoom, náklon a směr. Jakýkoli zásah uživatele sledování ukončí.
import type { Map as MapboxMap } from 'mapbox-gl'
import type { FlightState } from './flight'
import type { LngLat } from './geo'

export type FollowMode = 'free' | 'follow' | 'ride'

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const wrap180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180

/** Bod ve vzdálenosti km od [lon, lat] ve směru kurzu. */
function destination([lon, lat]: LngLat, headingDeg: number, km: number): LngLat {
  const δ = km / 6371, θ = rad(headingDeg), φ1 = rad(lat), λ1 = rad(lon)
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return [((deg(λ2) + 540) % 360) - 180, deg(φ2)]
}

export interface FollowOptions {
  state: () => FlightState | null
  /** pixely obrazovky na km v místě saní */
  pxPerKm: () => number
  compact: () => boolean
  reducedMotion: boolean
  onChange: (mode: FollowMode) => void
}

export class CameraFollow {
  mode: FollowMode = 'free'
  private raf = 0
  private last = 0
  private started = 0

  private map: MapboxMap
  private opts: FollowOptions

  constructor(map: MapboxMap, opts: FollowOptions) {
    this.map = map
    this.opts = opts
    map.on('movestart', this.onUserMove)
  }

  private onUserMove = (e: { originalEvent?: unknown }) => {
    if (this.mode !== 'free' && e.originalEvent) this.set('free')
  }

  set(mode: FollowMode) {
    if (mode === this.mode) return
    this.mode = mode
    cancelAnimationFrame(this.raf)
    if (mode !== 'free') {
      this.map.stop()
      this.started = this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
    this.opts.onChange(mode)
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const s = this.opts.state()
    if (!s) return
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const ride = this.mode === 'ride'
    const compact = this.opts.compact()
    const warm = Math.min(1, (now - this.started) / 2200)
    const τc = this.opts.reducedMotion ? 0.001 : 0.9 - 0.62 * warm
    const τv = this.opts.reducedMotion ? 0.001 : 0.8 - 0.4 * warm
    const kc = 1 - Math.exp(-dt / τc)
    const kv = 1 - Math.exp(-dt / τv)

    const map = this.map
    const zoom = map.getZoom(), pitch = map.getPitch(), bearing = map.getBearing()
    const tZoom = ride ? (compact ? 4.25 : 4.5) : compact ? 3.3 : 3.7
    const tPitch = ride ? 72 : 38
    const tBearing = ride ? s.heading : bearing
    // na palubě: střed kus před saněmi, aby saně byly v dolní třetině a vidět byla cesta
    const ahead = ride ? (map.getContainer().clientHeight * 0.16) / Math.max(1e-6, this.opts.pxPerKm()) : 0
    const target = ahead > 0 ? destination(s.pos, s.heading, ahead) : s.pos
    const c = map.getCenter()
    const lng = c.lng + wrap180(target[0] - c.lng) * kc
    const lat = c.lat + (target[1] - c.lat) * kc
    map.jumpTo(
      {
        center: [lng, lat],
        zoom: zoom + (tZoom - zoom) * kv,
        pitch: pitch + (tPitch - pitch) * kv,
        bearing: bearing + wrap180(tBearing - bearing) * kv,
      },
      { santaFollow: true },
    )
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.map.off('movestart', this.onUserMove)
  }
}
