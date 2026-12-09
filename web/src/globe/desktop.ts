// Pohyb po mapě na počítači, ve volném režimu kamery (jako ve 3D prohlížečích):
// - kolečko myši i dva prsty na trackpadu: posun po mapě
// - štípnutí, nebo ⌘/Ctrl + kolečko: zoom (to nechává Mapboxu)
// - tažení levým tlačítkem: otáčení a náklon kolem středu pohledu (posun tažením je vypnutý v follow.ts)
// - klávesnice: W A S D let, Q E otáčení, R F náklon (šipky a +/− obsluhuje Mapbox)
import type { Map as MapboxMap } from 'mapbox-gl'

const PAN_PX_S = 720
const TURN_DEG_S = 70
const TILT_DEG_S = 45

const ORBIT_DEG_PX = 0.3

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
    // štípnutí na trackpadu posílá ctrlKey; ⌘ + kolečko je zoom pro myš
    if (!opts.free() || e.ctrlKey || e.metaKey) return
    // dřív než Mapbox (zachytávací fáze na rodiči plátna), jinak by kolečko zoomovalo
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

  // tažení levým tlačítkem = orbit kolem středu pohledu
  let drag: { id: number; x: number; y: number } | null = null
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target !== map.getCanvas() || !opts.free()) return
    map.stop()
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    host.classList.add('is-orbiting')
  }
  const onMove = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (!dx && !dy) return
    drag.x = e.clientX
    drag.y = e.clientY
    map.jumpTo({ bearing: map.getBearing() - dx * ORBIT_DEG_PX, pitch: Math.max(0, Math.min(85, map.getPitch() - dy * ORBIT_DEG_PX)) })
    opts.onUse()
  }
  const onUp = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return
    drag = null
    host.classList.remove('is-orbiting')
  }
  const onBlur = () => held.clear()

  host.addEventListener('wheel', onWheel, { capture: true, passive: false })
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  host.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  return () => {
    host.removeEventListener('pointerdown', onDown)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    cancelAnimationFrame(raf)
    host.removeEventListener('wheel', onWheel, { capture: true })
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', onBlur)
  }
}
