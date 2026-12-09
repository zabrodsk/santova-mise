// Jemné sněžení v pozadí (F6). Levné: jeden canvas, max ~90 vloček, pauza ve skryté záložce, vypnuté při reduced motion.
import { useEffect, useRef } from 'react'
import { usePhase } from '../phase'

interface P {
  x: number
  y: number
  r: number
  vy: number
  vx: number
  phase: number
  a: number
}

export default function Snow() {
  const ref = useRef<HTMLCanvasElement>(null)
  // design: ve dne světle šedé a řídké, v noci bílé a hustší
  const night = usePhase() === 'night'

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio, 2)
    let w = 0, h = 0
    let flakes: P[] = []

    const spawn = (y?: number): P => ({
      x: Math.random() * w,
      y: y ?? Math.random() * h,
      r: 0.6 + Math.random() * 1.8,
      vy: 12 + Math.random() * 28,
      vx: -4 + Math.random() * 8,
      phase: Math.random() * Math.PI * 2,
      a: 0.25 + Math.random() * 0.5,
    })
    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = night ? Math.min(90, Math.round((w * h) / 14000)) : Math.min(40, Math.round((w * h) / 30000))
      flakes = Array.from({ length: n }, () => spawn())
    }
    resize()
    window.addEventListener('resize', resize)

    let raf = 0
    let last = performance.now()
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = night ? '#ffffff' : '#c9ced5'
      for (const p of flakes) {
        p.y += p.vy * dt
        p.x += (p.vx + Math.sin(t / 1600 + p.phase) * 6) * dt
        if (p.y > h + 4) Object.assign(p, spawn(-4))
        if (p.x < -4) p.x = w + 4
        if (p.x > w + 4) p.x = -4
        ctx.globalAlpha = p.a
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(frame)
    }
    const start = () => {
      cancelAnimationFrame(raf)
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    const onVis = () => (document.hidden ? cancelAnimationFrame(raf) : start())
    document.addEventListener('visibilitychange', onVis)
    start()

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [night])

  return <canvas ref={ref} className="snow" aria-hidden="true" />
}
