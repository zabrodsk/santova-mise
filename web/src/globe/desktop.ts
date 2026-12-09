// Pohyb po mapě na počítači, ve volném režimu kamery:
// - trackpad: dvěma prsty posun (Mapbox by místo toho zoomoval), štípnutí zoom
// - kolečko myši: zoom (jak to dělá Mapbox)
// - klávesnice: W A S D let, Q E otáčení, R F náklon (šipky a +/− obsluhuje Mapbox)
import type { Map as MapboxMap } from 'mapbox-gl'

const PAN_PX_S = 720
const TURN_DEG_S = 70
const TILT_DEG_S = 45

/** Kolečko myši posílá celé „zuby“, trackpad jemné kroky. Chrome a Safari to prozradí přes wheelDeltaY. */
function isTrackpad(e: WheelEvent): boolean {
  if (e.deltaX !== 0) return true
  const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
  if (legacy) return Math.abs(legacy) === Math.abs(e.deltaY) * 3
  return e.deltaMode === 0 && !Number.isInteger(e.deltaY)
}

function typing(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}

export function installDesktopNav(map: MapboxMap, opts: { free: () => boolean; onUse: () => void }): () => void {
  const host = map.getContainer()
  const held = new Set<string>()
  let raf = 0
  let last = 0

  const onWheel = (e: WheelEvent) => {
    if (!opts.free() || e.ctrlKey || !isTrackpad(e)) return
    // dřív než Mapbox (zachytávací fáze na rodiči plátna), jinak by dvouprstý posun zoomoval
    e.preventDefault()
    e.stopPropagation()
    const k = e.deltaMode === 1 ? 16 : 1
    map.panBy([e.deltaX * k, e.deltaY * k], { duration: 0 })
    opts.onUse()
  }

  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!held.size || !opts.free()) {
      raf = 0
      return
    }
    const x = (held.has('d') ? 1 : 0) - (held.has('a') ? 1 : 0)
    const y = (held.has('s') ? 1 : 0) - (held.has('w') ? 1 : 0)
    const turn = (held.has('e') ? 1 : 0) - (held.has('q') ? 1 : 0)
    const tilt = (held.has('r') ? 1 : 0) - (held.has('f') ? 1 : 0)
    if (x || y) map.panBy([x * PAN_PX_S * dt, y * PAN_PX_S * dt], { duration: 0 })
    if (turn) map.setBearing(map.getBearing() + turn * TURN_DEG_S * dt)
    if (tilt) map.setPitch(Math.max(0, Math.min(85, map.getPitch() + tilt * TILT_DEG_S * dt)))
    raf = requestAnimationFrame(step)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (!'wasdqerf'.includes(k) || k.length !== 1 || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || !opts.free()) return
    e.preventDefault()
    held.add(k)
    opts.onUse()
    if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(step)
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.key.toLowerCase())
  const onBlur = () => held.clear()

  host.addEventListener('wheel', onWheel, { capture: true, passive: false })
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  return () => {
    cancelAnimationFrame(raf)
    host.removeEventListener('wheel', onWheel, { capture: true })
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
  }
}
