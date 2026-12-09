// Levné sněžení přes glóbus: jedno 2D plátno, omezený počet vloček, rAF, pauza při skrytém panelu.
// Mapboxí setSnow() jsme nepoužili: má pevných 16 000 částic, je experimentální a laděný na pohled z ulice.

interface Flake {
  x: number
  y: number
  r: number
  vy: number
  sway: number
  phase: number
  a: number
}

export interface SnowOptions {
  /** počet vloček; výchozí podle šířky obrazovky */
  count?: number
  /** barva vloček (#rrggbb); ve dne světle šedá, v noci bílá */
  color?: string
}

export interface Snow {
  /** přebarví vločky (den/noc); density 0–1 = podíl vykreslených vloček */
  color(hex: string, density?: number): void
  stop(): void
}

const NOOP: Snow = { color: () => {}, stop: () => {} }

/** Spustí sněžení v kontejneru. Při prefers-reduced-motion nedělá nic. */
export function startSnow(container: HTMLElement, opts: SnowOptions = {}): Snow {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return NOOP
  const canvas = document.createElement('canvas')
  canvas.className = 'globe-snow'
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.remove()
    return NOOP
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)

  // předkreslená měkká vločka
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 32
  const sg = sprite.getContext('2d')!
  const paint = (hex: string) => {
    const n = parseInt(hex.replace('#', ''), 16)
    const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
    const grad = sg.createRadialGradient(16, 16, 0, 16, 16, 16)
    grad.addColorStop(0, `rgba(${rgb},1)`)
    grad.addColorStop(0.35, `rgba(${rgb},0.55)`)
    grad.addColorStop(1, `rgba(${rgb},0)`)
    sg.clearRect(0, 0, 32, 32)
    sg.fillStyle = grad
    sg.fillRect(0, 0, 32, 32)
  }
  paint(opts.color ?? '#FFFFFF')
  let density = 1

  let w = 0, h = 0
  let flakes: Flake[] = []
  const make = (y?: number): Flake => {
    const depth = Math.random()
    return {
      x: Math.random() * w,
      y: y ?? Math.random() * h,
      r: 1 + depth * depth * 3.2,
      vy: 14 + depth * 46,
      sway: 6 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      a: 0.25 + depth * 0.55,
    }
  }
  const resize = () => {
    w = container.clientWidth
    h = container.clientHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    const n = opts.count ?? (w < 600 ? 55 : w < 1100 ? 90 : 130)
    flakes = Array.from({ length: n }, () => make())
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(container)

  let raf = 0
  let last = performance.now()
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const t = now / 1000
    const shown = Math.round(flakes.length * density)
    for (let i = 0; i < shown; i++) {
      const f = flakes[i]
      f.y += f.vy * dt
      if (f.y > h + 8) Object.assign(f, make(-8))
      const x = f.x + Math.sin(t * 0.6 + f.phase) * f.sway
      ctx.globalAlpha = f.a
      const s = f.r * 4
      ctx.drawImage(sprite, x - s / 2, f.y - s / 2, s, s)
    }
    raf = requestAnimationFrame(frame)
  }
  const onVis = () => {
    cancelAnimationFrame(raf)
    if (!document.hidden) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
  }
  document.addEventListener('visibilitychange', onVis)
  raf = requestAnimationFrame(frame)

  return {
    color: (hex, d = 1) => {
      paint(hex)
      density = Math.max(0, Math.min(1, d))
    },
    stop: () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      ro.disconnect()
      canvas.remove()
    },
  }
}
