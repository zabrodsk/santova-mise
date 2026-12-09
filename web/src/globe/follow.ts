// Kamera, která sleduje Santu („Sledovat Santu“) nebo sedí místo něj v saních („Na palubě“).
// Sledování: tažení posune mapu jako všude jinde a sledování ukončí; pravé tlačítko (dva prsty) obíhá kolem saní,
// kolečko/štípnutí mění vzdálenost, Esc nebo tlačítko sledování ukončí.
// Na palubě: kamera je volná kamera Mapboxu přímo v Santově sedadle, tažením se rozhlížíš.
import mapboxgl, { type Map as MapboxMap } from 'mapbox-gl'
import type { FlightState } from './flight'
import type { LngLat } from './geo'

export type FollowMode = 'free' | 'follow' | 'ride'

/** Let „Na palubě“: saně ve skutečné velikosti (model je v metrech) a skutečné výšce. */
export const RIDE = {
  /** výška letu nad mořem (m); mapa je bez terénu, takže nad zemí */
  altM: 420,
  /** oko přesně tam, kde má Santa hlavu (model.ts: hlava na x −0,59 m, y 1,36 m) */
  eyeBack: 0.59,
  /** oko nad počátkem modelu (m): hlava 1,36 m + 0,5 m, o které vrstva saně zvedá, + výš, ať je vidět přes soby */
  eyeUp: 2.55,
  /** pohled pod obzor (°), aby byli vidět sobi i krajina */
  dip: 13,
  /** přílet do sedadla (ms) */
  enterMs: 2600,
}
/** Nejbližší přiblížení pro uživatele; na palubě kamera potřebuje víc (oko 2 m nad zemí). */
export const MAX_ZOOM = 18
const RIDE_MAX_ZOOM = 22.5

const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const wrap180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)

/** Bod ve vzdálenosti km od [lon, lat] ve směru kurzu. */
function destination([lon, lat]: LngLat, headingDeg: number, km: number): LngLat {
  const δ = km / 6371, θ = rad(headingDeg), φ1 = rad(lat), λ1 = rad(lon)
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return [((deg(λ2) + 540) % 360) - 180, deg(φ2)]
}

export interface FollowOptions {
  state: () => FlightState | null
  compact: () => boolean
  reducedMotion: boolean
  onChange: (mode: FollowMode) => void
}

export class CameraFollow {
  mode: FollowMode = 'free'
  /** na palubě a kamera už doletěla do sedadla */
  get seated() {
    return this.mode === 'ride' && !this.enter && this.started > 0
  }
  private raf = 0
  private last = 0
  private started = 0
  /** sledování: úhly a zoom, které si uživatel natočil */
  private orbit = { bearing: 0, pitch: 45, zoom: 3.9 }
  /** na palubě: rozhlížení (°) a kdy se naposledy táhlo */
  private look = { yaw: 0, pitch: 0, lastDrag: 0 }
  private enter: { x: number; y: number; z: number; pitch: number; bearing: number } | null = null
  private drag: { id: number; x: number; y: number } | null = null

  private map: MapboxMap
  private opts: FollowOptions

  constructor(map: MapboxMap, opts: FollowOptions) {
    this.map = map
    this.opts = opts
    map.on('movestart', this.onUserMove)
    map.on('dragstart', this.onUserDrag)
    map.on('zoom', this.onUserZoom)
    map.on('rotate', this.onUserOrbit)
    map.on('pitch', this.onUserOrbit)
    const el = map.getCanvasContainer()
    el.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    window.addEventListener('keydown', this.onKey)
  }

  private onUserMove = (e: { originalEvent?: Event }) => {
    // posun mapy (jen ve volném režimu povolený) nebo klávesnice ukončí sledování
    if (this.mode === 'follow' && e.originalEvent && e.originalEvent.type === 'keydown') this.set('free')
  }

  /** Tažení mapy během sledování: mapa jede s prstem/myší a kamera se pustí Santy (gesto nepřerušit). */
  private onUserDrag = (e: { originalEvent?: Event }) => {
    if (this.mode === 'follow' && e.originalEvent) this.set('free', true)
  }

  private onUserZoom = (e: { originalEvent?: Event }) => {
    if (this.mode === 'follow' && e.originalEvent) this.orbit.zoom = this.map.getZoom()
  }

  /** Otáčení a náklon pravým tlačítkem / dvěma prsty: oběžná dráha kolem saní si nový úhel pamatuje. */
  private onUserOrbit = (e: { originalEvent?: Event }) => {
    if (this.mode !== 'follow' || !e.originalEvent) return
    this.orbit.bearing = this.map.getBearing()
    this.orbit.pitch = this.map.getPitch()
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.mode !== 'free') this.set('free')
  }

  private onDown = (e: PointerEvent) => {
    // vlastní tažení jen na palubě (rozhlížení); jinak řídí Mapbox
    if (this.mode !== 'ride' || (e.pointerType === 'mouse' && e.button !== 0)) return
    // druhý prst = štípnutí (zoom řeší Mapbox), otáčíme jen jedním
    if (this.drag) {
      this.drag = null
      return
    }
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }

  private onPointerMove = (e: PointerEvent) => {
    const d = this.drag
    if (!d || d.id !== e.pointerId || this.mode !== 'ride') return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    this.look.yaw = clamp(this.look.yaw - dx * 0.22, -150, 150)
    this.look.pitch = clamp(this.look.pitch + dy * 0.18, -30, 40)
    this.look.lastDrag = performance.now()
  }

  private onUp = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null
  }

  /**
   * Volně a ve sledování platí běžné ovládání Mapboxu (tažení ze sledování vystoupí, otáčení obíhá kolem saní).
   * Na palubě táhne kameru tahle třída.
   */
  private handlers(mode: FollowMode) {
    const m = this.map
    const ride = mode === 'ride'
    for (const h of [m.dragPan, m.dragRotate, m.touchPitch, m.scrollZoom, m.touchZoomRotate, m.doubleClickZoom]) {
      if (ride) h.disable()
      else h.enable()
    }
    for (const h of [m.boxZoom, m.keyboard]) {
      if (mode === 'free') h.enable()
      else h.disable()
    }
    if (!ride) m.touchZoomRotate.enableRotation()
  }

  /** @param keepGesture přepnutí vyvolalo právě probíhající tažení mapy, to musí pokračovat */
  set(mode: FollowMode, keepGesture = false) {
    if (mode === this.mode) return
    const prev = this.mode
    this.mode = mode
    cancelAnimationFrame(this.raf)
    this.drag = null
    const map = this.map
    if (!keepGesture) map.stop()
    this.handlers(mode)
    if (mode === 'ride') {
      map.setMaxZoom(RIDE_MAX_ZOOM)
      const fc = map.getFreeCameraOptions()
      const p = fc.position
      this.enter = p ? { x: p.x, y: p.y, z: p.z, pitch: map.getPitch(), bearing: map.getBearing() } : null
      this.look = { yaw: 0, pitch: 0, lastDrag: 0 }
    } else if (prev === 'ride') {
      map.setMaxZoom(MAX_ZOOM)
    }
    if (mode === 'follow') {
      const compact = this.opts.compact()
      this.orbit = { bearing: prev === 'ride' ? map.getBearing() : map.getBearing(), pitch: 48, zoom: compact ? 3.5 : 3.9 }
    }
    if (mode !== 'free') {
      this.started = this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    } else if (prev === 'ride') {
      // z paluby zpátky nad saně, ať se člověk zorientuje
      const s = this.opts.state()
      if (s) map.easeTo({ center: s.pos, zoom: 7, pitch: 50, bearing: map.getBearing(), duration: this.opts.reducedMotion ? 0 : 1800, essential: true })
    }
    this.opts.onChange(mode)
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const s = this.opts.state()
    if (!s) return
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    if (this.mode === 'ride') this.rideTick(now, dt, s)
    else this.followTick(now, dt, s)
  }

  private followTick(now: number, dt: number, s: FlightState) {
    const warm = Math.min(1, (now - this.started) / 2200)
    const τc = this.opts.reducedMotion ? 0.001 : 0.9 - 0.62 * warm
    const τv = this.opts.reducedMotion ? 0.001 : 0.8 - 0.45 * warm
    const kc = 1 - Math.exp(-dt / τc)
    const kv = 1 - Math.exp(-dt / τv)
    const map = this.map
    const zoom = map.getZoom(), pitch = map.getPitch(), bearing = map.getBearing()
    const c = map.getCenter()
    map.jumpTo(
      {
        center: [c.lng + wrap180(s.pos[0] - c.lng) * kc, c.lat + (s.pos[1] - c.lat) * kc],
        zoom: zoom + (this.orbit.zoom - zoom) * kv,
        pitch: pitch + (this.orbit.pitch - pitch) * kv,
        bearing: bearing + wrap180(this.orbit.bearing - bearing) * Math.min(1, kv * 2.5),
      },
      { santaFollow: true },
    )
  }

  private rideTick(now: number, dt: number, s: FlightState) {
    // po puštění se pohled pomalu vrátí dopředu
    if (!this.drag && now - this.look.lastDrag > 1400) {
      const k = 1 - Math.exp(-dt / 0.9)
      this.look.yaw -= this.look.yaw * k
      this.look.pitch -= this.look.pitch * k
    }
    const eyeLL = destination(s.pos, s.heading, -RIDE.eyeBack / 1000)
    const eye = mapboxgl.MercatorCoordinate.fromLngLat(eyeLL, s.airborne * RIDE.altM + RIDE.eyeUp)
    const tPitch = clamp(90 - RIDE.dip + this.look.pitch, 20, 85)
    const tBearing = s.heading + this.look.yaw
    const fc = this.map.getFreeCameraOptions()
    const u = this.opts.reducedMotion || !this.enter ? 1 : Math.min(1, (now - this.started) / RIDE.enterMs)
    if (u < 1 && this.enter) {
      // přílet: vodorovně dřív, výška v logaritmu (z výšky tisíců km na 2 m plynule), úhly s náběhem
      const e = easeInOut(u)
      const eh = 1 - Math.pow(1 - u, 3)
      const a = this.enter
      const z = Math.exp(Math.log(Math.max(1e-12, a.z)) + (Math.log(Math.max(1e-12, eye.z)) - Math.log(Math.max(1e-12, a.z))) * e)
      fc.position = new mapboxgl.MercatorCoordinate(a.x + (eye.x - a.x) * eh, a.y + (eye.y - a.y) * eh, z)
      fc.setPitchBearing(a.pitch + (tPitch - a.pitch) * e, a.bearing + wrap180(tBearing - a.bearing) * e)
    } else {
      this.enter = null
      fc.position = eye
      fc.setPitchBearing(tPitch, tBearing)
    }
    this.map.setFreeCameraOptions(fc)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.map.off('movestart', this.onUserMove)
    this.map.off('dragstart', this.onUserDrag)
    this.map.off('zoom', this.onUserZoom)
    this.map.off('rotate', this.onUserOrbit)
    this.map.off('pitch', this.onUserOrbit)
    this.map.getCanvasContainer().removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
    window.removeEventListener('keydown', this.onKey)
  }
}
